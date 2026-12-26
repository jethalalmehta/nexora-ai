import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { getGeminiConfig, runAgentOrchestrator, extractNoticeWithGemini } from './agents/orchestrator';
import { getGoogleCalendarConfig, buildGoogleOAuthUrl, createOrUpdateGoogleCalendarEvent } from './services/googleCalendar';
import {
  AgentRunRequestSchema,
  RejectionAnalyzeRequestSchema,
  ResumeAnalyzeRequestSchema,
} from './schemas/agentSchemas';
import { AgentExecutionState } from './tools/executor';
import { parseNoticeDeterministic } from '../src/utils/noticeParser';
import { generatePreparationPlanDeterministic } from '../src/utils/adaptivePlanner';
import { analyzeResumeDeterministic } from '../src/utils/resumeAnalyzer';
import { analyzeRejectionDeterministic } from '../src/utils/rejectionAnalyzer';

const app = express();
app.use(cors());
app.use(express.json({ limit: '15mb' }));

app.get('/api/health', (_req, res) => {
  const gemini = getGeminiConfig();
  const gcal = getGoogleCalendarConfig();
  res.json({
    ok: true,
    geminiConfigured: gemini.configured,
    geminiModel: gemini.model,
    googleCalendarConfigured: gcal.configured,
    supabaseConfigured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY),
    telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
  });
});

app.post('/api/agent/run', async (req, res) => {
  const parsed = AgentRunRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid request payload', details: parsed.error.flatten() });
  }

  const state: AgentExecutionState = {
    student: parsed.data.context.student,
    opportunities: parsed.data.context.opportunities,
    applications: parsed.data.context.applications,
    practiceHistory: parsed.data.context.practiceHistory,
    skillScores: parsed.data.context.skillScores,
    activePlan: parsed.data.context.activePlan || null,
    reminders: parsed.data.context.reminders,
    rejections: parsed.data.context.rejections,
    activities: [],
    pendingApprovals: [],
    consentForResumeAI: parsed.data.consentForResumeAI,
    createdOpportunities: [],
    updatedOpportunities: [],
    createdTasks: [],
    updatedReminders: [],
    executedActionKeys: new Set<string>(),
  };

  try {
    const result = await runAgentOrchestrator({
      goal: parsed.data.goal,
      attachments: parsed.data.attachments,
      state,
    });
    return res.json(result);
  } catch (err) {
    const status = (err as { status?: number })?.status || 500;
    return res.status(status).json({
      error: err instanceof Error ? err.message : 'Agent execution failed',
      code: (err as { code?: string })?.code || 'AGENT_ERROR',
      geminiConfigured: getGeminiConfig().configured,
    });
  }
});

app.post('/api/opportunities/scan', async (req, res) => {
  const { rawText, attachment } = req.body || {};
  if (!rawText && !attachment) {
    return res.status(400).json({ error: 'Provide either rawText or a file attachment.' });
  }
  const gemini = getGeminiConfig();
  if (gemini.configured) {
    try {
      const draft = await extractNoticeWithGemini({ rawText, attachment });
      return res.json({ draft, mode: 'gemini', model: gemini.model });
    } catch (err) {
      return res.status(502).json({
        error: err instanceof Error ? err.message : 'Gemini extraction failed',
        mode: 'gemini_failed',
      });
    }
  }
  // Honest deterministic fallback only for text notices; clearly reports Gemini is not configured for PDF/image binary extraction
  if (attachment && attachment.mimeType !== 'text/plain' && !rawText) {
    return res.status(503).json({
      error:
        'PDF and image OCR extraction requires GEMINI_API_KEY configured on the server. Paste notice text instead, or add GEMINI_API_KEY to .env.',
      code: 'GEMINI_NOT_CONFIGURED',
    });
  }
  const draft = parseNoticeDeterministic(String(rawText || ''));
  return res.json({
    draft,
    mode: 'deterministic',
    notice: 'Extracted locally using deterministic parser because GEMINI_API_KEY is not configured.',
  });
});

app.post('/api/preparation/replan', (req, res) => {
  const { opportunity, student, skillScores, practiceHistory, existingPlan } = req.body || {};
  if (!opportunity || !student) {
    return res.status(400).json({ error: 'Missing opportunity or student payload.' });
  }
  const plan = generatePreparationPlanDeterministic({
    opportunity,
    student,
    skillScores: skillScores || {},
    practiceHistory: practiceHistory || [],
    existingPlan: existingPlan || null,
    generatedBy: 'deterministic',
  });
  return res.json({ plan });
});

app.post('/api/resume/analyze', (req, res) => {
  const parsed = ResumeAnalyzeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid resume analysis request', details: parsed.error.flatten() });
  }
  if (!parsed.data.consentGranted) {
    return res.status(403).json({ error: 'Explicit student consent is required before analyzing resume content.' });
  }
  const result = analyzeResumeDeterministic({
    resumeText: parsed.data.resumeText,
    resumeFileName: parsed.data.resumeFileName,
    opportunity: parsed.data.opportunity,
    student: parsed.data.student,
    consentGranted: true,
  });
  return res.json({ result, mode: 'deterministic' });
});

app.post('/api/rejection/analyze', (req, res) => {
  const parsed = RejectionAnalyzeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid rejection analysis request', details: parsed.error.flatten() });
  }
  const record = analyzeRejectionDeterministic({
    input: {
      company: parsed.data.company,
      role: parsed.data.role,
      stage: parsed.data.stage,
      assessmentScore: parsed.data.assessmentScore,
      questionsAttempted: parsed.data.questionsAttempted,
      interviewFeedback: parsed.data.interviewFeedback,
      difficultTopics: parsed.data.difficultTopics,
      personalObservations: parsed.data.personalObservations,
      rejectionEmail: parsed.data.rejectionEmail,
    },
    previousRejections: parsed.data.previousRejections,
    practiceHistory: parsed.data.practiceHistory,
    opportunities: parsed.data.opportunities,
  });
  return res.json({ record, mode: 'deterministic' });
});

app.get('/api/integrations/google-calendar', (req, res) => {
  const gcal = getGoogleCalendarConfig();
  if (req.query.action === 'auth_url') {
    if (!gcal.configured) {
      return res.status(503).json({
        configured: false,
        error: 'Google Calendar OAuth is not configured. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI.',
      });
    }
    return res.json({ configured: true, url: buildGoogleOAuthUrl('nexora_gcal_state') });
  }
  return res.json({ configured: gcal.configured });
});

app.post('/api/integrations/google-calendar', async (req, res) => {
  const gcal = getGoogleCalendarConfig();
  if (!gcal.configured) {
    return res.status(503).json({ configured: false, error: 'Google Calendar OAuth is not configured.' });
  }
  const { accessToken, eventId, title, description, startDate } = req.body || {};
  if (!accessToken || !title || !startDate) {
    return res.status(400).json({ error: 'accessToken, title, and startDate are required.' });
  }
  try {
    const event = await createOrUpdateGoogleCalendarEvent({ accessToken, eventId, title, description: description || '', startDate });
    return res.json({ ok: true, event });
  } catch (err) {
    return res.status(502).json({ error: err instanceof Error ? err.message : 'Calendar sync failed' });
  }
});

const PORT = Number(process.env.API_PORT || 3001);
app.listen(PORT, () => {
  console.log(`NEXORA AI API server listening on http://localhost:${PORT}`);
});

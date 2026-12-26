import { getGeminiConfig, runAgentOrchestrator } from '../../server/agents/orchestrator';
import { AgentRunRequestSchema } from '../../server/schemas/agentSchemas';
import { AgentExecutionState } from '../../server/tools/executor';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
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
    return res.status(200).json(result);
  } catch (err) {
    const status = (err as { status?: number })?.status || 500;
    return res.status(status).json({
      error: err instanceof Error ? err.message : 'Agent execution failed',
      code: (err as { code?: string })?.code || 'AGENT_ERROR',
      geminiConfigured: getGeminiConfig().configured,
    });
  }
}

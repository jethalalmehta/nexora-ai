import {
  AgentActivityEvent,
  AgentHealthStatus,
  ApplicationRecord,
  DailyGoal,
  Opportunity,
  ParsedNoticeDraft,
  PendingApproval,
  PracticeHistoryEntry,
  PreparationPlan,
  RejectionRecord,
  ScheduledReminder,
  SkillScores,
  StudentProfile,
} from '../types';

export interface FileAttachmentPayload {
  name: string;
  mimeType: string;
  base64Data: string;
}

export async function fileToBase64Payload(file: File): Promise<FileAttachmentPayload> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return {
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
    base64Data: btoa(binary),
  };
}

export async function checkBackendHealth(): Promise<AgentHealthStatus> {
  try {
    const res = await fetch('/api/health', { method: 'GET' });
    if (!res.ok) throw new Error('Health check failed');
    const data = await res.json();
    return {
      backendReachable: true,
      geminiConfigured: Boolean(data.geminiConfigured),
      geminiModel: data.geminiModel || 'gemini-2.5-flash',
      googleCalendarConfigured: Boolean(data.googleCalendarConfigured),
      supabaseConfigured: Boolean(data.supabaseConfigured),
      telegramConfigured: Boolean(data.telegramConfigured),
    };
  } catch {
    return {
      backendReachable: false,
      geminiConfigured: false,
      geminiModel: 'gemini-2.5-flash',
      googleCalendarConfigured: false,
      supabaseConfigured: false,
      telegramConfigured: false,
    };
  }
}

export interface RunAgentResponse {
  mode: 'gemini';
  model: string;
  reply: string;
  stepsExecuted: number;
  state: {
    activities: AgentActivityEvent[];
    createdOpportunities: Opportunity[];
    updatedOpportunities: Opportunity[];
    activePlan: PreparationPlan | null;
    createdTasks: DailyGoal[];
    reminders: ScheduledReminder[];
    rejections: RejectionRecord[];
    pendingApprovals: PendingApproval[];
  };
}

export async function runRemoteAgent(payload: {
  goal: string;
  context: {
    student: StudentProfile;
    opportunities: Opportunity[];
    applications: ApplicationRecord[];
    practiceHistory: PracticeHistoryEntry[];
    skillScores: SkillScores;
    activePlan: PreparationPlan | null;
    reminders: ScheduledReminder[];
    rejections: RejectionRecord[];
    memory: unknown[];
  };
  attachments?: FileAttachmentPayload[];
  consentForResumeAI?: boolean;
}): Promise<{ ok: boolean; data?: RunAgentResponse; error?: string; code?: string; status?: number }> {
  try {
    const res = await fetch('/api/agent/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        error: data.error || `API returned ${res.status}`,
        code: data.code,
        status: res.status,
      };
    }
    return { ok: true, data: data as RunAgentResponse };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach /api/agent/run backend.',
      code: 'NETWORK_ERROR',
    };
  }
}

export async function scanNoticeViaApi(payload: {
  rawText?: string;
  attachment?: FileAttachmentPayload;
}): Promise<{ ok: boolean; draft?: ParsedNoticeDraft; mode?: 'gemini' | 'deterministic'; notice?: string; error?: string; code?: string }> {
  try {
    const res = await fetch('/api/opportunities/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data.error || `Scan API returned ${res.status}`, code: data.code };
    }
    return { ok: true, draft: data.draft, mode: data.mode, notice: data.notice };
  } catch {
    return { ok: false, error: 'Backend API unavailable — running local deterministic parser.', code: 'BACKEND_UNAVAILABLE' };
  }
}

export async function getGoogleCalendarAuthUrl(): Promise<{ configured: boolean; url?: string; error?: string }> {
  try {
    const res = await fetch('/api/integrations/google-calendar?action=auth_url');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { configured: false, error: data.error || 'Google Calendar OAuth not configured.' };
    return { configured: true, url: data.url };
  } catch {
    return { configured: false, error: 'Backend API unreachable.' };
  }
}

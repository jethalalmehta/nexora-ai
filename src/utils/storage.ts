import {
  ApplicationRecord,
  AgentActivityEvent,
  AgentMemoryItem,
  DailyGoal,
  Opportunity,
  PendingApproval,
  PracticeHistoryEntry,
  PreparationPlan,
  RejectionRecord,
  ResumeAnalysisResult,
  ScheduledReminder,
  SkillScores,
  StudentProfile,
} from '../types';
import { normalizeApplicationStatus } from './applicationStatus';

export const STORAGE_KEYS = {
  STUDENT_PROFILE: 'nexora_student_profile',
  ONBOARDED: 'nexora_onboarded',
  OPPORTUNITIES: 'nexora_opportunities_v2',
  APPLICATIONS: 'nexora_applications',
  DAILY_GOALS: 'nexora_daily_goals',
  PRACTICE_HISTORY: 'nexora_practice_history',
  LAST_PRACTICE: 'nexora_last_practice_result',
  SKILL_SCORES: 'nexora_skill_scores',
  PREP_PLAN: 'nexora_prep_plan',
  REJECTIONS: 'nexora_rejections',
  AGENT_ACTIVITY: 'nexora_agent_activity',
  AGENT_MEMORY: 'nexora_agent_memory',
  PENDING_APPROVALS: 'nexora_pending_approvals',
  REMINDERS: 'nexora_reminders',
  RESUME_ANALYSES: 'nexora_resume_analyses',
  SCHEMA_VERSION: 'nexora_storage_version',
} as const;

export function safeReadJSON<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function safeWriteJSON<T>(key: string, value: T): boolean {
  if (typeof window === 'undefined') return false;
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/**
 * Safely migrate legacy application records (e.g. "In Progress") without breaking saved profiles.
 */
export function loadMigratedApplications(fallback: ApplicationRecord[]): ApplicationRecord[] {
  const saved = safeReadJSON<ApplicationRecord[] | null>(STORAGE_KEYS.APPLICATIONS, null);
  if (!saved || !Array.isArray(saved)) return fallback;

  // Deduplicate by company+role preserving most recent entry
  const seen = new Set<string>();
  const migrated: ApplicationRecord[] = [];

  for (const app of saved) {
    if (!app || !app.company || !app.role) continue;
    const dedupKey = `${app.company.trim().toLowerCase()}::${app.role.trim().toLowerCase()}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    migrated.push({
      ...app,
      status: normalizeApplicationStatus(app.status),
    });
  }

  return migrated;
}

export function computeSkillScoresFromHistory(
  history: PracticeHistoryEntry[],
  baseScores: SkillScores = {}
): SkillScores {
  const topicStats: Record<string, { correct: number; attempted: number }> = {};

  for (const entry of history) {
    if (!entry.topic || entry.topic === 'All') continue;
    const curr = topicStats[entry.topic] || { correct: 0, attempted: 0 };
    curr.correct += entry.correct || 0;
    curr.attempted += entry.attempted || entry.total || 0;
    topicStats[entry.topic] = curr;
  }

  const result: SkillScores = { ...baseScores };
  for (const [topic, stats] of Object.entries(topicStats)) {
    if (stats.attempted > 0) {
      result[topic] = Math.round((stats.correct / stats.attempted) * 100);
    }
  }
  return result;
}

export function computeStudyStreak(history: PracticeHistoryEntry[]): number {
  if (!history.length) return 0;
  const uniqueDays = new Set(
    history
      .map((h) => {
        try {
          return new Date(h.date).toISOString().slice(0, 10);
        } catch {
          return '';
        }
      })
      .filter(Boolean)
  );
  if (uniqueDays.size === 0) return 0;

  let streak = 0;
  const cursor = new Date();
  for (let i = 0; i < 365; i++) {
    const key = cursor.toISOString().slice(0, 10);
    if (uniqueDays.has(key)) {
      streak++;
    } else if (i > 0) {
      break;
    }
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export const DEFAULT_AGENT_MEMORY: AgentMemoryItem[] = [
  {
    id: 'mem-1',
    category: 'goal',
    key: 'target_role',
    value: 'Software Engineer (Campus Placements 2026)',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'mem-2',
    category: 'preference',
    key: 'daily_study_hours',
    value: '3 hours/day',
    updatedAt: new Date().toISOString(),
  },
];

export type NexoraPersistedSnapshot = {
  student: StudentProfile;
  opportunities: Opportunity[];
  applications: ApplicationRecord[];
  dailyGoals: DailyGoal[];
  practiceHistory: PracticeHistoryEntry[];
  skillScores: SkillScores;
  prepPlan: PreparationPlan | null;
  rejections: RejectionRecord[];
  agentActivity: AgentActivityEvent[];
  agentMemory: AgentMemoryItem[];
  pendingApprovals: PendingApproval[];
  reminders: ScheduledReminder[];
  resumeAnalyses: ResumeAnalysisResult[];
};

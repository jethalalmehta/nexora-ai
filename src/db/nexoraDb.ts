import Dexie, { Table } from 'dexie';
import {
  AgentActivityEvent,
  AgentMemoryItem,
  ApplicationRecord,
  Opportunity,
  PracticeHistoryEntry,
  PreparationPlan,
  RejectionRecord,
  ScheduledReminder,
  SkillScores,
  StudentProfile,
} from '../types';
import { STORAGE_KEYS, safeReadJSON } from '../utils/storage';

export interface ProfileRow extends StudentProfile {
  id: string;
}

export interface SkillRow {
  topic: string;
  score: number;
  updatedAt: string;
}

export class NexoraDatabase extends Dexie {
  studentProfiles!: Table<ProfileRow, string>;
  applications!: Table<ApplicationRecord, string>;
  opportunities!: Table<Opportunity, string>;
  agentActivities!: Table<AgentActivityEvent, string>;
  preparationPlans!: Table<PreparationPlan, string>;
  assessmentResults!: Table<PracticeHistoryEntry, string>;
  skillProgress!: Table<SkillRow, string>;
  reminders!: Table<ScheduledReminder, string>;
  agentMemory!: Table<AgentMemoryItem, string>;
  rejectionRecords!: Table<RejectionRecord, string>;

  constructor() {
    super('NexoraLocalDB');
    this.version(1).stores({
      studentProfiles: 'id',
      applications: 'id, company, role, status',
      opportunities: 'id, company, role, noticeHash',
      agentActivities: 'id, timestamp, toolName, status',
      preparationPlans: 'id, company, updatedAt',
      assessmentResults: 'id, date, topic',
      skillProgress: 'topic',
      reminders: 'id, company, eventType, startDate',
      agentMemory: 'id, category, key',
      rejectionRecords: 'id, company, stage',
    });
  }
}

export const nexoraDb = new NexoraDatabase();

const MIGRATION_FLAG = 'nexora_dexie_migrated_v1';

/**
 * Safely migrate existing localStorage data into IndexedDB (Dexie.js) once.
 * Never deletes or breaks existing localStorage records.
 */
export async function ensureDexieMigrated(): Promise<{
  migrated: boolean;
  available: boolean;
  counts?: Record<string, number>;
}> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return { migrated: false, available: false };
  }

  try {
    await nexoraDb.open();

    const alreadyMigrated = localStorage.getItem(MIGRATION_FLAG) === 'true';
    if (alreadyMigrated) {
      return { migrated: false, available: true };
    }

    const profile = safeReadJSON<StudentProfile | null>(STORAGE_KEYS.STUDENT_PROFILE, null);
    const opps = safeReadJSON<Opportunity[]>(STORAGE_KEYS.OPPORTUNITIES, []);
    const apps = safeReadJSON<ApplicationRecord[]>(STORAGE_KEYS.APPLICATIONS, []);
    const acts = safeReadJSON<AgentActivityEvent[]>(STORAGE_KEYS.AGENT_ACTIVITY, []);
    const plan = safeReadJSON<PreparationPlan | null>(STORAGE_KEYS.PREP_PLAN, null);
    const hist = safeReadJSON<PracticeHistoryEntry[]>(STORAGE_KEYS.PRACTICE_HISTORY, []);
    const skills = safeReadJSON<SkillScores>(STORAGE_KEYS.SKILL_SCORES, {});
    const rems = safeReadJSON<ScheduledReminder[]>(STORAGE_KEYS.REMINDERS, []);
    const mem = safeReadJSON<AgentMemoryItem[]>(STORAGE_KEYS.AGENT_MEMORY, []);
    const rejs = safeReadJSON<RejectionRecord[]>(STORAGE_KEYS.REJECTIONS, []);

    await nexoraDb.transaction(
      'rw',
      [
        nexoraDb.studentProfiles,
        nexoraDb.opportunities,
        nexoraDb.applications,
        nexoraDb.agentActivities,
        nexoraDb.preparationPlans,
        nexoraDb.assessmentResults,
        nexoraDb.skillProgress,
        nexoraDb.reminders,
        nexoraDb.agentMemory,
        nexoraDb.rejectionRecords,
      ],
      async () => {
        if (profile) await nexoraDb.studentProfiles.put({ ...profile, id: 'primary' });
        if (opps.length) await nexoraDb.opportunities.bulkPut(opps);
        if (apps.length) await nexoraDb.applications.bulkPut(apps);
        if (acts.length) await nexoraDb.agentActivities.bulkPut(acts);
        if (plan) await nexoraDb.preparationPlans.put(plan);
        if (hist.length) await nexoraDb.assessmentResults.bulkPut(hist);
        const now = new Date().toISOString();
        const skillRows = Object.entries(skills).map(([topic, score]) => ({
          topic,
          score,
          updatedAt: now,
        }));
        if (skillRows.length) await nexoraDb.skillProgress.bulkPut(skillRows);
        if (rems.length) await nexoraDb.reminders.bulkPut(rems);
        if (mem.length) await nexoraDb.agentMemory.bulkPut(mem);
        if (rejs.length) await nexoraDb.rejectionRecords.bulkPut(rejs);
      }
    );

    localStorage.setItem(MIGRATION_FLAG, 'true');
    return {
      migrated: true,
      available: true,
      counts: {
        opportunities: opps.length,
        applications: apps.length,
        activities: acts.length,
        assessments: hist.length,
        reminders: rems.length,
        memory: mem.length,
      },
    };
  } catch {
    return { migrated: false, available: false };
  }
}

export async function syncSnapshotToDexie(snapshot: {
  student?: StudentProfile;
  opportunities?: Opportunity[];
  applications?: ApplicationRecord[];
  activities?: AgentActivityEvent[];
  activePlan?: PreparationPlan | null;
  practiceHistory?: PracticeHistoryEntry[];
  skillScores?: SkillScores;
  reminders?: ScheduledReminder[];
  memory?: AgentMemoryItem[];
  rejections?: RejectionRecord[];
}): Promise<void> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') return;
  try {
    if (snapshot.student) {
      await nexoraDb.studentProfiles.put({ ...snapshot.student, id: 'primary' });
    }
    if (snapshot.opportunities) {
      await nexoraDb.opportunities.clear();
      if (snapshot.opportunities.length) await nexoraDb.opportunities.bulkPut(snapshot.opportunities);
    }
    if (snapshot.applications) {
      await nexoraDb.applications.clear();
      if (snapshot.applications.length) await nexoraDb.applications.bulkPut(snapshot.applications);
    }
    if (snapshot.activities) {
      await nexoraDb.agentActivities.clear();
      if (snapshot.activities.length) await nexoraDb.agentActivities.bulkPut(snapshot.activities);
    }
    if (snapshot.activePlan) {
      await nexoraDb.preparationPlans.put(snapshot.activePlan);
    }
    if (snapshot.practiceHistory) {
      await nexoraDb.assessmentResults.clear();
      if (snapshot.practiceHistory.length) await nexoraDb.assessmentResults.bulkPut(snapshot.practiceHistory);
    }
    if (snapshot.skillScores) {
      const now = new Date().toISOString();
      const rows = Object.entries(snapshot.skillScores).map(([topic, score]) => ({
        topic,
        score,
        updatedAt: now,
      }));
      if (rows.length) await nexoraDb.skillProgress.bulkPut(rows);
    }
    if (snapshot.reminders) {
      await nexoraDb.reminders.clear();
      if (snapshot.reminders.length) await nexoraDb.reminders.bulkPut(snapshot.reminders);
    }
    if (snapshot.memory) {
      await nexoraDb.agentMemory.clear();
      if (snapshot.memory.length) await nexoraDb.agentMemory.bulkPut(snapshot.memory);
    }
    if (snapshot.rejections) {
      await nexoraDb.rejectionRecords.clear();
      if (snapshot.rejections.length) await nexoraDb.rejectionRecords.bulkPut(snapshot.rejections);
    }
  } catch {
    // Graceful fallback — localStorage remains intact if IndexedDB is restricted
  }
}

export async function getDexieStats(): Promise<Record<string, number> | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') return null;
  try {
    const [
      profiles,
      opportunities,
      applications,
      activities,
      plans,
      assessments,
      skills,
      reminders,
      memory,
    ] = await Promise.all([
      nexoraDb.studentProfiles.count(),
      nexoraDb.opportunities.count(),
      nexoraDb.applications.count(),
      nexoraDb.agentActivities.count(),
      nexoraDb.preparationPlans.count(),
      nexoraDb.assessmentResults.count(),
      nexoraDb.skillProgress.count(),
      nexoraDb.reminders.count(),
      nexoraDb.agentMemory.count(),
    ]);
    return {
      profiles,
      opportunities,
      applications,
      activities,
      plans,
      assessments,
      skills,
      reminders,
      memory,
    };
  } catch {
    return null;
  }
}

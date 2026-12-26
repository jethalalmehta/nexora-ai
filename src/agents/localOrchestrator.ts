import {
  AgentActivityEvent,
  ApplicationRecord,
  DailyGoal,
  Opportunity,
  PracticeHistoryEntry,
  PreparationPlan,
  RejectionRecord,
  ScheduledReminder,
  SkillScores,
  StudentProfile,
} from '../types';
import { evaluateEligibility } from '../utils/eligibility';
import { addDaysISO } from '../utils/noticeParser';
import {
  analyzeSkillGapsDeterministic,
  generatePreparationPlanDeterministic,
} from '../utils/adaptivePlanner';
import { detectOverdueItems } from '../utils/notifications';
import { localAiService } from '../services/localAiService';

export interface LocalAgentContext {
  student: StudentProfile;
  opportunities: Opportunity[];
  applications: ApplicationRecord[];
  dailyGoals: DailyGoal[];
  practiceHistory: PracticeHistoryEntry[];
  skillScores: SkillScores;
  activePlan: PreparationPlan | null;
  reminders: ScheduledReminder[];
  rejections: RejectionRecord[];
}

export interface LocalAgentRunResult {
  reply: string;
  usedMode: 'local_ai' | 'rule_based';
  activities: AgentActivityEvent[];
  updatedPlan?: PreparationPlan;
  updatedTasks?: DailyGoal[];
  navigateTo?: { tab: 'opportunities' | 'practice' | 'companies' | 'prepare' | 'progress'; subTab?: string };
}

function makeStep(
  toolName: string,
  label: string,
  explanation: string,
  result: unknown,
  source: 'local_ai' | 'rule_based' = 'rule_based',
  status: AgentActivityEvent['status'] = 'success'
): AgentActivityEvent {
  return {
    id: `lagent-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    toolName,
    label,
    status,
    explanation,
    result,
    source: source === 'local_ai' ? 'gemini' /* legacy union compat */ : 'deterministic',
    durationMs: 0,
  };
}

/**
 * Real autonomous local agent loop:
 * Observe -> Analyze -> Plan -> Execute -> Evaluate -> Replan
 * Works 100% in the browser with ZERO API keys or external servers.
 */
export async function runLocalAgentGoal(
  goal: string,
  ctx: LocalAgentContext
): Promise<LocalAgentRunResult> {
  const lower = goal.toLowerCase();
  const activities: AgentActivityEvent[] = [];
  const aiStatus = localAiService.getStatus();

  // 1. OBSERVE: Student profile, overdue items, upcoming deadlines & practice history
  const overdue = detectOverdueItems({
    tasks: ctx.dailyGoals,
    reminders: ctx.reminders,
    opportunities: ctx.opportunities,
  });
  activities.push(
    makeStep(
      'getStudentProfile',
      `Observed student profile (${ctx.student.name})`,
      `${ctx.student.branch} · ${ctx.student.cgpa} CGPA · ${ctx.student.activeBacklogs} active backlogs · ${ctx.student.dailyStudyHours || 3}h/day`,
      { overdueCount: overdue.length, trackedOpportunities: ctx.opportunities.length, activePlan: ctx.activePlan?.company || null }
    )
  );

  // 2. ANALYZE: Deterministic eligibility across tracked opportunities
  const evaluatedOpps = ctx.opportunities.map((o) => ({
    opp: o,
    ev: evaluateEligibility(o.eligibility, ctx.student),
  }));
  const eligibleOpps = evaluatedOpps.filter((x) => x.ev.status === 'eligible' || x.ev.status === 'borderline');

  // Route specific intents
  let updatedPlan: PreparationPlan | undefined;
  let updatedTasks: DailyGoal[] | undefined;
  let navigateTo: LocalAgentRunResult['navigateTo'];
  let structuredSummary = '';

  if (lower.includes('eligible') || lower.includes('companies') || lower.includes('find')) {
    activities.push(
      makeStep(
        'evaluateEligibility',
        `Evaluated ${evaluatedOpps.length} opportunities — ${eligibleOpps.length} eligible/borderline`,
        eligibleOpps.slice(0, 6).map((x) => `${x.opp.company} (${x.opp.role})`).join(', ') || 'None currently eligible.',
        eligibleOpps.map((x) => ({ company: x.opp.company, role: x.opp.role, status: x.ev.status }))
      )
    );
    structuredSummary = `You are eligible or borderline for ${eligibleOpps.length} of ${evaluatedOpps.length} opportunities: ${eligibleOpps.map((x) => `${x.opp.company} — ${x.opp.role}`).join(', ')}.`;
  } else if (lower.includes('resume')) {
    navigateTo = { tab: 'prepare' };
    activities.push(
      makeStep(
        'analyzeResume',
        'Opening local Resume Intelligence Agent',
        'PDF.js & deterministic skill/keyword matcher ready — no data leaves your browser.',
        { targetTab: 'prepare' }
      )
    );
    structuredSummary =
      'Opening the Resume Intelligence tab where you can upload a PDF/TXT resume or paste text for 100% local matching without uploading to any server.';
  } else if (lower.includes('rejection') || lower.includes('recover')) {
    navigateTo = { tab: 'progress', subTab: 'rejections' };
    activities.push(
      makeStep(
        'analyzeRejection',
        'Opening Rejection Recovery Agent',
        'Separates confirmed feedback from possible explanations locally.',
        { targetTab: 'progress', subTab: 'rejections' }
      )
    );
    structuredSummary =
      'Opening Rejection Recovery so you can log evidence, separate confirmed feedback from possible explanations, and generate a recovery drill plan.';
  } else if (
    lower.includes('study') ||
    lower.includes('prepare') ||
    lower.includes('plan') ||
    lower.includes('replan') ||
    lower.includes('tomorrow') ||
    lower.includes('deadline') ||
    overdue.length > 0
  ) {
    const targetOpp =
      ctx.opportunities.find((o) => lower.includes(o.company.toLowerCase())) ||
      ctx.opportunities.find((o) => o.company.toLowerCase() === 'novatech') ||
      eligibleOpps[0]?.opp ||
      ctx.opportunities[0];

    if (targetOpp) {
      const gaps = analyzeSkillGapsDeterministic(targetOpp, ctx.skillScores, ctx.student);
      activities.push(
        makeStep(
          'analyzeSkillGaps',
          `Analyzed skill gaps for ${targetOpp.company}`,
          gaps.prioritized.map((p) => `${p.topic}: ${p.currentScore}% (${p.priority})`).join(' · '),
          gaps
        )
      );

      const isUrgentReplan = lower.includes('tomorrow') || lower.includes('replan');
      const oppToPlan: Opportunity = isUrgentReplan
        ? { ...targetOpp, assessmentDate: addDaysISO(1), deadlineDays: 1 }
        : targetOpp;

      const existingSame =
        ctx.activePlan && ctx.activePlan.company.toLowerCase() === targetOpp.company.toLowerCase()
          ? ctx.activePlan
          : null;

      updatedPlan = generatePreparationPlanDeterministic({
        opportunity: oppToPlan,
        student: ctx.student,
        skillScores: ctx.skillScores,
        practiceHistory: ctx.practiceHistory,
        existingPlan: isUrgentReplan ? existingSame : null,
        generatedBy: 'deterministic',
      });
      updatedTasks = updatedPlan.days[0]?.tasks || [];

      activities.push(
        makeStep(
          isUrgentReplan ? 'updatePreparationPlan' : 'generatePreparationPlan',
          isUrgentReplan
            ? `Replanned ${targetOpp.company}: ${updatedPlan.replanDiff?.previousDays ?? '?'}d → ${updatedPlan.totalDays}d`
            : `Generated ${updatedPlan.totalDays}-day plan for ${targetOpp.company}`,
          updatedPlan.replanDiff?.explanation || updatedPlan.reason,
          updatedPlan
        )
      );
      activities.push(
        makeStep(
          'createDailyTasks',
          `Updated ${updatedTasks.length} daily task(s) (≤ ${updatedPlan.dailyStudyMinutes}m/day)`,
          updatedTasks.map((t) => `${t.title} (${t.estimatedMinutes}m)`).join(' · '),
          updatedTasks
        )
      );
      structuredSummary = `${updatedPlan.replanDiff?.explanation || updatedPlan.reason}${
        overdue.length > 0 ? ` Note: ${overdue.length} overdue item(s) detected in your calendar.` : ''
      }`;
    } else {
      structuredSummary = 'No opportunities loaded yet. Paste or upload a placement circular in the Scanner above.';
    }
  } else {
    activities.push(
      makeStep(
        'saveAgentActivity',
        'Processed request in local workspace',
        aiStatus.isLoaded
          ? 'Passing context to on-device Local AI model.'
          : 'Rule-Based Mode active. Try asking about eligible companies, today’s study plan, replanning for tomorrow, resume analysis, or rejection recovery.',
        { eligibleCount: eligibleOpps.length, overdueCount: overdue.length }
      )
    );
    structuredSummary = `Status snapshot: ${eligibleOpps.length} eligible/borderline drive(s), ${ctx.reminders.length} reminder(s), ${overdue.length} overdue item(s). Ask "What should I study today?", "Find companies I am eligible for", or "Replan my preparation for tomorrow".`;
  }

  // 3. OPTIONAL LOCAL AI ENHANCEMENT (only when real Transformers.js model is loaded in Web Worker!)
  if (aiStatus.isLoaded) {
    const gen = await localAiService.generate(
      [
        {
          role: 'system',
          content:
            'You are Nexora AI, a concise local campus placement coach. Use ONLY the verified facts provided. Do not invent numbers, dates, or cutoffs. Reply in 2-4 crisp sentences.',
        },
        {
          role: 'user',
          content: `Student goal: ${goal}\nVerified facts from deterministic tools: ${structuredSummary}`,
        },
      ],
      180
    );
    if (gen.ok && gen.text) {
      activities.push(
        makeStep(
          'saveAgentActivity',
          `Local AI explanation generated (${aiStatus.device.toUpperCase()})`,
          `On-device model: ${aiStatus.modelId}`,
          { text: gen.text },
          'local_ai'
        )
      );
      return {
        reply: `${gen.text}\n\n[Verified Tool Summary] ${structuredSummary}`,
        usedMode: 'local_ai',
        activities,
        updatedPlan,
        updatedTasks,
        navigateTo,
      };
    }
  }

  return {
    reply: `[Rule-Based Mode] ${structuredSummary}`,
    usedMode: 'rule_based',
    activities,
    updatedPlan,
    updatedTasks,
    navigateTo,
  };
}

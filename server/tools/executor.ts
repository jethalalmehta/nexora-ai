import {
  AgentActivityEvent,
  ApplicationRecord,
  DailyGoal,
  Opportunity,
  PendingApproval,
  PracticeHistoryEntry,
  PreparationPlan,
  RejectionRecord,
  ScheduledReminder,
  SkillScores,
  StudentProfile,
} from '../../src/types';
import { evaluateEligibility } from '../../src/utils/eligibility';
import {
  buildOpportunityVersionSnapshot,
  detectDuplicateOrRevision,
  daysUntilISO,
  parseNoticeDeterministic,
} from '../../src/utils/noticeParser';
import {
  analyzeSkillGapsDeterministic,
  generatePreparationPlanDeterministic,
} from '../../src/utils/adaptivePlanner';
import { detectCalendarConflicts } from '../../src/utils/calendarIcs';
import { analyzeResumeDeterministic } from '../../src/utils/resumeAnalyzer';
import { analyzeRejectionDeterministic } from '../../src/utils/rejectionAnalyzer';

export interface AgentExecutionState {
  student: StudentProfile;
  opportunities: Opportunity[];
  applications: ApplicationRecord[];
  practiceHistory: PracticeHistoryEntry[];
  skillScores: SkillScores;
  activePlan: PreparationPlan | null;
  reminders: ScheduledReminder[];
  rejections: RejectionRecord[];
  activities: AgentActivityEvent[];
  pendingApprovals: PendingApproval[];
  consentForResumeAI: boolean;
  // Track mutations to return cleanly to frontend
  createdOpportunities: Opportunity[];
  updatedOpportunities: Opportunity[];
  createdTasks: DailyGoal[];
  updatedReminders: ScheduledReminder[];
  executedActionKeys: Set<string>;
}

function makeActivity(
  toolName: string,
  label: string,
  status: AgentActivityEvent['status'],
  explanation: string,
  result: unknown,
  durationMs: number,
  source: 'gemini' | 'deterministic' = 'deterministic'
): AgentActivityEvent {
  return {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    toolName,
    label,
    status,
    explanation,
    result,
    durationMs,
    source,
  };
}

/**
 * Execute one of the 16 registered Nexora Agent tools deterministically.
 * Includes duplicate-action prevention and safe error handling.
 */
export function executeAgentTool(
  toolName: string,
  args: Record<string, unknown>,
  state: AgentExecutionState,
  source: 'gemini' | 'deterministic' = 'gemini'
): { ok: boolean; output: unknown; activity: AgentActivityEvent } {
  const started = Date.now();
  const dedupKey = `${toolName}:${JSON.stringify(args || {})}`;

  // Duplicate-action guard for mutating tools
  const mutatingTools = new Set([
    'createDailyTasks',
    'scheduleCalendarEvent',
    'createReminder',
    'updateCalendarEvent',
  ]);
  if (mutatingTools.has(toolName) && state.executedActionKeys.has(dedupKey)) {
    const act = makeActivity(
      toolName,
      `Skipped duplicate ${toolName}`,
      'skipped',
      'Duplicate-action protection prevented repeating an identical tool call in this run.',
      { skipped: true },
      Date.now() - started,
      source
    );
    state.activities.push(act);
    return { ok: true, output: { skipped: true, reason: 'duplicate_prevented' }, activity: act };
  }
  state.executedActionKeys.add(dedupKey);

  try {
    let output: unknown;
    let label = toolName;
    let explanation = '';

    switch (toolName) {
      case 'extractPlacementNotice': {
        const rawText = String(args.rawText || '');
        const parsed = parseNoticeDeterministic(rawText);
        if (typeof args.extractedCompany === 'string' && args.extractedCompany.trim()) {
          parsed.company = args.extractedCompany.trim();
        }
        if (typeof args.extractedRole === 'string' && args.extractedRole.trim()) {
          parsed.role = args.extractedRole.trim();
        }
        if (typeof args.minCgpa === 'number') parsed.minCgpa = args.minCgpa;
        if (Array.isArray(args.allowedBranches) && args.allowedBranches.length > 0) {
          parsed.allowedBranches = args.allowedBranches.map(String);
        }
        if (typeof args.maxActiveBacklogs === 'number') {
          parsed.maxActiveBacklogs = args.maxActiveBacklogs;
        }
        if (Array.isArray(args.requiredSkills) && args.requiredSkills.length > 0) {
          parsed.requiredSkills = args.requiredSkills.map(String);
        }
        if (typeof args.assessmentDate === 'string' && args.assessmentDate.trim()) {
          parsed.assessmentDate = args.assessmentDate.trim();
        }
        if (typeof args.applicationDeadline === 'string' && args.applicationDeadline.trim()) {
          parsed.applicationDeadline = args.applicationDeadline.trim();
        }
        parsed.extractionMode = source;

        const dupCheck = detectDuplicateOrRevision(parsed, state.opportunities);
        if (dupCheck.kind === 'revised_notice' && dupCheck.existingOpportunity) {
          const prev = dupCheck.existingOpportunity;
          const versionEntry = buildOpportunityVersionSnapshot(
            prev,
            dupCheck.changedFields,
            `Revised notice detected: ${dupCheck.changedFields.map((c) => `${c.field} ${c.oldValue} → ${c.newValue}`).join('; ')}`
          );
          const updated: Opportunity = {
            ...prev,
            assessmentDate: parsed.assessmentDate || prev.assessmentDate,
            deadlineDate: parsed.applicationDeadline || prev.deadlineDate,
            deadlineDays: daysUntilISO(parsed.applicationDeadline || parsed.assessmentDate) ?? prev.deadlineDays,
            noticeHash: parsed.noticeHash,
            version: (prev.version || 1) + 1,
            versionHistory: [...(prev.versionHistory || []), versionEntry],
            updatedAt: new Date().toISOString(),
          };
          const idx = state.opportunities.findIndex((o) => o.id === prev.id);
          if (idx >= 0) state.opportunities[idx] = updated;
          state.updatedOpportunities.push(updated);
          label = `Revised notice detected for ${updated.company}`;
          explanation = `Updated version ${updated.version} with changes: ${dupCheck.changedFields.map((c) => `${c.field} (${c.oldValue} → ${c.newValue})`).join(', ')}.`;
        } else if (dupCheck.kind === 'exact_duplicate') {
          label = `Duplicate notice skipped (${parsed.company || 'Unknown'})`;
          explanation = 'Exact match with an existing opportunity; no duplicate record created.';
        } else if (parsed.company) {
          const newOpp: Opportunity = {
            id: `opp-scan-${Date.now()}`,
            company: parsed.company,
            role: parsed.role || 'Not specified',
            type: 'Full-time',
            ctc: parsed.ctc || 'Not specified',
            location: parsed.location || 'Not specified',
            deadline: parsed.applicationDeadline ? `Deadline: ${parsed.applicationDeadline}` : parsed.assessmentDate ? `Assessment: ${parsed.assessmentDate}` : 'Not specified',
            deadlineDate: parsed.applicationDeadline || undefined,
            assessmentDate: parsed.assessmentDate || undefined,
            interviewDate: parsed.interviewDate || undefined,
            deadlineDays: daysUntilISO(parsed.applicationDeadline || parsed.assessmentDate),
            matchScore: 70,
            eligibility: {
              status: 'needs_verification',
              reasons: [],
              minCgpa: parsed.minCgpa,
              userCgpa: state.student.cgpa,
              allowedBranches: parsed.allowedBranches,
              userBranch: state.student.branch,
              backlogsAllowed: parsed.maxActiveBacklogs === null ? null : parsed.maxActiveBacklogs > 0,
              maxActiveBacklogs: parsed.maxActiveBacklogs,
              hasActiveBacklogs: state.student.activeBacklogs > 0,
              graduationYear: parsed.graduationYear,
              sourceExcerpts: parsed.sourceExcerpts,
            },
            skills: parsed.requiredSkills,
            rounds: parsed.rounds,
            requiredDocuments: parsed.requiredDocuments,
            description: parsed.description || 'Extracted from placement notice.',
            noticeRawText: rawText,
            noticeHash: parsed.noticeHash,
            source: 'Parsed Circular',
            version: 1,
            versionHistory: [],
            uncertainFields: parsed.uncertainFields,
            sourceExcerpts: parsed.sourceExcerpts,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          const evalRes = evaluateEligibility(newOpp.eligibility, state.student);
          newOpp.eligibility.status = evalRes.status;
          newOpp.eligibility.reasons = evalRes.reasons;
          newOpp.eligibility.metCriteria = evalRes.metCriteria;
          newOpp.eligibility.missingFields = evalRes.missingFields;
          newOpp.matchScore = evalRes.matchScore;

          state.opportunities.unshift(newOpp);
          state.createdOpportunities.push(newOpp);
          label = `Placement notice extracted (${newOpp.company})`;
          explanation = `Extracted ${newOpp.company} — ${newOpp.role}. Eligibility: ${evalRes.status}.`;
        } else {
          label = 'Placement notice parsed (needs review)';
          explanation = 'Could not identify a clear company name; ask student to review.';
        }

        output = { parsed, duplicateCheck: dupCheck.kind, changedFields: dupCheck.changedFields };
        break;
      }

      case 'getStudentProfile': {
        label = 'Student profile retrieved';
        explanation = `Loaded ${state.student.name} (${state.student.branch}, ${state.student.cgpa} CGPA, ${state.student.activeBacklogs} active backlogs, ${state.student.dailyStudyHours || 3}h/day).`;
        output = state.student;
        break;
      }

      case 'evaluateEligibility': {
        const company = String(args.company || '');
        const existing = state.opportunities.find(
          (o) => o.company.toLowerCase() === company.toLowerCase()
        );
        const criteria = {
          minCgpa: typeof args.minCgpa === 'number' ? args.minCgpa : existing?.eligibility.minCgpa ?? null,
          allowedBranches: Array.isArray(args.allowedBranches) && args.allowedBranches.length > 0
            ? args.allowedBranches.map(String)
            : existing?.eligibility.allowedBranches ?? [],
          maxActiveBacklogs: typeof args.maxActiveBacklogs === 'number'
            ? args.maxActiveBacklogs
            : existing?.eligibility.maxActiveBacklogs ?? (existing?.eligibility.backlogsAllowed === false ? 0 : null),
          graduationYear: typeof args.graduationYear === 'number'
            ? args.graduationYear
            : existing?.eligibility.graduationYear ?? null,
        };
        const result = evaluateEligibility(criteria, state.student);
        label = `Eligibility verified for ${company}: ${result.status.replace('_', ' ')}`;
        explanation =
          result.status === 'eligible'
            ? `All specified cutoffs met for ${state.student.name}.`
            : result.reasons.join(' | ');
        output = result;
        break;
      }

      case 'analyzeSkillGaps': {
        const company = String(args.company || '');
        const opp =
          state.opportunities.find((o) => o.company.toLowerCase() === company.toLowerCase()) ||
          ({
            id: `temp-${company}`,
            company,
            role: 'Software Engineer',
            skills: Array.isArray(args.requiredSkills) ? args.requiredSkills.map(String) : ['DSA', 'SQL', 'OOP'],
            requiredDocuments: Array.isArray(args.requiredDocuments) ? args.requiredDocuments.map(String) : [],
          } as Opportunity);
        const gaps = analyzeSkillGapsDeterministic(opp, state.skillScores, state.student);
        label = `${gaps.prioritized.filter((p) => p.priority === 'Critical' || p.priority === 'High').length} priority skill gap(s) identified`;
        explanation = `Top gaps: ${gaps.prioritized.slice(0, 3).map((p) => `${p.topic} (${p.currentScore}%, ${p.priority})`).join(', ')}.`;
        output = gaps;
        break;
      }

      case 'getPracticeHistory': {
        label = `Practice history loaded (${state.practiceHistory.length} sessions)`;
        explanation =
          state.practiceHistory.length > 0
            ? `Skill scores: ${Object.entries(state.skillScores).map(([k, v]) => `${k}: ${v}%`).join(', ')}.`
            : 'No quiz sessions recorded yet; using current skill baseline.';
        output = { historyCount: state.practiceHistory.length, skillScores: state.skillScores, recent: state.practiceHistory.slice(0, 5) };
        break;
      }

      case 'generatePreparationPlan': {
        const company = String(args.company || '');
        const opp =
          state.opportunities.find((o) => o.company.toLowerCase() === company.toLowerCase()) ||
          ({
            id: `opp-${company.toLowerCase()}`,
            company,
            role: String(args.role || 'Software Engineer'),
            skills: Array.isArray(args.requiredSkills) ? args.requiredSkills.map(String) : ['DSA', 'SQL', 'OOP'],
            assessmentDate: typeof args.assessmentDate === 'string' ? args.assessmentDate : undefined,
            deadlineDays: 5,
          } as Opportunity);
        const plan = generatePreparationPlanDeterministic({
          opportunity: opp,
          student: state.student,
          skillScores: state.skillScores,
          practiceHistory: state.practiceHistory,
          existingPlan: state.activePlan && state.activePlan.company.toLowerCase() === company.toLowerCase() ? state.activePlan : null,
          generatedBy: source,
        });
        state.activePlan = plan;
        label = `${plan.totalDays}-day preparation plan generated`;
        explanation = plan.reason;
        output = plan;
        break;
      }

      case 'createDailyTasks': {
        const todayTasks = state.activePlan?.days?.[0]?.tasks || [];
        state.createdTasks = todayTasks;
        label = `${todayTasks.length} daily practice task(s) created`;
        explanation = `Active tasks for today capped at ${state.activePlan?.dailyStudyMinutes || 180} minutes.`;
        output = { tasks: todayTasks };
        break;
      }

      case 'updatePreparationPlan': {
        const company = String(args.company || '');
        const newDate = String(args.newAssessmentDate || '');
        const opp = state.opportunities.find((o) => o.company.toLowerCase() === company.toLowerCase());
        const targetOpp: Opportunity = opp
          ? { ...opp, assessmentDate: newDate, deadlineDays: daysUntilISO(newDate) }
          : ({
              id: `opp-${company.toLowerCase()}`,
              company,
              role: 'Software Engineer',
              skills: ['DSA', 'SQL', 'OOP'],
              assessmentDate: newDate,
              deadlineDays: daysUntilISO(newDate),
            } as Opportunity);
        const replanned = generatePreparationPlanDeterministic({
          opportunity: targetOpp,
          student: state.student,
          skillScores: state.skillScores,
          practiceHistory: state.practiceHistory,
          existingPlan:
            state.activePlan && state.activePlan.company.toLowerCase() === company.toLowerCase()
              ? state.activePlan
              : null,
          generatedBy: source,
        });
        state.activePlan = replanned;
        state.createdTasks = replanned.days?.[0]?.tasks || [];
        label = `Preparation plan replanned (${replanned.replanDiff?.previousDays ?? '?'}d → ${replanned.totalDays}d)`;
        explanation = replanned.replanDiff?.explanation || replanned.reason;
        output = replanned;
        break;
      }

      case 'scheduleCalendarEvent':
      case 'createReminder': {
        const company = String(args.company || 'Placement Drive');
        const title = String(args.title || `${company} Assessment`);
        const startDate = String(args.startDate || '');
        const existingIdx = state.reminders.findIndex(
          (r) =>
            r.company.toLowerCase() === company.toLowerCase() &&
            r.eventType === (args.eventType || 'assessment')
        );
        const conflicts = detectCalendarConflicts(startDate, state.reminders);
        if (existingIdx >= 0) {
          const updated: ScheduledReminder = {
            ...state.reminders[existingIdx],
            title,
            startDate,
            description: String(args.description || state.reminders[existingIdx].description),
            updatedAt: new Date().toISOString(),
            revisionCount: state.reminders[existingIdx].revisionCount + 1,
          };
          state.reminders[existingIdx] = updated;
          state.updatedReminders = [...state.reminders];
          label = `Existing reminder updated (${company})`;
          explanation = `Updated date to ${startDate} without creating a duplicate.${conflicts.length ? ` Conflict check: ${conflicts.length} other event(s) on this date.` : ''}`;
          output = { reminder: updated, conflicts, action: 'updated' };
        } else {
          const created: ScheduledReminder = {
            id: `rem-${company.toLowerCase().replace(/[^a-z0-9]/g, '')}-${Date.now()}`,
            company,
            title,
            eventType: (args.eventType as ScheduledReminder['eventType']) || 'assessment',
            startDate,
            description: String(args.description || `Reminder created by Nexora AI for ${company}.`),
            provider: 'local',
            updatedAt: new Date().toISOString(),
            revisionCount: 0,
          };
          state.reminders.push(created);
          state.updatedReminders = [...state.reminders];
          label = `Reminder scheduled (${company} · ${startDate})`;
          explanation = conflicts.length
            ? `Scheduled locally (ICS export available). Warning: ${conflicts.length} conflict(s) on ${startDate}.`
            : `Scheduled locally for ${startDate}. Export .ics or connect Google Calendar to sync.`;
          output = { reminder: created, conflicts, action: 'created' };
        }
        break;
      }

      case 'updateCalendarEvent': {
        const company = String(args.company || '');
        const newDate = String(args.newDate || '');
        const idx = state.reminders.findIndex((r) => r.company.toLowerCase() === company.toLowerCase());
        if (idx >= 0) {
          const oldDate = state.reminders[idx].startDate;
          state.reminders[idx] = {
            ...state.reminders[idx],
            startDate: newDate,
            updatedAt: new Date().toISOString(),
            revisionCount: state.reminders[idx].revisionCount + 1,
          };
          state.updatedReminders = [...state.reminders];
          label = `Calendar reminder moved (${oldDate} → ${newDate})`;
          explanation = `Updated existing reminder for ${company} instead of creating a duplicate.`;
          output = { updated: true, reminder: state.reminders[idx] };
        } else {
          label = `No existing reminder found for ${company}`;
          explanation = 'Use scheduleCalendarEvent to create a new reminder.';
          output = { updated: false };
        }
        break;
      }

      case 'analyzeResume': {
        if (!state.consentForResumeAI && source === 'gemini') {
          state.pendingApprovals.push({
            id: `apr-${Date.now()}`,
            createdAt: new Date().toISOString(),
            actionType: 'send_resume_to_ai',
            title: 'Consent required before analyzing resume with AI',
            description: 'Your resume contains personal data. Approve before transmitting resume content to the Gemini API.',
            payload: { company: args.company },
            status: 'pending',
          });
          label = 'Resume analysis awaiting student consent';
          explanation = 'Blocked sending resume to external AI until you explicitly approve consent.';
          output = { consentRequired: true };
          break;
        }
        const company = String(args.company || '');
        const opp =
          state.opportunities.find((o) => o.company.toLowerCase() === company.toLowerCase()) ||
          state.opportunities[0];
        const analysis = analyzeResumeDeterministic({
          resumeText: String(args.resumeText || ''),
          resumeFileName: state.student.resumeFileName || 'resume.pdf',
          opportunity: opp,
          student: state.student,
          consentGranted: state.consentForResumeAI,
        });
        label = `Resume analyzed for ${opp?.company || company} (${analysis.overallMatchScore}% est.)`;
        explanation = analysis.scoreDisclaimer;
        output = analysis;
        break;
      }

      case 'analyzeRejection': {
        const record = analyzeRejectionDeterministic({
          input: {
            company: String(args.company || 'Unknown'),
            role: String(args.role || 'Software Engineer'),
            stage: (args.stage as RejectionRecord['stage']) || 'Aptitude / Online Test',
            interviewFeedback: typeof args.interviewFeedback === 'string' ? args.interviewFeedback : undefined,
            personalObservations: typeof args.personalObservations === 'string' ? args.personalObservations : undefined,
          },
          previousRejections: state.rejections,
          practiceHistory: state.practiceHistory,
          opportunities: state.opportunities,
        });
        state.rejections.unshift(record);
        label = `Rejection recovery plan created (${record.company})`;
        explanation = record.takeaway;
        output = record;
        break;
      }

      case 'findAlternativeOpportunities': {
        const exclude = String(args.excludeCompany || '').toLowerCase();
        const matches = state.opportunities
          .filter((o) => o.company.toLowerCase() !== exclude)
          .map((o) => ({ opp: o, eval: evaluateEligibility(o.eligibility, state.student) }))
          .filter((x) => x.eval.status === 'eligible' || x.eval.status === 'borderline')
          .slice(0, 6)
          .map((x) => ({
            id: x.opp.id,
            company: x.opp.company,
            role: x.opp.role,
            ctc: x.opp.ctc,
            status: x.eval.status,
            deadline: x.opp.deadline,
          }));
        label = `Found ${matches.length} eligible alternative(s)`;
        explanation = matches.map((m) => `${m.company} (${m.role})`).join(', ') || 'No matching opportunities found.';
        output = matches;
        break;
      }

      case 'getApplicationStatus': {
        const companyFilter = typeof args.company === 'string' ? args.company.toLowerCase() : '';
        const list = companyFilter
          ? state.applications.filter((a) => a.company.toLowerCase().includes(companyFilter))
          : state.applications;
        label = `Retrieved ${list.length} application record(s)`;
        explanation = list.slice(0, 4).map((a) => `${a.company}: ${a.status}`).join(' | ') || 'No matching applications.';
        output = list;
        break;
      }

      case 'saveAgentActivity': {
        label = String(args.label || 'Agent step recorded');
        explanation = String(args.explanation || '');
        output = { saved: true };
        break;
      }

      default: {
        const errAct = makeActivity(
          toolName,
          `Unknown tool: ${toolName}`,
          'error',
          `Tool "${toolName}" is not registered in Nexora orchestrator.`,
          null,
          Date.now() - started,
          source
        );
        state.activities.push(errAct);
        return { ok: false, output: { error: `Unknown tool: ${toolName}` }, activity: errAct };
      }
    }

    const act = makeActivity(toolName, label, 'success', explanation, output, Date.now() - started, source);
    state.activities.push(act);
    return { ok: true, output, activity: act };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Tool execution error';
    const act = makeActivity(toolName, `${toolName} failed`, 'error', message, null, Date.now() - started, source);
    state.activities.push(act);
    return { ok: false, output: { error: message }, activity: act };
  }
}

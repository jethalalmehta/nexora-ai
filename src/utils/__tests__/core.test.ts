import { describe, it, expect } from 'vitest';
import { evaluateEligibility, normalizeBranch, isBranchEligible } from '../eligibility';
import {
  findDuplicateApplicationIndex,
  normalizeApplicationStatus,
  isValidExternalUrl,
} from '../applicationStatus';
import {
  parseNoticeDeterministic,
  detectDuplicateOrRevision,
  getNovaTechSampleCirculars,
  computeNoticeHash,
} from '../noticeParser';
import { generatePreparationPlanDeterministic } from '../adaptivePlanner';
import { generateIcsContent, detectCalendarConflicts } from '../calendarIcs';
import { analyzeResumeDeterministic } from '../resumeAnalyzer';
import { analyzeRejectionDeterministic } from '../rejectionAnalyzer';
import { detectOverdueItems } from '../notifications';
import { runLocalAgentGoal } from '../../agents/localOrchestrator';
import { Opportunity, StudentProfile, ScheduledReminder } from '../../types';

const amanStudent: StudentProfile = {
  name: 'Aman',
  email: 'aman@example.edu',
  college: 'NIT Jalandhar',
  degree: 'B.Tech',
  branch: 'CSE',
  graduationYear: 2026,
  cgpa: 7.8,
  activeBacklogs: 0,
  skills: ['DSA', 'SQL', 'OOP', 'Python'],
  resumeFileName: 'aman.pdf',
  targetRole: 'Software Engineer',
  dailyStudyHours: 3,
};

describe('Eligibility Engine (Phase 1 Fix)', () => {
  it('fixes the b === "CSE" bug: Mechanical student is NOT eligible for CSE/IT/ECE', () => {
    const result = evaluateEligibility(
      { minCgpa: 7.0, allowedBranches: ['CSE', 'IT', 'ECE'], backlogsAllowed: false },
      { ...amanStudent, branch: 'Mechanical Engineering', cgpa: 9.0 }
    );
    expect(result.branchPassed).toBe(false);
    expect(result.status).toBe('not_eligible');
    expect(result.reasons.some((r) => r.includes('Branch'))).toBe(true);
  });

  it('never matches empty student branch automatically', () => {
    const branchCheck = isBranchEligible('', ['CSE', 'IT']);
    expect(branchCheck.passed).toBeNull();
    const res = evaluateEligibility(
      { minCgpa: 7.0, allowedBranches: ['CSE', 'IT'], backlogsAllowed: false },
      { ...amanStudent, branch: '' }
    );
    expect(res.status).toBe('needs_verification');
  });

  it('supports explicitly defined branch aliases via exact matching', () => {
    expect(normalizeBranch('Computer Science & Engineering')).toBe('CSE');
    expect(normalizeBranch('Electronics & Communication (ECE)')).toBe('ECE');
    expect(normalizeBranch('Information Technology')).toBe('IT');
    expect(normalizeBranch('Electrical Engineering')).toBe('EE');
    expect(normalizeBranch('Electrical & Electronics Engineering')).toBe('EEE');

    const res = evaluateEligibility(
      { minCgpa: 7.5, allowedBranches: ['CSE', 'IT'], maxActiveBacklogs: 0 },
      { ...amanStudent, branch: 'Computer Science & Engineering', cgpa: 7.8, activeBacklogs: 0 }
    );
    expect(res.status).toBe('eligible');
    expect(res.branchPassed).toBe(true);
  });

  it('does not confuse Electrical (EE) with Computer Science & Engineering', () => {
    const branchCheck = isBranchEligible('Computer Science & Engineering', ['EE']);
    expect(branchCheck.passed).toBe(false);
  });

  it('supports "All" / "All Branches" only when genuinely allowed', () => {
    const res = evaluateEligibility(
      { minCgpa: 6.5, allowedBranches: ['All Branches'], maxActiveBacklogs: 1 },
      { ...amanStudent, branch: 'Civil Engineering', cgpa: 7.0, activeBacklogs: 1 }
    );
    expect(res.status).toBe('eligible');
  });

  it('enforces exact CGPA boundary and borderline margin', () => {
    const exactCutoff = evaluateEligibility(
      { minCgpa: 7.5, allowedBranches: ['CSE'], maxActiveBacklogs: 0 },
      { ...amanStudent, cgpa: 7.5 }
    );
    expect(exactCutoff.cgpaPassed).toBe(true);
    expect(exactCutoff.status).toBe('borderline');

    const belowCutoff = evaluateEligibility(
      { minCgpa: 7.5, allowedBranches: ['CSE'], maxActiveBacklogs: 0 },
      { ...amanStudent, cgpa: 7.49 }
    );
    expect(belowCutoff.cgpaPassed).toBe(false);
    expect(belowCutoff.status).toBe('not_eligible');
  });

  it('enforces maxActiveBacklogs boundary accurately', () => {
    const pass = evaluateEligibility(
      { minCgpa: 7.0, allowedBranches: ['CSE'], maxActiveBacklogs: 1 },
      { ...amanStudent, activeBacklogs: 1 }
    );
    expect(pass.backlogsPassed).toBe(true);
    expect(pass.status).toBe('eligible');

    const fail = evaluateEligibility(
      { minCgpa: 7.0, allowedBranches: ['CSE'], maxActiveBacklogs: 0 },
      { ...amanStudent, activeBacklogs: 1 }
    );
    expect(fail.backlogsPassed).toBe(false);
    expect(fail.status).toBe('not_eligible');
  });

  it('marks missing notice criteria as needs_verification', () => {
    const res = evaluateEligibility(
      { minCgpa: null, allowedBranches: [], maxActiveBacklogs: null },
      amanStudent
    );
    expect(res.status).toBe('needs_verification');
    expect(res.missingFields.length).toBeGreaterThanOrEqual(3);
  });
});

describe('Application Tracking Helpers', () => {
  it('prevents duplicate application entries by company+role while allowing distinct roles', () => {
    const list = [
      {
        id: '1',
        company: 'Microsoft',
        role: 'Frontend Engineer',
        ctc: '20 LPA',
        location: 'Hyd',
        appliedDate: 'today',
        status: 'Applied' as const,
        currentStage: 'Submitted',
      },
    ];
    expect(findDuplicateApplicationIndex(list, { company: 'microsoft', role: 'frontend engineer' })).toBe(0);
    expect(findDuplicateApplicationIndex(list, { company: 'Microsoft', role: 'Backend Engineer' })).toBe(-1);
  });

  it('migrates legacy In Progress status cleanly', () => {
    expect(normalizeApplicationStatus('In Progress')).toBe('Assessment Scheduled');
    expect(normalizeApplicationStatus('Application Opened')).toBe('Application Opened');
  });

  it('validates external URLs safely', () => {
    expect(isValidExternalUrl('https://careers.microsoft.com')).toBe(true);
    expect(isValidExternalUrl('javascript:alert(1)')).toBe(false);
    expect(isValidExternalUrl('Not specified')).toBe(false);
  });
});

describe('NovaTech Demo Notice Parsing, Duplicate Detection & Diffing', () => {
  it('extracts Circular 1 accurately without inventing missing fields', () => {
    const { circular1, fiveDaysDate } = getNovaTechSampleCirculars();
    const draft = parseNoticeDeterministic(circular1);
    expect(draft.company).toBe('NovaTech');
    expect(draft.role).toBe('Software Engineer');
    expect(draft.minCgpa).toBe(7.5);
    expect(draft.allowedBranches).toEqual(['CSE', 'IT', 'ECE']);
    expect(draft.maxActiveBacklogs).toBe(0);
    expect(draft.assessmentDate).toBe(fiveDaysDate);
    expect(draft.requiredSkills).toEqual(['DSA', 'SQL', 'OOP']);
    expect(draft.ctc).toBeNull();
    expect(draft.applyUrl).toBeNull();
  });

  it('detects exact duplicate notice when uploaded twice', () => {
    const { circular1, fiveDaysDate } = getNovaTechSampleCirculars();
    const draft1 = parseNoticeDeterministic(circular1);
    const existing: Opportunity = {
      id: 'opp-nova',
      company: 'NovaTech',
      role: 'Software Engineer',
      type: 'Full-time',
      ctc: 'Not specified',
      location: 'Not specified',
      deadline: 'Closes in 4 days',
      deadlineDays: 4,
      assessmentDate: fiveDaysDate,
      matchScore: 90,
      eligibility: {
        status: 'eligible',
        reasons: [],
        minCgpa: 7.5,
        userCgpa: 7.8,
        allowedBranches: ['CSE', 'IT', 'ECE'],
        userBranch: 'CSE',
        backlogsAllowed: false,
        maxActiveBacklogs: 0,
        hasActiveBacklogs: false,
      },
      skills: ['DSA', 'SQL', 'OOP'],
      rounds: [],
      description: '',
      noticeHash: computeNoticeHash(circular1),
      source: 'Sample Demo Notice',
    };
    const dup = detectDuplicateOrRevision(draft1, [existing]);
    expect(dup.kind).toBe('exact_duplicate');
  });

  it('detects revised Circular 2 assessment date change accurately', () => {
    const { circular2, fiveDaysDate, tomorrowDate } = getNovaTechSampleCirculars();
    const draft2 = parseNoticeDeterministic(circular2);
    const existing: Opportunity = {
      id: 'opp-nova',
      company: 'NovaTech',
      role: 'Software Engineer',
      type: 'Full-time',
      ctc: 'Not specified',
      location: 'Not specified',
      deadline: 'Closes in 4 days',
      deadlineDays: 4,
      assessmentDate: fiveDaysDate,
      matchScore: 90,
      eligibility: {
        status: 'eligible',
        reasons: [],
        minCgpa: 7.5,
        userCgpa: 7.8,
        allowedBranches: ['CSE', 'IT', 'ECE'],
        userBranch: 'CSE',
        backlogsAllowed: false,
        maxActiveBacklogs: 0,
        hasActiveBacklogs: false,
      },
      skills: ['DSA', 'SQL', 'OOP'],
      rounds: [],
      description: '',
      noticeHash: 'old_hash',
      source: 'Sample Demo Notice',
    };
    const rev = detectDuplicateOrRevision(draft2, [existing]);
    expect(rev.kind).toBe('revised_notice');
    expect(rev.changedFields.length).toBe(1);
    expect(rev.changedFields[0]).toEqual({
      field: 'Assessment Date',
      oldValue: fiveDaysDate,
      newValue: tomorrowDate,
    });
  });
});

describe('Adaptive Preparation Planner & Replanning', () => {
  it('generates a 5-day plan prioritizing weak DSA (45%) and replans to 1-day sprint within 3h/day', () => {
    const { fiveDaysDate, tomorrowDate } = getNovaTechSampleCirculars();
    const opp5: Opportunity = {
      id: 'opp-nova',
      company: 'NovaTech',
      role: 'Software Engineer',
      type: 'Full-time',
      ctc: 'Not specified',
      location: 'Not specified',
      deadline: `Assessment: ${fiveDaysDate}`,
      deadlineDays: 5,
      assessmentDate: fiveDaysDate,
      matchScore: 90,
      eligibility: {
        status: 'eligible',
        reasons: [],
        minCgpa: 7.5,
        userCgpa: 7.8,
        allowedBranches: ['CSE', 'IT', 'ECE'],
        userBranch: 'CSE',
        backlogsAllowed: false,
        maxActiveBacklogs: 0,
        hasActiveBacklogs: false,
      },
      skills: ['DSA', 'SQL', 'OOP'],
      rounds: [],
      description: '',
      source: 'Sample Demo Notice',
    };
    const scores = { DSA: 45, DBMS: 80, 'Operating Systems': 70, Aptitude: 60, SQL: 72, OOP: 62 };

    const plan5 = generatePreparationPlanDeterministic({
      opportunity: opp5,
      student: amanStudent,
      skillScores: scores,
    });
    expect(plan5.totalDays).toBe(5);
    expect(plan5.prioritizedTopics[0].topic).toBe('DSA');
    expect(plan5.prioritizedTopics[0].priority).toBe('Critical');
    plan5.days.forEach((d) => expect(d.allocatedMinutes).toBeLessThanOrEqual(180));

    // Mark first task complete to verify preservation on replan
    plan5.days[0].tasks[0].completed = true;

    const plan1 = generatePreparationPlanDeterministic({
      opportunity: { ...opp5, assessmentDate: tomorrowDate, deadlineDays: 1 },
      student: amanStudent,
      skillScores: scores,
      existingPlan: plan5,
    });
    expect(plan1.totalDays).toBe(1);
    expect(plan1.days[0].allocatedMinutes).toBeLessThanOrEqual(180);
    expect(plan1.replanDiff?.previousDays).toBe(5);
    expect(plan1.replanDiff?.newDays).toBe(1);
    expect(plan1.replanDiff?.preservedCompletedCount).toBe(1);
  });
});

describe('Calendar ICS, Resume & Rejection Utilities', () => {
  it('generates valid RFC 5545 ICS and detects date conflicts', () => {
    const reminders: ScheduledReminder[] = [
      {
        id: 'rem-1',
        opportunityId: 'opp-nova',
        company: 'NovaTech',
        title: 'NovaTech Assessment',
        eventType: 'assessment',
        startDate: '2026-12-27',
        description: 'Online test',
        provider: 'ics',
        updatedAt: new Date().toISOString(),
        revisionCount: 1,
      },
    ];
    const ics = generateIcsContent(reminders);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('SEQUENCE:1');
    expect(ics).toContain('SUMMARY:NovaTech Assessment');
    expect(ics).toContain('END:VCALENDAR');
    expect(detectCalendarConflicts('2026-12-27', reminders, 'opp-other').length).toBe(1);
    expect(detectCalendarConflicts('2026-12-27', reminders, 'opp-nova').length).toBe(0);
  });

  it('analyzes resume without fabricating missing skills', () => {
    const opp: Opportunity = {
      id: 'opp-1',
      company: 'NovaTech',
      role: 'Software Engineer',
      type: 'Full-time',
      ctc: 'Not specified',
      location: 'Not specified',
      deadline: 'TBD',
      deadlineDays: 5,
      matchScore: 80,
      eligibility: {
        status: 'eligible',
        reasons: [],
        minCgpa: 7.5,
        userCgpa: 7.8,
        allowedBranches: ['CSE'],
        userBranch: 'CSE',
        backlogsAllowed: false,
        maxActiveBacklogs: 0,
        hasActiveBacklogs: false,
      },
      skills: ['DSA', 'SQL', 'Kubernetes'],
      rounds: [],
      description: 'Software engineer role needing DSA, SQL, and Kubernetes.',
      source: 'TPO Notice',
    };
    const res = analyzeResumeDeterministic({
      resumeText: 'Projects:\n• Built a Python FastAPI app with SQL database\n• Worked on DSA problem tracker',
      resumeFileName: 'aman.pdf',
      opportunity: opp,
      student: amanStudent,
    });
    expect(res.matchedSkills).toContain('DSA');
    expect(res.matchedSkills).toContain('SQL');
    expect(res.missingSkills).toContain('Kubernetes');
    expect(res.scoreDisclaimer).toMatch(/internal heuristic estimate/i);
  });

  it('distinguishes confirmed feedback from possible explanations in rejection analysis', () => {
    const rej = analyzeRejectionDeterministic({
      input: {
        company: 'NovaTech',
        role: 'Software Engineer',
        stage: 'Aptitude / Online Test',
        personalObservations: 'Ran out of time in quant section',
        rejectionEmail: 'Unfortunately we are unable to move forward at this time.',
      },
      previousRejections: [],
      practiceHistory: [],
      opportunities: [],
    });
    expect(rej.confirmedFeedback?.length).toBeGreaterThan(0);
    expect(rej.possibleExplanations?.length).toBeGreaterThan(0);
    expect(rej.recoveryPlan?.weakTopics).toContain('Aptitude');
  });

  it('detects overdue tasks and deadlines automatically on app open', () => {
    const alerts = detectOverdueItems({
      tasks: [
        {
          id: 't1',
          icon: '🧠',
          title: 'Overdue DSA task',
          subtitle: 'test',
          current: 0,
          target: 5,
          unit: 'MCQs',
          completed: false,
          targetTab: 'practice',
          deadline: '2020-01-01',
        },
        {
          id: 't2',
          icon: '✅',
          title: 'Completed past task',
          subtitle: 'test',
          current: 5,
          target: 5,
          unit: 'MCQs',
          completed: true,
          targetTab: 'practice',
          deadline: '2020-01-01',
        },
      ],
      reminders: [],
      opportunities: [],
    });
    expect(alerts.length).toBe(1);
    expect(alerts[0].title).toBe('Overdue DSA task');
    expect(alerts[0].daysOverdue).toBeGreaterThan(0);
  });

  it('runs autonomous local agent Observe->Analyze->Plan->Execute loop with zero API keys', async () => {
    const res = await runLocalAgentGoal('Find companies I am eligible for', {
      student: amanStudent,
      opportunities: [
        {
          id: 'opp-a',
          company: 'NovaTech',
          role: 'Software Engineer',
          type: 'Full-time',
          ctc: 'Not specified',
          location: 'Not specified',
          deadline: 'TBD',
          deadlineDays: 5,
          matchScore: 90,
          eligibility: {
            status: 'eligible',
            reasons: [],
            minCgpa: 7.5,
            userCgpa: 7.8,
            allowedBranches: ['CSE', 'IT'],
            userBranch: 'CSE',
            backlogsAllowed: false,
            maxActiveBacklogs: 0,
            hasActiveBacklogs: false,
          },
          skills: ['DSA', 'SQL', 'OOP'],
          rounds: [],
          description: '',
          source: 'Sample Demo Notice',
        },
        {
          id: 'opp-b',
          company: 'MechCorp',
          role: 'CAD Engineer',
          type: 'Full-time',
          ctc: 'Not specified',
          location: 'Not specified',
          deadline: 'TBD',
          deadlineDays: 5,
          matchScore: 40,
          eligibility: {
            status: 'not_eligible',
            reasons: [],
            minCgpa: 6.0,
            userCgpa: 7.8,
            allowedBranches: ['ME'],
            userBranch: 'CSE',
            backlogsAllowed: false,
            maxActiveBacklogs: 0,
            hasActiveBacklogs: false,
          },
          skills: ['CAD'],
          rounds: [],
          description: '',
          source: 'TPO Notice',
        },
      ],
      applications: [],
      dailyGoals: [],
      practiceHistory: [],
      skillScores: { DSA: 45, SQL: 72, OOP: 62 },
      activePlan: null,
      reminders: [],
      rejections: [],
    });
    expect(res.usedMode).toBe('rule_based');
    expect(res.reply).toContain('NovaTech');
    expect(res.reply).not.toContain('MechCorp');
    expect(res.activities.length).toBeGreaterThanOrEqual(2);
  });
});

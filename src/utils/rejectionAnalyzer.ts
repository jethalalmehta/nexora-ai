import { Opportunity, PracticeHistoryEntry, PracticeTopic, RejectionRecord } from '../types';
import { addDaysISO } from './noticeParser';
import { mapSkillToPracticeTopic } from './adaptivePlanner';

export interface RejectionAnalysisInput {
  company: string;
  role: string;
  stage: RejectionRecord['stage'];
  assessmentScore?: string;
  questionsAttempted?: string;
  interviewFeedback?: string;
  difficultTopics?: string[];
  personalObservations?: string;
  rejectionEmail?: string;
}

/**
 * Evidence-based rejection recovery engine.
 * Clearly separates confirmed feedback from possible explanations — never claims
 * to know a company's unstated hiring decision.
 */
export function analyzeRejectionDeterministic(params: {
  input: RejectionAnalysisInput;
  previousRejections: RejectionRecord[];
  practiceHistory: PracticeHistoryEntry[];
  opportunities: Opportunity[];
}): RejectionRecord {
  const { input, previousRejections, practiceHistory, opportunities } = params;

  const confirmedFeedback: string[] = [];
  const possibleExplanations: string[] = [];

  if (input.interviewFeedback && input.interviewFeedback.trim()) {
    confirmedFeedback.push(`Direct feedback provided: "${input.interviewFeedback.trim()}"`);
  }
  if (input.assessmentScore && input.assessmentScore.trim()) {
    confirmedFeedback.push(`Self-reported assessment score: ${input.assessmentScore.trim()}`);
  }
  if (input.questionsAttempted && input.questionsAttempted.trim()) {
    confirmedFeedback.push(`Questions attempted: ${input.questionsAttempted.trim()}`);
  }
  if (input.rejectionEmail && input.rejectionEmail.trim()) {
    const emailSnippet = input.rejectionEmail.trim().slice(0, 220);
    const isGeneric = /unable to move forward|unfortunately|other candidates|not shortlisted|high volume/i.test(
      emailSnippet
    );
    if (isGeneric) {
      confirmedFeedback.push('Rejection email appears to be a standard template without specific technical feedback.');
    } else {
      confirmedFeedback.push(`Email excerpt: "${emailSnippet}"`);
    }
  }
  if (confirmedFeedback.length === 0) {
    confirmedFeedback.push('No confirmed recruiter or interviewer feedback was provided.');
  }

  // Gather recurring patterns from evidence + history
  const textBlob = [
    input.interviewFeedback || '',
    ...(input.difficultTopics || []),
    input.personalObservations || '',
    input.rejectionEmail || '',
  ]
    .join(' ')
    .toLowerCase();

  const weakTopicsSet = new Set<string>(
    (input.difficultTopics || []).map((t) => t.trim()).filter(Boolean)
  );

  // Pull weak topics from practice history
  const historyWeakMap: Record<string, number> = {};
  for (const h of practiceHistory) {
    for (const w of h.weakTopics || []) {
      historyWeakMap[w.topic] = (historyWeakMap[w.topic] || 0) + w.mistakes;
    }
  }

  // Check stage-specific possible explanations (always framed as hypotheses)
  if (input.stage === 'Aptitude / Online Test') {
    if (/time|speed|slow|ran out|unfinished/.test(textBlob)) {
      possibleExplanations.push('Possible explanation: Time-management pressure under timed OA sections may have reduced completion rate.');
      weakTopicsSet.add('Aptitude');
    } else {
      possibleExplanations.push('Possible explanation: Either sectional cutoffs, speed on timed problems, or edge-case accuracy on coding questions could have played a role (unconfirmed without score report).');
    }
  } else if (input.stage === 'Technical Round 1' || input.stage === 'Technical Round 2') {
    if (/dsa|dp|graph|tree|array|sliding|algo/.test(textBlob)) weakTopicsSet.add('DSA');
    if (/sql|dbms|query|index|acid/.test(textBlob)) weakTopicsSet.add('SQL');
    if (/oop|design|lld|solid|concurrency|mutex/.test(textBlob)) weakTopicsSet.add('OOP');
    if (/os|process|thread|deadlock|memory/.test(textBlob)) weakTopicsSet.add('Operating Systems');
    if (/react|js|javascript|event loop|frontend/.test(textBlob)) weakTopicsSet.add('JavaScript');
    possibleExplanations.push(
      'Possible explanation: Depth of technical explanation, edge-case testing, or live problem-solving communication may be worth strengthening (cannot confirm company’s exact rubric).'
    );
  } else {
    possibleExplanations.push(
      'Possible explanation: Role fit, communication clarity, or structured behavioral examples (STAR method) could be worth refining (unconfirmed).'
    );
  }

  // Compare against past rejections at same stage
  const sameStageCount = previousRejections.filter((r) => r.stage === input.stage).length;
  if (sameStageCount >= 1) {
    possibleExplanations.push(
      `Recurring pattern detected: ${sameStageCount + 1} recorded rejection(s) occurred at the "${input.stage}" stage.`
    );
  }

  // Merge top recurring practice mistake topic
  const topHistoryWeak = Object.entries(historyWeakMap).sort((a, b) => b[1] - a[1])[0];
  if (topHistoryWeak) {
    weakTopicsSet.add(topHistoryWeak[0]);
    possibleExplanations.push(
      `Cross-check with practice logs: "${topHistoryWeak[0]}" has ${topHistoryWeak[1]} recorded mistake(s) in your quizzes.`
    );
  }

  const weakTopics = Array.from(weakTopicsSet).slice(0, 4);
  if (weakTopics.length === 0) {
    weakTopics.push(input.stage === 'Aptitude / Online Test' ? 'Aptitude' : 'DSA');
  }

  // Build targeted recovery actions
  const actions = weakTopics.map((wt) => {
    const mappedTopic = mapSkillToPracticeTopic(wt) || (['DSA', 'SQL', 'DBMS', 'OOP', 'Aptitude', 'Operating Systems', 'JavaScript'].includes(wt) ? (wt as PracticeTopic) : 'DSA');
    return {
      title: `Complete targeted ${mappedTopic} drill`,
      topic: mappedTopic,
      estimatedMinutes: 45,
      reason: `Addresses evidence-linked gap from ${input.company} (${input.stage}).`,
    };
  });

  // Recommend eligible verified opportunities
  const recommendedOpportunityIds = opportunities
    .filter(
      (o) =>
        o.company.toLowerCase() !== input.company.toLowerCase() &&
        (o.eligibility.status === 'eligible' || o.eligibility.status === 'borderline')
    )
    .slice(0, 3)
    .map((o) => o.id);

  const primaryCause =
    input.interviewFeedback?.trim() ||
    input.personalObservations?.trim() ||
    `Unconfirmed — eliminated at ${input.stage}. Reviewing ${weakTopics.join(', ')} is the highest-leverage next step.`;

  const takeaway = `Separate what's confirmed from guesswork: focus the next 3 days on ${weakTopics.join(', ')} and reassess on ${addDaysISO(3)}.`;

  return {
    id: `rej-${Date.now()}`,
    company: input.company.trim(),
    role: input.role.trim() || 'Software Engineer',
    stage: input.stage,
    date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    assessmentScore: input.assessmentScore,
    questionsAttempted: input.questionsAttempted,
    interviewFeedback: input.interviewFeedback,
    difficultTopics: input.difficultTopics,
    personalObservations: input.personalObservations,
    rejectionEmail: input.rejectionEmail,
    primaryCause,
    takeaway,
    confirmedFeedback,
    possibleExplanations,
    recoveryPlan: {
      weakTopics,
      actions,
      reassessmentDate: addDaysISO(3),
      recommendedOpportunityIds,
    },
    analyzedBy: 'deterministic',
  };
}

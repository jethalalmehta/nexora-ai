import {
  DailyGoal,
  Opportunity,
  PracticeHistoryEntry,
  PracticeTopic,
  PreparationPlan,
  PreparationPlanDay,
  SkillScores,
  StudentProfile,
} from '../types';
import { addDaysISO, daysUntilISO } from './noticeParser';

const SKILL_TO_TOPIC_MAP: { keywords: string[]; topic: PracticeTopic }[] = [
  { keywords: ['dsa', 'data structure', 'algorithm', 'coding', 'problem solving'], topic: 'DSA' },
  { keywords: ['sql', 'query', 'postgres', 'mysql'], topic: 'SQL' },
  { keywords: ['dbms', 'database', 'acid', 'indexing'], topic: 'DBMS' },
  { keywords: ['oop', 'object oriented', 'design pattern', 'solid', 'polymorphism'], topic: 'OOP' },
  { keywords: ['os', 'operating system', 'linux', 'process', 'thread', 'concurrency'], topic: 'Operating Systems' },
  { keywords: ['network', 'tcp', 'http', 'dns'], topic: 'Computer Networks' },
  { keywords: ['aptitude', 'quant', 'numerical', 'probability'], topic: 'Aptitude' },
  { keywords: ['logical', 'reasoning', 'puzzle'], topic: 'Logical Reasoning' },
  { keywords: ['javascript', 'react', 'frontend', 'html', 'css', 'typescript', 'node'], topic: 'JavaScript' },
  { keywords: ['python', 'fastapi', 'django', 'pandas'], topic: 'Python' },
  { keywords: ['java', 'spring'], topic: 'Java' },
  { keywords: ['system design', 'lld', 'hld', 'architecture'], topic: 'System Design Basics' },
  { keywords: ['software engineering', 'git', 'docker', 'ci/cd', 'testing'], topic: 'Software Engineering' },
];

export function mapSkillToPracticeTopic(skill: string): PracticeTopic | null {
  const lower = skill.toLowerCase();
  for (const entry of SKILL_TO_TOPIC_MAP) {
    if (entry.keywords.some((k) => lower.includes(k))) {
      return entry.topic;
    }
  }
  return null;
}

export function getRequiredTopicsForOpportunity(opp: Opportunity): PracticeTopic[] {
  const topics = new Set<PracticeTopic>();
  for (const skill of opp.skills || []) {
    const mapped = mapSkillToPracticeTopic(skill);
    if (mapped) topics.add(mapped);
  }
  if (topics.size === 0) {
    topics.add('DSA');
    topics.add('OOP');
    topics.add('SQL');
  }
  return Array.from(topics);
}

/**
 * Compute prioritized topics based on opportunity requirements and real student skill scores.
 * Weak required topics get Critical/High priority.
 */
export function analyzeSkillGapsDeterministic(
  opp: Opportunity,
  skillScores: SkillScores,
  student: StudentProfile
): {
  requiredTopics: PracticeTopic[];
  prioritized: {
    topic: PracticeTopic;
    currentScore: number;
    priority: 'Critical' | 'High' | 'Medium' | 'Low';
    rationale: string;
  }[];
  missingSkills: string[];
  missingDocuments: string[];
} {
  const requiredTopics = getRequiredTopicsForOpportunity(opp);
  const studentSkillsLower = (student.skills || []).map((s) => s.toLowerCase());

  const missingSkills = (opp.skills || []).filter(
    (req) => !studentSkillsLower.some((st) => st.includes(req.toLowerCase()) || req.toLowerCase().includes(st))
  );

  const studentDocsLower = (student.availableDocuments || ['Updated Resume']).map((d) => d.toLowerCase());
  const missingDocuments = (opp.requiredDocuments || []).filter(
    (doc) => !studentDocsLower.some((sd) => sd.includes(doc.toLowerCase()) || doc.toLowerCase().includes(sd))
  );

  const prioritized = requiredTopics
    .map((topic) => {
      const score = typeof skillScores[topic] === 'number' ? skillScores[topic] : 50;
      let priority: 'Critical' | 'High' | 'Medium' | 'Low' = 'Medium';
      let rationale = `Required for ${opp.company} ${opp.role}.`;

      if (score < 50) {
        priority = 'Critical';
        rationale = `Current score is ${score}% — major gap for ${opp.company}'s upcoming round.`;
      } else if (score < 68) {
        priority = 'High';
        rationale = `Current score is ${score}% — needs targeted drills to clear cutoff reliably.`;
      } else if (score < 80) {
        priority = 'Medium';
        rationale = `Current score is ${score}% — quick revision recommended.`;
      } else {
        priority = 'Low';
        rationale = `Strong baseline (${score}%) — light maintenance review only.`;
      }

      return { topic, currentScore: score, priority, rationale };
    })
    .sort((a, b) => a.currentScore - b.currentScore);

  return { requiredTopics, prioritized, missingSkills, missingDocuments };
}

function getIconForTopic(topic: PracticeTopic): string {
  switch (topic) {
    case 'DSA':
      return '🧠';
    case 'SQL':
    case 'DBMS':
      return '🗄️';
    case 'OOP':
    case 'System Design Basics':
      return '🏗️';
    case 'Aptitude':
    case 'Logical Reasoning':
      return '⚡';
    default:
      return '📚';
  }
}

/**
 * Generate a realistic preparation plan strictly bounded by student's dailyStudyHours.
 */
export function generatePreparationPlanDeterministic(params: {
  opportunity: Opportunity;
  student: StudentProfile;
  skillScores: SkillScores;
  practiceHistory?: PracticeHistoryEntry[];
  existingPlan?: PreparationPlan | null;
  generatedBy?: 'gemini' | 'deterministic';
}): PreparationPlan {
  const { opportunity, student, skillScores, existingPlan } = params;
  const dailyHours = Math.max(1, Math.min(8, student.dailyStudyHours || 3));
  const dailyStudyMinutes = Math.round(dailyHours * 60);

  const daysUntilAssessment = daysUntilISO(opportunity.assessmentDate || opportunity.deadlineDate);
  const totalDays = Math.max(
    1,
    Math.min(14, daysUntilAssessment !== null && daysUntilAssessment > 0 ? daysUntilAssessment : opportunity.deadlineDays && opportunity.deadlineDays > 0 ? opportunity.deadlineDays : 5)
  );

  const gapReport = analyzeSkillGapsDeterministic(opportunity, skillScores, student);
  const prioritized = gapReport.prioritized;

  // Preserve any already-completed tasks from existing plan for the same company/role
  const completedTasks: DailyGoal[] = [];
  if (existingPlan) {
    for (const day of existingPlan.days) {
      for (const task of day.tasks) {
        if (task.completed) completedTasks.push(task);
      }
    }
  }

  const days: PreparationPlanDay[] = [];
  const postponedTasks: DailyGoal[] = [];

  if (totalDays === 1) {
    // Focused 1-day high-impact revision plan strictly within dailyStudyMinutes
    let remainingMinutes = dailyStudyMinutes;
    const tasks: DailyGoal[] = [];
    const compressedTopics = prioritized.filter((p) => p.priority === 'Critical' || p.priority === 'High');
    const activeTopics = compressedTopics.length > 0 ? compressedTopics : prioritized.slice(0, 2);

    // Move Low-priority topics to postponed list for transparency
    for (const p of prioritized) {
      if (!activeTopics.some((a) => a.topic === p.topic)) {
        postponedTasks.push({
          id: `postponed-${opportunity.id}-${p.topic}`,
          icon: getIconForTopic(p.topic),
          title: `${p.topic} maintenance review`,
          subtitle: `Postponed due to compressed 1-day timeline (current score: ${p.currentScore}%)`,
          current: 0,
          target: 1,
          unit: 'session',
          completed: false,
          targetTab: 'practice',
          practiceTopic: p.topic,
          difficulty: 'Easy',
          estimatedMinutes: 30,
          priority: 'Low',
          deadline: opportunity.assessmentDate || opportunity.deadlineDate || 'Tomorrow',
          reason: `Deferred to protect focus on weaker required topics within ${dailyHours}h/day limit.`,
          status: 'postponed',
          linkedCompany: opportunity.company,
        });
      }
    }

    const totalWeight = activeTopics.reduce((sum, t) => sum + Math.max(10, 100 - t.currentScore), 0);
    activeTopics.forEach((t, idx) => {
      if (remainingMinutes < 25) return;
      const weight = Math.max(10, 100 - t.currentScore);
      const rawAlloc = idx === activeTopics.length - 1 ? remainingMinutes - 30 : Math.round((weight / totalWeight) * (dailyStudyMinutes - 30));
      const alloc = Math.max(30, Math.min(remainingMinutes, rawAlloc));
      remainingMinutes -= alloc;

      tasks.push({
        id: `plan-${opportunity.id}-d1-${t.topic.toLowerCase().replace(/\s+/g, '_')}`,
        icon: getIconForTopic(t.topic),
        title: `Urgent ${t.topic} Revision (${opportunity.company})`,
        subtitle: `High-yield MCQs & concepts — score ${t.currentScore}% → target ≥75%`,
        current: 0,
        target: t.priority === 'Critical' ? 10 : 5,
        unit: 'MCQs',
        completed: false,
        targetTab: 'practice',
        practiceTopic: t.topic,
        difficulty: t.currentScore < 50 ? 'Medium' : 'Hard',
        estimatedMinutes: alloc,
        priority: t.priority,
        deadline: opportunity.assessmentDate || 'Tomorrow',
        reason: `Assessment rescheduled to tomorrow. ${t.rationale}`,
        dayIndex: 1,
        status: 'active',
        linkedCompany: opportunity.company,
      });
    });

    // Final timed mock sprint if time allows
    if (remainingMinutes >= 20) {
      tasks.push({
        id: `plan-${opportunity.id}-d1-mock`,
        icon: '🎯',
        title: `Timed Mini-Mock & Checklist (${opportunity.company})`,
        subtitle: `Final 30-min speed check + verify required documents`,
        current: 0,
        target: 1,
        unit: 'sprint',
        completed: false,
        targetTab: 'prepare',
        estimatedMinutes: remainingMinutes,
        priority: 'High',
        deadline: opportunity.assessmentDate || 'Tomorrow',
        reason: 'Simulates test pacing and prevents careless mistakes before tomorrow’s assessment.',
        dayIndex: 1,
        status: 'active',
        linkedCompany: opportunity.company,
      });
    }

    days.push({
      day: 1,
      date: addDaysISO(0),
      focus: `1-Day Urgent Revision Sprint (${activeTopics.map((t) => t.topic).join(' + ')})`,
      allocatedMinutes: tasks.reduce((s, t) => s + (t.estimatedMinutes || 0), 0),
      tasks,
    });
  } else {
    // Multi-day realistic plan
    for (let d = 1; d <= totalDays; d++) {
      const dateIso = addDaysISO(d - 1);
      const tasks: DailyGoal[] = [];
      let remaining = dailyStudyMinutes;

      if (d === totalDays) {
        // Final day: mock + weak area consolidation
        const weakest = prioritized[0];
        const mockMins = Math.min(60, Math.round(remaining * 0.45));
        remaining -= mockMins;
        tasks.push({
          id: `plan-${opportunity.id}-d${d}-mock`,
          icon: '🎯',
          title: `Full Mock Assessment (${opportunity.company})`,
          subtitle: `Timed dress rehearsal covering ${prioritized.map((p) => p.topic).join(', ')}`,
          current: 0,
          target: 1,
          unit: 'mock',
          completed: false,
          targetTab: 'prepare',
          estimatedMinutes: mockMins,
          priority: 'High',
          deadline: dateIso,
          reason: 'Final readiness verification before assessment day.',
          dayIndex: d,
          status: 'active',
          linkedCompany: opportunity.company,
        });
        if (weakest && remaining >= 30) {
          tasks.push({
            id: `plan-${opportunity.id}-d${d}-rev`,
            icon: getIconForTopic(weakest.topic),
            title: `Weak-Area Final Polish: ${weakest.topic}`,
            subtitle: `Review past mistakes & key patterns (${weakest.currentScore}%)`,
            current: 0,
            target: 5,
            unit: 'MCQs',
            completed: false,
            targetTab: 'practice',
            practiceTopic: weakest.topic,
            difficulty: 'Medium',
            estimatedMinutes: remaining,
            priority: weakest.priority,
            deadline: dateIso,
            reason: weakest.rationale,
            dayIndex: d,
            status: 'active',
            linkedCompany: opportunity.company,
          });
        }
      } else {
        // Rotate prioritizing weaker topics heavily in early days
        const primary = prioritized[(d - 1) % Math.max(1, Math.min(2, prioritized.length))];
        const secondary = prioritized[(d % prioritized.length)];

        if (primary) {
          const alloc = Math.min(remaining, Math.round(dailyStudyMinutes * 0.55));
          remaining -= alloc;
          tasks.push({
            id: `plan-${opportunity.id}-d${d}-${primary.topic.toLowerCase().replace(/\s+/g, '_')}`,
            icon: getIconForTopic(primary.topic),
            title: `${primary.topic} Deep Practice`,
            subtitle: `Day ${d} priority for ${opportunity.company} (current: ${primary.currentScore}%)`,
            current: 0,
            target: primary.currentScore < 55 ? 10 : 6,
            unit: 'MCQs',
            completed: false,
            targetTab: 'practice',
            practiceTopic: primary.topic,
            difficulty: d === 1 ? 'Easy' : primary.currentScore < 55 ? 'Medium' : 'Hard',
            estimatedMinutes: alloc,
            priority: primary.priority,
            deadline: dateIso,
            reason: primary.rationale,
            dayIndex: d,
            status: 'active',
            linkedCompany: opportunity.company,
          });
        }

        if (secondary && secondary.topic !== primary?.topic && remaining >= 30) {
          const alloc = Math.min(remaining, Math.round(dailyStudyMinutes * 0.3));
          remaining -= alloc;
          tasks.push({
            id: `plan-${opportunity.id}-d${d}-${secondary.topic.toLowerCase().replace(/\s+/g, '_')}-2`,
            icon: getIconForTopic(secondary.topic),
            title: `${secondary.topic} Concepts & Drill`,
            subtitle: `Targeted reinforcement (current: ${secondary.currentScore}%)`,
            current: 0,
            target: 5,
            unit: 'MCQs',
            completed: false,
            targetTab: 'practice',
            practiceTopic: secondary.topic,
            difficulty: 'Medium',
            estimatedMinutes: alloc,
            priority: secondary.priority,
            deadline: dateIso,
            reason: secondary.rationale,
            dayIndex: d,
            status: 'active',
            linkedCompany: opportunity.company,
          });
        }

        if (remaining >= 20) {
          tasks.push({
            id: `plan-${opportunity.id}-d${d}-apply`,
            icon: '📝',
            title: d === 1 ? `Review ${opportunity.company} Eligibility & Docs` : `Review Mistakes & Short Notes`,
            subtitle:
              d === 1
                ? 'Check cutoff criteria & prepare required documents'
                : 'Log wrong MCQ explanations into quick revision notes',
            current: 0,
            target: 1,
            unit: 'check',
            completed: false,
            targetTab: d === 1 ? 'companies' : 'practice',
            estimatedMinutes: remaining,
            priority: d === 1 ? 'High' : 'Low',
            deadline: dateIso,
            reason:
              d === 1
                ? 'Prevents last-minute document or eligibility surprises.'
                : 'Spaced repetition converts mistakes into retained concepts.',
            dayIndex: d,
            status: 'active',
            linkedCompany: opportunity.company,
          });
        }
      }

      days.push({
        day: d,
        date: dateIso,
        focus:
          d === totalDays
            ? 'Mock Test & Final Consolidation'
            : tasks.map((t) => t.practiceTopic || 'Checklist').filter((v, i, a) => a.indexOf(v) === i).join(' + '),
        allocatedMinutes: tasks.reduce((s, t) => s + (t.estimatedMinutes || 0), 0),
        tasks,
      });
    }
  }

  // Replan diff metadata when replacing an existing plan
  let replanDiff: PreparationPlan['replanDiff'] | undefined;
  if (existingPlan) {
    replanDiff = {
      previousDays: existingPlan.totalDays,
      newDays: totalDays,
      previousAssessmentDate: existingPlan.assessmentDate,
      newAssessmentDate: opportunity.assessmentDate || opportunity.deadlineDate,
      preservedCompletedCount: completedTasks.length,
      postponedCount: postponedTasks.length,
      explanation:
        totalDays < existingPlan.totalDays
          ? `Deadline compressed from ${existingPlan.totalDays} days to ${totalDays} day${totalDays === 1 ? '' : 's'}. Preserved ${completedTasks.length} completed task(s), deferred ${postponedTasks.length} lower-priority task(s), and focused your ${dailyHours}h budget on weakest required topics (${prioritized
              .slice(0, 2)
              .map((p) => `${p.topic} ${p.currentScore}%`)
              .join(', ')}).`
          : `Plan updated to ${totalDays} day(s) for ${opportunity.company} ${opportunity.role} within ${dailyHours}h/day.`,
      changedAt: new Date().toISOString(),
    };
  }

  return {
    id: existingPlan?.id || `plan-${opportunity.id}-${Date.now()}`,
    opportunityId: opportunity.id,
    company: opportunity.company,
    role: opportunity.role,
    totalDays,
    assessmentDate: opportunity.assessmentDate || opportunity.deadlineDate,
    dailyStudyMinutes,
    createdAt: existingPlan?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    reason: `Personalized ${totalDays}-day plan capped at ${dailyHours}h/day, prioritizing ${prioritized
      .slice(0, 2)
      .map((p) => `${p.topic} (${p.currentScore}%)`)
      .join(' and ')} for ${opportunity.company} ${opportunity.role}.`,
    prioritizedTopics: prioritized,
    days,
    postponedTasks,
    replanDiff,
    generatedBy: params.generatedBy || 'deterministic',
  };
}

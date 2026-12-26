import { FunctionDeclaration, Type } from '@google/genai';

/**
 * All 16 official Gemini FunctionDeclaration tool definitions for Nexora AI.
 * Consequential external actions (submitting job applications, sending emails,
 * modifying external accounts) are intentionally excluded or require explicit approval.
 */
export const NEXORA_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'extractPlacementNotice',
    description:
      'Parse an untrusted placement circular, email, WhatsApp message, or announcement text into structured opportunity fields and check for duplicates or revised notices. Never invent missing fields.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        rawText: { type: Type.STRING, description: 'Raw announcement text to extract fields from.' },
        extractedCompany: { type: Type.STRING, description: 'Explicitly stated company name if found.' },
        extractedRole: { type: Type.STRING, description: 'Explicitly stated job title if found.' },
        minCgpa: { type: Type.NUMBER, description: 'Minimum CGPA cutoff ONLY if explicitly stated.' },
        allowedBranches: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Eligible branches list ONLY if explicitly stated.',
        },
        maxActiveBacklogs: {
          type: Type.NUMBER,
          description: 'Maximum active backlogs allowed ONLY if explicitly stated.',
        },
        requiredSkills: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Skills required for the role.',
        },
        assessmentDate: {
          type: Type.STRING,
          description: 'Assessment date in ISO YYYY-MM-DD if explicitly stated.',
        },
        applicationDeadline: {
          type: Type.STRING,
          description: 'Application deadline in ISO YYYY-MM-DD if explicitly stated.',
        },
      },
      required: ['rawText'],
    },
  },
  {
    name: 'getStudentProfile',
    description: 'Retrieve the current student academic profile, target role, skills, documents, and daily study hours.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'evaluateEligibility',
    description:
      'Deterministically verify student eligibility against minimum CGPA, exact branch aliases, active backlogs, and graduation year. Always use this tool instead of calculating eligibility in text.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        company: { type: Type.STRING, description: 'Target company name.' },
        minCgpa: { type: Type.NUMBER, description: 'Minimum CGPA required, omit if not specified.' },
        allowedBranches: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'List of allowed branch codes/names.',
        },
        maxActiveBacklogs: { type: Type.NUMBER, description: 'Maximum active backlogs allowed.' },
        graduationYear: { type: Type.NUMBER, description: 'Target graduation year if stated.' },
      },
      required: ['company'],
    },
  },
  {
    name: 'analyzeSkillGaps',
    description: 'Compare target company required skills and documents against the student profile and real practice scores.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        company: { type: Type.STRING, description: 'Company name to analyze gaps for.' },
        requiredSkills: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Skills listed in the job notice.' },
        requiredDocuments: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Required documents if listed.' },
      },
      required: ['company'],
    },
  },
  {
    name: 'getPracticeHistory',
    description: 'Fetch the student’s recorded MCQ quiz history, accuracy trends, and weak topics.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'generatePreparationPlan',
    description: 'Create a realistic multi-day preparation plan capped at the student’s available daily study hours, prioritizing weakest required topics.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        company: { type: Type.STRING },
        role: { type: Type.STRING },
        assessmentDate: { type: Type.STRING, description: 'ISO YYYY-MM-DD date if known.' },
        requiredSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['company'],
    },
  },
  {
    name: 'createDailyTasks',
    description: 'Create structured daily tasks from the active preparation plan linked to Nexora practice topics.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        company: { type: Type.STRING },
      },
      required: ['company'],
    },
  },
  {
    name: 'updatePreparationPlan',
    description: 'Replan the active preparation plan when a deadline or assessment date changes, preserving completed work and postponing low-priority tasks.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        company: { type: Type.STRING },
        newAssessmentDate: { type: Type.STRING, description: 'Updated assessment date in ISO YYYY-MM-DD.' },
        reason: { type: Type.STRING, description: 'Why the plan is being updated.' },
      },
      required: ['company', 'newAssessmentDate'],
    },
  },
  {
    name: 'scheduleCalendarEvent',
    description: 'Schedule a local/ICS assessment, interview, or preparation session reminder and detect date conflicts.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        company: { type: Type.STRING },
        title: { type: Type.STRING },
        eventType: { type: Type.STRING, description: 'deadline | assessment | interview | prep_session | reassessment' },
        startDate: { type: Type.STRING, description: 'ISO YYYY-MM-DD date.' },
        description: { type: Type.STRING },
      },
      required: ['company', 'title', 'startDate'],
    },
  },
  {
    name: 'updateCalendarEvent',
    description: 'Update an existing reminder/event date when a revised notice changes an assessment or interview date (prevents duplicates).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        company: { type: Type.STRING },
        newDate: { type: Type.STRING, description: 'Updated ISO YYYY-MM-DD date.' },
        reason: { type: Type.STRING },
      },
      required: ['company', 'newDate'],
    },
  },
  {
    name: 'createReminder',
    description: 'Create an internal placement reminder without duplicating an existing reminder for the same company and date.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        company: { type: Type.STRING },
        title: { type: Type.STRING },
        startDate: { type: Type.STRING, description: 'ISO YYYY-MM-DD date.' },
        description: { type: Type.STRING },
      },
      required: ['company', 'title', 'startDate'],
    },
  },
  {
    name: 'analyzeResume',
    description: 'Analyze resume text against a target role without fabricating skills or metrics. Requires explicit student consent before sending external resume content.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        company: { type: Type.STRING },
        resumeText: { type: Type.STRING },
      },
      required: ['company'],
    },
  },
  {
    name: 'analyzeRejection',
    description: 'Analyze rejection evidence separating confirmed feedback from possible explanations and generate a recovery plan.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        company: { type: Type.STRING },
        role: { type: Type.STRING },
        stage: { type: Type.STRING },
        interviewFeedback: { type: Type.STRING },
        personalObservations: { type: Type.STRING },
      },
      required: ['company', 'stage'],
    },
  },
  {
    name: 'findAlternativeOpportunities',
    description: 'Find currently tracked opportunities that the student is deterministically eligible or borderline for.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        excludeCompany: { type: Type.STRING },
      },
    },
  },
  {
    name: 'getApplicationStatus',
    description: 'Retrieve the student’s tracked application statuses across all companies.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        company: { type: Type.STRING, description: 'Optional company filter.' },
      },
    },
  },
  {
    name: 'saveAgentActivity',
    description: 'Log a structured milestone summary into the student’s transparent Agent Activity timeline.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        label: { type: Type.STRING },
        explanation: { type: Type.STRING },
      },
      required: ['label'],
    },
  },
];

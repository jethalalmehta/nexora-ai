import { z } from 'zod';

export const StudentProfileSchema = z.object({
  name: z.string().default('Student'),
  email: z.string().default(''),
  college: z.string().default(''),
  degree: z.string().default('B.Tech'),
  branch: z.string().default(''),
  graduationYear: z.number().int().min(2000).max(2100).default(2026),
  cgpa: z.number().min(0).max(10),
  activeBacklogs: z.number().int().min(0).default(0),
  skills: z.array(z.string()).default([]),
  resumeFileName: z.string().default(''),
  targetRole: z.string().optional(),
  dailyStudyHours: z.number().min(0.5).max(12).optional().default(3),
  availableDocuments: z.array(z.string()).optional().default([]),
});

export const ExtractedNoticeSchema = z.object({
  company: z.string().nullable().default(null),
  role: z.string().nullable().default(null),
  description: z.string().nullable().default(null),
  ctc: z.string().nullable().default(null),
  minCgpa: z.number().min(0).max(10).nullable().default(null),
  allowedBranches: z.array(z.string()).default([]),
  maxActiveBacklogs: z.number().int().min(0).nullable().default(null),
  graduationYear: z.number().int().min(2000).max(2100).nullable().default(null),
  requiredSkills: z.array(z.string()).default([]),
  rounds: z.array(z.string()).default([]),
  applicationDeadline: z.string().nullable().default(null),
  assessmentDate: z.string().nullable().default(null),
  interviewDate: z.string().nullable().default(null),
  location: z.string().nullable().default(null),
  applyUrl: z.string().nullable().default(null),
  requiredDocuments: z.array(z.string()).default([]),
  sourceExcerpts: z
    .object({
      cgpa: z.string().optional(),
      branches: z.string().optional(),
      backlogs: z.string().optional(),
      deadline: z.string().optional(),
      assessmentDate: z.string().optional(),
      interviewDate: z.string().optional(),
    })
    .default({}),
  uncertainFields: z.array(z.string()).default([]),
});

export const AgentAttachmentSchema = z.object({
  name: z.string().max(200),
  mimeType: z.string().max(100),
  base64Data: z.string().max(12_000_000), // ~9MB binary max
});

export const AgentRunRequestSchema = z.object({
  goal: z.string().min(1).max(15000),
  context: z.object({
    student: StudentProfileSchema,
    opportunities: z.array(z.any()).default([]),
    applications: z.array(z.any()).default([]),
    practiceHistory: z.array(z.any()).default([]),
    skillScores: z.record(z.string(), z.number()).default({}),
    activePlan: z.any().nullable().optional(),
    reminders: z.array(z.any()).default([]),
    rejections: z.array(z.any()).default([]),
    memory: z.array(z.any()).default([]),
  }),
  attachments: z.array(AgentAttachmentSchema).max(3).optional().default([]),
  consentForResumeAI: z.boolean().optional().default(false),
});

export const ResumeAnalyzeRequestSchema = z.object({
  resumeText: z.string().max(60000).default(''),
  resumeFileName: z.string().max(200).default('resume.pdf'),
  attachment: AgentAttachmentSchema.optional(),
  opportunity: z.any(),
  student: StudentProfileSchema,
  consentGranted: z.boolean(),
});

export const RejectionAnalyzeRequestSchema = z.object({
  company: z.string().min(1).max(200),
  role: z.string().max(200).default('Software Engineer'),
  stage: z.enum(['Aptitude / Online Test', 'Technical Round 1', 'Technical Round 2', 'HR Round']),
  assessmentScore: z.string().max(100).optional(),
  questionsAttempted: z.string().max(100).optional(),
  interviewFeedback: z.string().max(4000).optional(),
  difficultTopics: z.array(z.string()).max(20).optional().default([]),
  personalObservations: z.string().max(4000).optional(),
  rejectionEmail: z.string().max(8000).optional(),
  previousRejections: z.array(z.any()).optional().default([]),
  practiceHistory: z.array(z.any()).optional().default([]),
  opportunities: z.array(z.any()).optional().default([]),
});

/**
 * Wrap untrusted document/notice text in explicit delimiters to resist prompt injection.
 */
export function wrapUntrustedData(label: string, content: string): string {
  const sanitized = content.replace(/<<<\/?UNTRUSTED_DATA/gi, '[filtered]');
  return `<<<UNTRUSTED_DATA label="${label}">>>\n${sanitized}\n<<</UNTRUSTED_DATA>>>`;
}

export const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
]);

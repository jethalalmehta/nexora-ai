export type EligibilityStatus =
  | 'eligible'
  | 'borderline'
  | 'not_eligible'
  | 'needs_verification';

export type ApplicationStatus =
  | 'Saved'
  | 'Application Opened'
  | 'Awaiting Confirmation'
  | 'Applied'
  | 'Assessment Scheduled'
  | 'Interview'
  | 'Selected'
  | 'Rejected'
  | 'Withdrawn';

export interface ApplicationRecord {
  id: string;
  opportunityId?: string;
  company: string;
  role: string;
  ctc: string;
  location: string;
  appliedDate: string;
  openedAt?: string;
  confirmedAt?: string;
  status: ApplicationStatus;
  currentStage: string;
  applicationUrl?: string;
  nextStep?: string;
  interviewDate?: string;
  assessmentDate?: string;
  rejectionReason?: string;
  rejectionStage?: string;
  rejectionTakeaway?: string;
  verificationSource?: 'student_confirmed' | 'integration_verified' | 'manual';
  notes?: string;
}

export interface EligibilityDetail {
  status: EligibilityStatus;
  reasons: string[];
  metCriteria?: string[];
  missingFields?: string[];
  minCgpa: number | null;
  userCgpa: number | null;
  allowedBranches: string[];
  userBranch: string;
  backlogsAllowed: boolean | null;
  maxActiveBacklogs?: number | null;
  hasActiveBacklogs: boolean;
  graduationYear?: number | null;
  sourceExcerpts?: {
    cgpa?: string;
    branches?: string;
    backlogs?: string;
    deadline?: string;
    assessmentDate?: string;
  };
}

export interface OpportunityVersion {
  version: number;
  updatedAt: string;
  sourceType: string;
  summary: string;
  changedFields: {
    field: string;
    oldValue: string;
    newValue: string;
  }[];
  snapshot: {
    deadline: string;
    assessmentDate?: string;
    interviewDate?: string;
    minCgpa: number | null;
    allowedBranches: string[];
    maxActiveBacklogs: number | null;
    skills: string[];
  };
}

export interface Opportunity {
  id: string;
  company: string;
  role: string;
  type: 'Full-time' | 'Internship' | '6M Internship + PPO';
  ctc: string;
  location: string;
  deadline: string;
  deadlineDate?: string; // ISO date YYYY-MM-DD when known
  deadlineDays: number | null;
  assessmentDate?: string; // ISO date YYYY-MM-DD when known
  interviewDate?: string; // ISO date YYYY-MM-DD when known
  matchScore: number;
  eligibility: EligibilityDetail;
  skills: string[];
  rounds: string[];
  requiredDocuments?: string[];
  description: string;
  noticeRawText?: string;
  noticeHash?: string;
  applied?: boolean;
  applicationStatus?: ApplicationStatus;
  applicationDate?: string;
  applyUrl?: string;
  source: 'TPO Notice' | 'Campus Portal' | 'Parsed Circular' | 'Sample Demo Notice';
  isSample?: boolean;
  version?: number;
  versionHistory?: OpportunityVersion[];
  uncertainFields?: string[];
  sourceExcerpts?: {
    cgpa?: string;
    branches?: string;
    backlogs?: string;
    deadline?: string;
    assessmentDate?: string;
    interviewDate?: string;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface StudentProfile {
  name: string;
  email: string;
  college: string;
  degree: string;
  branch: string;
  graduationYear: number;
  cgpa: number;
  activeBacklogs: number;
  skills: string[];
  resumeFileName: string;
  targetRole?: string;
  dailyStudyHours?: number;
  availableDocuments?: string[];
}

export type PracticeTopic =
  | 'DSA'
  | 'DBMS'
  | 'Operating Systems'
  | 'Computer Networks'
  | 'OOP'
  | 'Aptitude'
  | 'SQL'
  | 'JavaScript'
  | 'Java'
  | 'Python'
  | 'System Design Basics'
  | 'Software Engineering'
  | 'Computer Architecture'
  | 'Logical Reasoning';

export type PracticeDifficulty = 'Easy' | 'Medium' | 'Hard';
export type PracticeQuestionType = 'Practice' | 'PYQ';

export interface PracticeMCQ {
  id: string;
  question: string;
  topic: PracticeTopic;
  difficulty: PracticeDifficulty;
  questionType: PracticeQuestionType;
  companyTag?: string;
  options: {
    key: 'A' | 'B' | 'C' | 'D';
    text: string;
  }[];
  correctAnswer: 'A' | 'B' | 'C' | 'D';
  explanation: string;
}

export interface PracticeHistoryEntry {
  id: string;
  date: string;
  topic: PracticeTopic | 'All';
  difficulty: PracticeDifficulty | 'All';
  score: number;
  total: number;
  correct: number;
  incorrect: number;
  attempted: number;
  accuracy: number;
  elapsedSeconds: number;
  weakTopics: { topic: string; mistakes: number }[];
  incorrectQuestionIds?: string[];
}

export interface SkillScores {
  [topic: string]: number; // 0-100
}

export interface DailyGoal {
  id: string;
  icon: string;
  title: string;
  subtitle: string;
  current: number;
  target: number;
  unit: string;
  completed: boolean;
  targetTab: 'opportunities' | 'practice' | 'companies' | 'prepare' | 'progress' | 'agent';
  targetSubTab?: string;
  practiceTopic?: PracticeTopic;
  difficulty?: PracticeDifficulty;
  estimatedMinutes?: number;
  priority?: 'Critical' | 'High' | 'Medium' | 'Low';
  deadline?: string;
  reason?: string;
  dayIndex?: number;
  status?: 'active' | 'postponed' | 'completed';
  linkedCompany?: string;
}

export interface PreparationPlanDay {
  day: number;
  date: string;
  focus: string;
  allocatedMinutes: number;
  tasks: DailyGoal[];
}

export interface PreparationPlan {
  id: string;
  opportunityId?: string;
  company: string;
  role: string;
  totalDays: number;
  assessmentDate?: string;
  dailyStudyMinutes: number;
  createdAt: string;
  updatedAt: string;
  reason: string;
  prioritizedTopics: { topic: PracticeTopic; currentScore: number; priority: 'Critical' | 'High' | 'Medium' | 'Low'; rationale: string }[];
  days: PreparationPlanDay[];
  postponedTasks?: DailyGoal[];
  replanDiff?: {
    previousDays: number;
    newDays: number;
    previousAssessmentDate?: string;
    newAssessmentDate?: string;
    preservedCompletedCount: number;
    postponedCount: number;
    explanation: string;
    changedAt: string;
  };
  generatedBy: 'gemini' | 'deterministic';
}

export interface ResumeGap {
  id: string;
  area: string;
  severity: 'high' | 'medium';
  description: string;
  recommendation: string;
}

export interface ResumeBulletSuggestion {
  id: string;
  original: string;
  suggested: string;
  rationale: string;
  approved?: boolean;
}

export interface ResumeAnalysisResult {
  id: string;
  analyzedAt: string;
  opportunityId?: string;
  company: string;
  role: string;
  resumeFileName: string;
  overallMatchScore: number;
  scoreDisclaimer: string;
  matchedSkills: string[];
  missingSkills: string[];
  keywordAnalysis: {
    present: string[];
    missing: string[];
  };
  relevantProjects: {
    title: string;
    relevance: 'High' | 'Medium' | 'Low';
    reason: string;
  }[];
  bulletSuggestions: ResumeBulletSuggestion[];
  formattingRecommendations: string[];
  roleSpecificSuggestions: string[];
  analyzedBy: 'gemini' | 'deterministic';
  consentGranted: boolean;
}

export interface InterviewQuestion {
  id: string;
  question: string;
  category: 'Technical' | 'DSA / System' | 'Behavioral' | 'Project Defense';
  whyAsked: string;
  keyPointsToCover: string[];
}

export interface InterviewMCQ {
  id: string;
  question: string;
  topic: string;
  category:
    | 'Technical'
    | 'DSA / System'
    | 'Project Defense'
    | 'Core CS'
    | 'Core Web'
    | 'Web Performance'
    | 'Analytics'
    | 'Data Architecture'
    | 'Infrastructure'
    | 'Operating Systems'
    | 'DevOps & Release'
    | 'Cloud Infrastructure';
  options: {
    key: 'A' | 'B' | 'C' | 'D';
    text: string;
  }[];
  correctAnswer: 'A' | 'B' | 'C' | 'D';
  explanation: string;
  whyRelevantToJob: string;
}

export interface CompanyListing {
  id: string;
  name: string;
  category: string;
  headquarters: string;
  tier: string;
  overview: string;
  roles: Opportunity[];
}

export interface RejectionRecord {
  id: string;
  company: string;
  role: string;
  stage: 'Aptitude / Online Test' | 'Technical Round 1' | 'Technical Round 2' | 'HR Round';
  date: string;
  assessmentScore?: string;
  questionsAttempted?: string;
  interviewFeedback?: string;
  difficultTopics?: string[];
  personalObservations?: string;
  rejectionEmail?: string;
  primaryCause: string;
  takeaway: string;
  confirmedFeedback?: string[];
  possibleExplanations?: string[];
  recoveryPlan?: {
    weakTopics: string[];
    actions: { title: string; topic?: PracticeTopic; estimatedMinutes: number; reason: string }[];
    reassessmentDate: string;
    recommendedOpportunityIds: string[];
  };
  analyzedBy?: 'gemini' | 'deterministic';
}

export interface ProgressSummary {
  applications: number;
  interviews: number;
  offers: number;
  rejections: number;
  biggestPattern: {
    headline: string;
    description: string;
    highlightCount: string;
  };
  nextFocus: {
    title: string;
    action: string;
    suggestedDrill: string;
  };
}

// ==========================================
// AI AGENT TYPES
// ==========================================

export type AgentStatus =
  | 'ready'
  | 'analyzing'
  | 'planning'
  | 'executing'
  | 'waiting_for_approval'
  | 'completed'
  | 'failed'
  | 'integration_disconnected';

export interface AgentActivityEvent {
  id: string;
  timestamp: string;
  toolName: string;
  label: string;
  status: 'pending' | 'running' | 'success' | 'error' | 'skipped';
  explanation?: string;
  result?: unknown;
  error?: string;
  durationMs?: number;
  source?: 'gemini' | 'deterministic';
  retryable?: boolean;
}

export interface PendingApproval {
  id: string;
  createdAt: string;
  actionType:
    | 'save_revised_opportunity'
    | 'confirm_uncertain_notice'
    | 'confirm_application_submitted'
    | 'export_resume_suggestions'
    | 'send_external_calendar'
    | 'send_resume_to_ai';
  title: string;
  description: string;
  payload: unknown;
  status: 'pending' | 'approved' | 'rejected';
}

export interface AgentMemoryItem {
  id: string;
  category: 'preference' | 'goal' | 'strength' | 'weakness' | 'plan_note';
  key: string;
  value: string;
  updatedAt: string;
}

export interface ScheduledReminder {
  id: string;
  opportunityId?: string;
  company: string;
  title: string;
  eventType: 'deadline' | 'assessment' | 'interview' | 'prep_session' | 'reassessment';
  startDate: string; // ISO string or YYYY-MM-DD
  endDate?: string;
  description: string;
  externalEventId?: string;
  provider: 'local' | 'ics' | 'google_calendar';
  updatedAt: string;
  revisionCount: number;
}

export interface ParsedNoticeDraft {
  company: string | null;
  role: string | null;
  description: string | null;
  ctc: string | null;
  minCgpa: number | null;
  allowedBranches: string[];
  maxActiveBacklogs: number | null;
  graduationYear: number | null;
  requiredSkills: string[];
  rounds: string[];
  applicationDeadline: string | null; // ISO YYYY-MM-DD or raw text
  assessmentDate: string | null; // ISO YYYY-MM-DD
  interviewDate: string | null; // ISO YYYY-MM-DD
  location: string | null;
  applyUrl: string | null;
  requiredDocuments: string[];
  sourceExcerpts: {
    cgpa?: string;
    branches?: string;
    backlogs?: string;
    deadline?: string;
    assessmentDate?: string;
    interviewDate?: string;
  };
  uncertainFields: string[];
  extractionMode: 'gemini' | 'deterministic';
  noticeHash: string;
  rawText: string;
}

export interface AgentHealthStatus {
  backendReachable: boolean;
  geminiConfigured: boolean;
  geminiModel: string;
  googleCalendarConfigured: boolean;
  supabaseConfigured: boolean;
  telegramConfigured: boolean;
}

export type IntelligenceMode =
  | 'local_ai_ready'
  | 'downloading_model'
  | 'local_ai_processing'
  | 'rule_based'
  | 'offline';

export interface LocalAiStatus {
  mode: IntelligenceMode;
  modelId: string;
  device: 'webgpu' | 'wasm' | 'none';
  progress: number; // 0-100
  statusText: string;
  isLoaded: boolean;
  isBusy: boolean;
  webGpuSupported: boolean;
  isMobileDevice: boolean;
  error?: string;
}

export interface OverdueAlert {
  id: string;
  kind: 'task' | 'deadline' | 'assessment';
  title: string;
  date: string;
  daysOverdue: number;
}

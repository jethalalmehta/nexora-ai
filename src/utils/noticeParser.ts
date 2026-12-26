import { Opportunity, OpportunityVersion, ParsedNoticeDraft } from '../types';

/**
 * Simple deterministic string hash for duplicate notice detection (browser & Node safe).
 */
export function computeNoticeHash(text: string): string {
  const normalized = text
    .toLowerCase()
    .replace(/\r\n/g, '\n')
    .replace(/\s+/g, ' ')
    .trim();
  let h1 = 0xdeadbeef ^ normalized.length;
  let h2 = 0x41c6ce57 ^ normalized.length;
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `nh_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export function formatLocalISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysISO(days: number, from: Date = new Date()): string {
  const d = new Date(from);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return formatLocalISO(d);
}

export function parseISOLocal(dateStr: string): Date | null {
  const isoMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function daysUntilISO(dateStr: string | undefined | null, from: Date = new Date()): number | null {
  if (!dateStr) return null;
  const parsed = parseISOLocal(dateStr);
  if (!parsed) return null;
  const start = new Date(from);
  start.setHours(0, 0, 0, 0);
  parsed.setHours(0, 0, 0, 0);
  return Math.round((parsed.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
}

export function formatReadableDate(iso: string | undefined | null): string {
  if (!iso) return 'Not specified';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Deterministic fallback notice parser (clearly labeled extractionMode: 'deterministic').
 * Extracts ONLY explicitly present fields — never invents missing values.
 */
export function parseNoticeDeterministic(rawText: string): ParsedNoticeDraft {
  const text = rawText.replace(/\r\n/g, '\n').trim();
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const sourceExcerpts: ParsedNoticeDraft['sourceExcerpts'] = {};
  const uncertainFields: string[] = [];

  // Helper to find line matching pattern
  const findLine = (regex: RegExp): string | undefined => lines.find((l) => regex.test(l));

  // Company name
  let company: string | null = null;
  const compMatch = text.match(/(?:company|organization|employer)\s*[:\-]\s*([^\n,;]+)/i);
  if (compMatch) {
    company = compMatch[1].trim();
  } else {
    const revisedMatch = text.match(/(?:revised|updated)\s+([A-Z][A-Za-z0-9&.\s]+?)\s+(?:announcement|notice|circular|drive)/i);
    if (revisedMatch) company = revisedMatch[1].trim();
  }
  if (!company) uncertainFields.push('company');

  // Role
  let role: string | null = null;
  const roleMatch = text.match(/(?:role|position|job title|profile|designation)\s*[:\-]\s*([^\n]+)/i);
  if (roleMatch) role = roleMatch[1].trim();
  if (!role) uncertainFields.push('role');

  // CTC / Salary
  const cleanNullable = (v: string | null): string | null => {
    if (!v) return null;
    const t = v.trim();
    if (!t || /^(not\s+specified|n\/a|none|tbd|unknown|-+)$/i.test(t)) return null;
    return t;
  };

  let ctc: string | null = null;
  const ctcMatch = text.match(/(?:ctc|salary|package|stipend|compensation)\s*[:\-]\s*([^\n]+)/i);
  if (ctcMatch) ctc = cleanNullable(ctcMatch[1]);

  // Minimum CGPA
  let minCgpa: number | null = null;
  const cgpaLine = findLine(/(?:min(?:imum)?\s*cgpa|cgpa\s*(?:cutoff|required|criteria|:|>=|≥))/i);
  const cgpaMatch = text.match(/(?:min(?:imum)?\s*cgpa|cgpa(?:\s*cutoff|\s*required|\s*criteria)?)\s*[:\-–>=≥]*\s*(\d+(?:\.\d{1,2})?)/i);
  if (cgpaMatch) {
    const val = parseFloat(cgpaMatch[1]);
    if (Number.isFinite(val) && val >= 0 && val <= 10) {
      minCgpa = val;
      sourceExcerpts.cgpa = cgpaLine || cgpaMatch[0];
    }
  } else {
    uncertainFields.push('minCgpa');
  }

  // Eligible branches
  let allowedBranches: string[] = [];
  const branchLine = findLine(/(?:eligible\s*branches|branches\s*allowed|branches|disciplines|departments)\s*[:\-]/i);
  if (branchLine) {
    const rawList = branchLine.replace(/^[^:\-]+[:\-]\s*/i, '').trim();
    if (/^all(?:\s+branches|\s+engineering)?$/i.test(rawList)) {
      allowedBranches = ['All Branches'];
    } else {
      allowedBranches = rawList
        .split(/[,/|;&]+|\band\b/i)
        .map((s) => s.replace(/\.$/, '').trim())
        .filter((s) => s.length > 0 && s.length <= 45);
    }
    if (allowedBranches.length > 0) sourceExcerpts.branches = branchLine;
  } else if (/all\s+branches\s+(?:are\s+)?eligible/i.test(text)) {
    allowedBranches = ['All Branches'];
    sourceExcerpts.branches = findLine(/all\s+branches/i);
  }
  if (allowedBranches.length === 0) uncertainFields.push('allowedBranches');

  // Active Backlogs
  let maxActiveBacklogs: number | null = null;
  const backlogLine = findLine(/backlog/i);
  if (backlogLine) {
    if (/no\s+(?:active\s+)?backlogs?|0\s+(?:active\s+)?backlogs?|zero\s+(?:active\s+)?backlogs?|backlogs?\s+allowed\s*[:\-]?\s*0\b/i.test(backlogLine)) {
      maxActiveBacklogs = 0;
      sourceExcerpts.backlogs = backlogLine;
    } else {
      const numMatch = backlogLine.match(/(?:max(?:imum)?|up\s*to|allowed\s*[:\-]?)\s*(\d+)/i) || backlogLine.match(/(\d+)\s*(?:active\s+)?backlog/i);
      if (numMatch) {
        maxActiveBacklogs = parseInt(numMatch[1], 10);
        sourceExcerpts.backlogs = backlogLine;
      }
    }
  }
  if (maxActiveBacklogs === null) uncertainFields.push('maxActiveBacklogs');

  // Graduation year
  let graduationYear: number | null = null;
  const gradMatch = text.match(/(?:graduation\s*year|batch|pass(?:ing)?\s*out(?:\s*year)?)\s*[:\-]\s*(20\d{2})/i);
  if (gradMatch) graduationYear = parseInt(gradMatch[1], 10);

  // Required skills
  let requiredSkills: string[] = [];
  const skillsLine = findLine(/(?:required\s*skills|skills\s*required|tech\s*stack|skills)\s*[:\-]/i);
  if (skillsLine) {
    const rawSkills = skillsLine.replace(/^[^:\-]+[:\-]\s*/i, '').trim();
    requiredSkills = rawSkills
      .split(/[,;|]+|\band\b/i)
      .map((s) => s.replace(/\.$/, '').trim())
      .filter((s) => s.length > 0 && s.length <= 40);
  }

  // Hiring rounds
  let rounds: string[] = [];
  const roundsLine = findLine(/(?:hiring\s*rounds|selection\s*rounds|selection\s*process|rounds)\s*[:\-]/i);
  if (roundsLine) {
    const rawRounds = roundsLine.replace(/^[^:\-]+[:\-]\s*/i, '').trim();
    rounds = rawRounds
      .split(/[>|,→]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  // Required documents
  let requiredDocuments: string[] = [];
  const docsLine = findLine(/(?:required\s*documents|documents\s*required|documents)\s*[:\-]/i);
  if (docsLine) {
    const rawDocs = docsLine.replace(/^[^:\-]+[:\-]\s*/i, '').trim();
    requiredDocuments = rawDocs
      .split(/[,;|]+|\band\b/i)
      .map((s) => s.replace(/\.$/, '').trim())
      .filter(Boolean);
  }

  // Dates parser helper
  const extractDateValue = (line: string | undefined): string | null => {
    if (!line) return null;
    // ISO date YYYY-MM-DD
    const iso = line.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
    if (iso) return iso[1];
    // Relative phrases
    if (/\btomorrow\b/i.test(line)) return addDaysISO(1);
    if (/\btoday\b/i.test(line)) return addDaysISO(0);
    const inDays = line.match(/\b(?:in\s+)?(\d+)\s+days?\b/i);
    if (inDays) return addDaysISO(parseInt(inDays[1], 10));
    // Natural date e.g. Dec 31, 2026 or 31 Dec 2026
    const afterColon = line.replace(/^[^:\-]+[:\-]\s*/i, '').trim();
    const parsed = new Date(afterColon);
    if (!Number.isNaN(parsed.getTime()) && afterColon.length >= 6 && /\d/.test(afterColon)) {
      return parsed.toISOString().slice(0, 10);
    }
    return null;
  };

  const deadlineLine = findLine(/(?:application\s*deadline|registration\s*deadline|last\s*date|deadline|apply\s*by)\s*[:\-]/i);
  const applicationDeadline = extractDateValue(deadlineLine);
  if (deadlineLine) sourceExcerpts.deadline = deadlineLine;

  const assessmentLine =
    findLine(/^(?:revised\s+)?(?:assessment|online\s*(?:test|assessment)|test)\s*date\s*[:\-]/i) ||
    findLine(/(?:assessment|online\s*(?:test|assessment))\s*(?:has\s+been\s+)?rescheduled\s+to/i) ||
    findLine(/(?:assessment|online\s*test)\s*date\s*[:\-]/i);
  const assessmentDate = extractDateValue(assessmentLine);
  if (assessmentLine) sourceExcerpts.assessmentDate = assessmentLine;

  const interviewLine =
    findLine(/^interview\s*date\s*[:\-]/i) ||
    findLine(/interviews?\s*(?:scheduled|rescheduled)\s*(?:for|on|to)/i);
  const interviewDate = extractDateValue(interviewLine);
  if (interviewLine) sourceExcerpts.interviewDate = interviewLine;

  // Location
  let location: string | null = null;
  const locMatch = text.match(/(?:location|job\s*location|work\s*location)\s*[:\-]\s*([^\n]+)/i);
  if (locMatch) location = cleanNullable(locMatch[1]);

  // Application URL
  let applyUrl: string | null = null;
  const urlMatch = text.match(/https?:\/\/[^\s)>,]+/i);
  if (urlMatch) applyUrl = cleanNullable(urlMatch[0]);

  return {
    company,
    role,
    description: lines.length > 0 ? text.slice(0, 600) : null,
    ctc,
    minCgpa,
    allowedBranches,
    maxActiveBacklogs,
    graduationYear,
    requiredSkills,
    rounds,
    applicationDeadline,
    assessmentDate,
    interviewDate,
    location,
    applyUrl,
    requiredDocuments,
    sourceExcerpts,
    uncertainFields,
    extractionMode: 'deterministic',
    noticeHash: computeNoticeHash(text),
    rawText: text,
  };
}

export interface DuplicateCheckResult {
  kind: 'exact_duplicate' | 'revised_notice' | 'new';
  existingOpportunity?: Opportunity;
  changedFields: { field: string; oldValue: string; newValue: string }[];
}

/**
 * Detect exact duplicate notices vs revised announcements for an existing opportunity.
 */
export function detectDuplicateOrRevision(
  draft: ParsedNoticeDraft,
  existingOpportunities: Opportunity[]
): DuplicateCheckResult {
  // 1. Exact hash match
  const exactHashMatch = existingOpportunities.find(
    (o) => o.noticeHash && o.noticeHash === draft.noticeHash
  );
  if (exactHashMatch) {
    return { kind: 'exact_duplicate', existingOpportunity: exactHashMatch, changedFields: [] };
  }

  // 2. Match by company (+ role when both present)
  const draftComp = (draft.company || '').trim().toLowerCase();
  const draftRole = (draft.role || '').trim().toLowerCase();

  if (!draftComp) {
    return { kind: 'new', changedFields: [] };
  }

  const matched = existingOpportunities.find((o) => {
    const oComp = o.company.trim().toLowerCase();
    const oRole = o.role.trim().toLowerCase();
    if (oComp !== draftComp) return false;
    if (!draftRole) return true;
    return oRole === draftRole || oRole.includes(draftRole) || draftRole.includes(oRole);
  });

  if (!matched) {
    return { kind: 'new', changedFields: [] };
  }

  const changedFields: { field: string; oldValue: string; newValue: string }[] = [];

  if (draft.assessmentDate && draft.assessmentDate !== matched.assessmentDate) {
    changedFields.push({
      field: 'Assessment Date',
      oldValue: matched.assessmentDate || 'Not specified',
      newValue: draft.assessmentDate,
    });
  }
  if (draft.applicationDeadline && draft.applicationDeadline !== matched.deadlineDate) {
    changedFields.push({
      field: 'Application Deadline',
      oldValue: matched.deadlineDate || matched.deadline || 'Not specified',
      newValue: draft.applicationDeadline,
    });
  }
  if (draft.interviewDate && draft.interviewDate !== matched.interviewDate) {
    changedFields.push({
      field: 'Interview Date',
      oldValue: matched.interviewDate || 'Not specified',
      newValue: draft.interviewDate,
    });
  }
  if (draft.minCgpa !== null && draft.minCgpa !== matched.eligibility.minCgpa) {
    changedFields.push({
      field: 'Minimum CGPA',
      oldValue: matched.eligibility.minCgpa !== null ? String(matched.eligibility.minCgpa) : 'Not specified',
      newValue: String(draft.minCgpa),
    });
  }
  if (
    draft.allowedBranches.length > 0 &&
    draft.allowedBranches.join(', ').toLowerCase() !==
      matched.eligibility.allowedBranches.join(', ').toLowerCase()
  ) {
    changedFields.push({
      field: 'Eligible Branches',
      oldValue: matched.eligibility.allowedBranches.join(', ') || 'Not specified',
      newValue: draft.allowedBranches.join(', '),
    });
  }
  if (
    draft.maxActiveBacklogs !== null &&
    draft.maxActiveBacklogs !== (matched.eligibility.maxActiveBacklogs ?? (matched.eligibility.backlogsAllowed === false ? 0 : null))
  ) {
    changedFields.push({
      field: 'Max Active Backlogs',
      oldValue: String(
        matched.eligibility.maxActiveBacklogs ?? (matched.eligibility.backlogsAllowed === false ? 0 : 'Not specified')
      ),
      newValue: String(draft.maxActiveBacklogs),
    });
  }
  if (draft.ctc && draft.ctc !== matched.ctc && draft.ctc !== 'Not specified') {
    changedFields.push({
      field: 'CTC / Salary',
      oldValue: matched.ctc,
      newValue: draft.ctc,
    });
  }

  // If matched opportunity exists and zero fields changed, treat as exact duplicate!
  if (changedFields.length === 0) {
    return { kind: 'exact_duplicate', existingOpportunity: matched, changedFields: [] };
  }

  return {
    kind: 'revised_notice',
    existingOpportunity: matched,
    changedFields,
  };
}

export function buildOpportunityVersionSnapshot(opp: Opportunity, changedFields: { field: string; oldValue: string; newValue: string }[], summary: string): OpportunityVersion {
  return {
    version: opp.version || 1,
    updatedAt: new Date().toISOString(),
    sourceType: opp.source,
    summary,
    changedFields,
    snapshot: {
      deadline: opp.deadline,
      assessmentDate: opp.assessmentDate,
      interviewDate: opp.interviewDate,
      minCgpa: opp.eligibility.minCgpa,
      allowedBranches: opp.eligibility.allowedBranches,
      maxActiveBacklogs:
        opp.eligibility.maxActiveBacklogs ?? (opp.eligibility.backlogsAllowed === false ? 0 : null),
      skills: opp.skills,
    },
  };
}

/**
 * Sample demo notices for NovaTech (fictional company for Cosmicraft Labs hackathon demo).
 * Dates are dynamically computed relative to today: Circular 1 = +5 days, Circular 2 = tomorrow (+1 day).
 */
export function getNovaTechSampleCirculars() {
  const fiveDaysDate = addDaysISO(5);
  const tomorrowDate = addDaysISO(1);
  const deadlineDate = addDaysISO(4);

  const circular1 = `[SAMPLE DEMO NOTICE — FICTIONAL COMPANY]
Training & Placement Office Circular

Company: NovaTech
Role: Software Engineer
CTC: Not specified
Location: Not specified
Minimum CGPA: 7.5
Eligible Branches: CSE, IT, ECE
Active Backlogs Allowed: 0
Graduation Year: 2026
Required Skills: DSA, SQL, OOP
Hiring Rounds: Online Assessment > Technical Interview 1 > Technical Interview 2 > HR Round
Required Documents: Updated Resume, College ID Card, Academic Transcript
Application Deadline: ${deadlineDate}
Assessment Date: ${fiveDaysDate}
Application URL: Not specified

Note: Students must carry their College ID card for the online assessment. All shortlisted candidates will receive further instructions via TPO email.`;

  const circular2 = `[SAMPLE DEMO NOTICE — REVISED ANNOUNCEMENT]
URGENT UPDATE — Revised NovaTech Announcement

Company: NovaTech
Role: Software Engineer
Minimum CGPA: 7.5
Eligible Branches: CSE, IT, ECE
Active Backlogs Allowed: 0
Required Skills: DSA, SQL, OOP
Assessment Date: ${tomorrowDate}

Notice: Due to scheduling constraints, the NovaTech Software Engineer Online Assessment has been rescheduled to tomorrow (${tomorrowDate}). All other eligibility criteria remain unchanged. Please revise high-priority topics immediately.`;

  return {
    circular1,
    circular2,
    fiveDaysDate,
    tomorrowDate,
    deadlineDate,
  };
}

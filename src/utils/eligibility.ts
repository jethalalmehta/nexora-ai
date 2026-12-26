import { EligibilityDetail, EligibilityStatus, StudentProfile } from '../types';

export interface EligibilityEvaluationResult {
  status: EligibilityStatus;
  reasons: string[];
  metCriteria: string[];
  missingFields: string[];
  cgpaPassed: boolean | null;
  backlogsPassed: boolean | null;
  branchPassed: boolean | null;
  graduationYearPassed: boolean | null;
  matchScore: number;
}

/**
 * Explicitly defined branch aliases mapped to canonical short codes.
 * Strict exact matching ONLY — never substring matching and never `b === 'CSE'`.
 */
const BRANCH_ALIAS_MAP: Record<string, string> = {
  // CSE
  cse: 'CSE',
  cs: 'CSE',
  'computer science': 'CSE',
  'computer science & engineering': 'CSE',
  'computer science and engineering': 'CSE',
  'computer science engineering': 'CSE',
  'computer engineering': 'CSE',
  'b.tech cse': 'CSE',
  'btech cse': 'CSE',
  // IT
  it: 'IT',
  'information technology': 'IT',
  'info tech': 'IT',
  // ECE
  ece: 'ECE',
  'electronics & communication': 'ECE',
  'electronics and communication': 'ECE',
  'electronics & communication engineering': 'ECE',
  'electronics and communication engineering': 'ECE',
  'electronics & communication (ece)': 'ECE',
  // EE / EEE
  ee: 'EE',
  'electrical engineering': 'EE',
  'electrical engineering (ee)': 'EE',
  eee: 'EEE',
  'electrical & electronics': 'EEE',
  'electrical and electronics': 'EEE',
  'electrical & electronics engineering': 'EEE',
  'electrical and electronics engineering': 'EEE',
  // ME
  me: 'ME',
  mech: 'ME',
  'mechanical engineering': 'ME',
  // CE
  ce: 'CE',
  civil: 'CE',
  'civil engineering': 'CE',
  // AI / DS / ML
  ai: 'AI',
  aiml: 'AIML',
  'ai/ml': 'AIML',
  'ai & ml': 'AIML',
  'artificial intelligence': 'AIML',
  'artificial intelligence and machine learning': 'AIML',
  'artificial intelligence & machine learning': 'AIML',
  ds: 'DS',
  'data science': 'DS',
  aids: 'AIDS',
  'ai & ds': 'AIDS',
  'artificial intelligence and data science': 'AIDS',
  // Chemical / Bio / Metallurgy / Instrumentation / Production / Aerospace
  che: 'CHE',
  chemical: 'CHE',
  'chemical engineering': 'CHE',
  ice: 'ICE',
  instrumentation: 'ICE',
  ipe: 'IPE',
  production: 'IPE',
  // MCA / MTech / MBA
  mca: 'MCA',
  // All branches tokens
  all: 'ALL',
  'all branches': 'ALL',
  'any branch': 'ALL',
  'all engineering branches': 'ALL',
  any: 'ALL',
};

/**
 * Normalize a branch string into its canonical branch code using exact alias lookup.
 * Returns empty string if input is empty/whitespace.
 */
export function normalizeBranch(raw: string | undefined | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\s*\([a-z&/\s]+\)\s*$/i, (match) => {
      // Check if parenthetical code itself is a known alias like "(ECE)"
      const inner = match.replace(/[()]/g, '').trim().toLowerCase();
      return BRANCH_ALIAS_MAP[inner] ? ` ${inner}` : '';
    })
    .replace(/\.$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  // Exact full-string match first
  if (BRANCH_ALIAS_MAP[cleaned]) return BRANCH_ALIAS_MAP[cleaned];

  // Try without trailing parenthetical code if present
  const stripped = raw
    .trim()
    .toLowerCase()
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (BRANCH_ALIAS_MAP[stripped]) return BRANCH_ALIAS_MAP[stripped];

  // Try matching just the code inside parentheses if it's a known alias
  const parenMatch = raw.match(/\(([^)]+)\)/);
  if (parenMatch) {
    const inner = parenMatch[1].trim().toLowerCase();
    if (BRANCH_ALIAS_MAP[inner]) return BRANCH_ALIAS_MAP[inner];
  }

  // Otherwise return uppercased normalized literal for exact comparison
  return stripped.toUpperCase();
}

/**
 * Check if a student's branch strictly matches the allowed branches list.
 * Supports explicit "All" / "All Branches" only when genuinely present.
 * Never matches empty branches automatically.
 */
export function isBranchEligible(
  studentBranch: string | undefined | null,
  allowedBranches: string[] | undefined | null
): { passed: boolean | null; studentCanonical: string; allowedCanonical: string[] } {
  const cleanedAllowed = (allowedBranches || [])
    .map((b) => (typeof b === 'string' ? b.trim() : ''))
    .filter((b) => b.length > 0 && b.toLowerCase() !== 'not specified' && b.toLowerCase() !== 'unknown');

  if (cleanedAllowed.length === 0) {
    return {
      passed: null,
      studentCanonical: normalizeBranch(studentBranch),
      allowedCanonical: [],
    };
  }

  const allowedCanonical = cleanedAllowed.map((b) => normalizeBranch(b)).filter(Boolean);
  const studentCanonical = normalizeBranch(studentBranch);

  // If "ALL" is explicitly listed as an allowed branch AND student provided a valid branch
  if (!studentCanonical) {
    return { passed: null, studentCanonical: '', allowedCanonical };
  }

  if (allowedCanonical.includes('ALL')) {
    return { passed: true, studentCanonical, allowedCanonical };
  }

  // Exact canonical match only
  return {
    passed: allowedCanonical.includes(studentCanonical),
    studentCanonical,
    allowedCanonical,
  };
}

/**
 * Single source of truth for deterministic eligibility calculation across Nexora.
 */
export function evaluateEligibility(
  opportunityEligibility: Partial<EligibilityDetail>,
  student: Partial<StudentProfile>
): EligibilityEvaluationResult {
  const reasons: string[] = [];
  const metCriteria: string[] = [];
  const missingFields: string[] = [];

  // 1. CGPA evaluation
  const minCgpa =
    typeof opportunityEligibility.minCgpa === 'number' && Number.isFinite(opportunityEligibility.minCgpa)
      ? opportunityEligibility.minCgpa
      : null;
  const userCgpa =
    typeof student.cgpa === 'number' && Number.isFinite(student.cgpa)
      ? student.cgpa
      : null;

  let cgpaPassed: boolean | null = null;
  if (minCgpa === null) {
    missingFields.push('Minimum CGPA requirement');
    reasons.push('? CGPA: Minimum CGPA requirement not specified in notice');
  } else if (userCgpa === null || userCgpa < 0 || userCgpa > 10) {
    missingFields.push('Student CGPA');
    reasons.push('? CGPA: Student CGPA is missing or invalid');
  } else if (userCgpa >= minCgpa) {
    cgpaPassed = true;
    metCriteria.push(`✓ CGPA: ${userCgpa} ≥ ${minCgpa} required`);
  } else {
    cgpaPassed = false;
    reasons.push(`✕ CGPA: ${userCgpa} < ${minCgpa} (Minimum ${minCgpa} required)`);
  }

  // 2. Active backlogs evaluation
  const maxAllowedBacklogs =
    typeof opportunityEligibility.maxActiveBacklogs === 'number' &&
    Number.isFinite(opportunityEligibility.maxActiveBacklogs)
      ? opportunityEligibility.maxActiveBacklogs
      : opportunityEligibility.backlogsAllowed === false
      ? 0
      : opportunityEligibility.backlogsAllowed === true
      ? Number.POSITIVE_INFINITY
      : null;

  const studentBacklogs =
    typeof student.activeBacklogs === 'number' && Number.isFinite(student.activeBacklogs)
      ? student.activeBacklogs
      : null;

  let backlogsPassed: boolean | null = null;
  if (maxAllowedBacklogs === null) {
    missingFields.push('Active backlog policy');
    reasons.push('? Backlogs: Maximum allowed active backlogs not specified in notice');
  } else if (studentBacklogs === null || studentBacklogs < 0) {
    missingFields.push('Student active backlogs');
    reasons.push('? Backlogs: Student active backlogs count is missing');
  } else if (studentBacklogs <= maxAllowedBacklogs) {
    backlogsPassed = true;
    const allowedText =
      maxAllowedBacklogs === Number.POSITIVE_INFINITY
        ? 'backlogs allowed'
        : `max ${maxAllowedBacklogs} allowed`;
    metCriteria.push(`✓ Backlogs: ${studentBacklogs} active (${allowedText})`);
  } else {
    backlogsPassed = false;
    reasons.push(
      `✕ Backlogs: ${studentBacklogs} active backlog${studentBacklogs === 1 ? '' : 's'} (max ${maxAllowedBacklogs} allowed)`
    );
  }

  // 3. Branch evaluation (strict exact canonical match)
  const branchResult = isBranchEligible(student.branch, opportunityEligibility.allowedBranches);
  const branchPassed = branchResult.passed;

  if (branchPassed === null) {
    if (branchResult.allowedCanonical.length === 0) {
      missingFields.push('Eligible branches');
      reasons.push('? Branch: Eligible branches not specified in notice');
    } else {
      missingFields.push('Student branch');
      reasons.push('? Branch: Student branch is missing — cannot verify eligibility');
    }
  } else if (branchPassed) {
    const allowedLabel = branchResult.allowedCanonical.includes('ALL')
      ? 'All Branches'
      : opportunityEligibility.allowedBranches!.join(', ');
    metCriteria.push(`✓ Branch: ${branchResult.studentCanonical} matches (${allowedLabel})`);
  } else {
    reasons.push(
      `✕ Branch: ${student.branch || 'Unspecified'} (${branchResult.studentCanonical}) is not in allowed branches (${opportunityEligibility.allowedBranches!.join(', ')})`
    );
  }

  // 4. Graduation year evaluation (only enforced when notice explicitly specifies it)
  let graduationYearPassed: boolean | null = true;
  if (
    typeof opportunityEligibility.graduationYear === 'number' &&
    Number.isFinite(opportunityEligibility.graduationYear)
  ) {
    if (typeof student.graduationYear !== 'number' || !Number.isFinite(student.graduationYear)) {
      graduationYearPassed = null;
      missingFields.push('Student graduation year');
      reasons.push(`? Batch: Notice targets ${opportunityEligibility.graduationYear}; your graduation year is missing`);
    } else if (student.graduationYear === opportunityEligibility.graduationYear) {
      graduationYearPassed = true;
      metCriteria.push(`✓ Graduation Year: ${student.graduationYear}`);
    } else {
      graduationYearPassed = false;
      reasons.push(
        `✕ Graduation Year: ${student.graduationYear} does not match target batch ${opportunityEligibility.graduationYear}`
      );
    }
  }

  // 5. Determine overall status
  let status: EligibilityStatus;
  if (
    cgpaPassed === false ||
    backlogsPassed === false ||
    branchPassed === false ||
    graduationYearPassed === false
  ) {
    status = 'not_eligible';
  } else if (
    cgpaPassed === null ||
    backlogsPassed === null ||
    branchPassed === null ||
    graduationYearPassed === null
  ) {
    status = 'needs_verification';
  } else if (minCgpa !== null && userCgpa !== null && userCgpa - minCgpa < 0.25) {
    status = 'borderline';
  } else {
    status = 'eligible';
  }

  // 6. Deterministic match score
  let matchScore = 70;
  if (status === 'eligible' && minCgpa !== null && userCgpa !== null) {
    matchScore = Math.min(97, Math.max(80, 84 + Math.round((userCgpa - minCgpa) * 8)));
  } else if (status === 'borderline') {
    matchScore = 76;
  } else if (status === 'needs_verification') {
    matchScore = 65;
  } else {
    const cgpaGap = minCgpa !== null && userCgpa !== null ? Math.max(0, minCgpa - userCgpa) : 0.5;
    matchScore = Math.max(25, Math.round(60 - cgpaGap * 18 - (branchPassed === false ? 20 : 0) - (backlogsPassed === false ? 15 : 0)));
  }

  return {
    status,
    reasons,
    metCriteria,
    missingFields,
    cgpaPassed,
    backlogsPassed,
    branchPassed,
    graduationYearPassed,
    matchScore,
  };
}

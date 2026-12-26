import { Opportunity, ResumeAnalysisResult, StudentProfile } from '../types';

const KNOWN_SKILLS = [
  'JavaScript', 'TypeScript', 'React', 'Next.js', 'Node.js', 'Express',
  'Python', 'FastAPI', 'Django', 'Flask', 'Java', 'Spring Boot', 'C++', 'C',
  'Go', 'Rust', 'SQL', 'PostgreSQL', 'MySQL', 'MongoDB', 'Redis',
  'DSA', 'Data Structures', 'Algorithms', 'OOP', 'DBMS', 'Operating Systems',
  'Computer Networks', 'System Design', 'REST API', 'GraphQL', 'Docker',
  'Kubernetes', 'AWS', 'GCP', 'Azure', 'Git', 'CI/CD', 'Linux',
  'HTML', 'CSS', 'Tailwind', 'Machine Learning', 'Pandas', 'NumPy',
];

function extractSkillsFromText(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const skill of KNOWN_SKILLS) {
    const escaped = skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
    if (regex.test(lower)) {
      found.push(skill);
    }
  }
  return Array.from(new Set(found));
}

function extractBulletLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^[•\-*▪]\s+/.test(l) || (/^(built|developed|implemented|designed|created|worked|made|led|optimized|deployed|integrated)\b/i.test(l) && l.length > 20))
    .map((l) => l.replace(/^[•\-*▪]\s+/, '').trim())
    .slice(0, 6);
}

/**
 * Deterministic resume analyzer (internal estimate — never fabricates metrics or skills).
 */
export function analyzeResumeDeterministic(params: {
  resumeText: string;
  resumeFileName: string;
  opportunity: Opportunity;
  student: StudentProfile;
  consentGranted?: boolean;
}): ResumeAnalysisResult {
  const { resumeText, resumeFileName, opportunity, student } = params;
  const raw = resumeText.trim();
  const lower = raw.toLowerCase();

  // Extract only skills explicitly present in the provided resume text (or student profile if empty)
  const resumeSkills = raw.length > 0 ? extractSkillsFromText(raw) : [...student.skills];
  const resumeSkillsLower = resumeSkills.map((s) => s.toLowerCase());

  const requiredSkills = opportunity.skills || [];
  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];

  for (const req of requiredSkills) {
    const reqLower = req.toLowerCase();
    const matched =
      resumeSkillsLower.some((rs) => rs === reqLower || rs.includes(reqLower) || reqLower.includes(rs)) ||
      (raw.length > 0 && lower.includes(reqLower));
    if (matched) matchedSkills.push(req);
    else missingSkills.push(req);
  }

  // Keyword coverage from job description
  const jdKeywords = extractSkillsFromText(`${opportunity.role} ${opportunity.description} ${requiredSkills.join(' ')}`);
  const presentKeywords = jdKeywords.filter((k) => lower.includes(k.toLowerCase()) || resumeSkillsLower.includes(k.toLowerCase()));
  const missingKeywords = jdKeywords.filter((k) => !presentKeywords.includes(k));

  // Internal transparent match score
  const reqRatio = requiredSkills.length > 0 ? matchedSkills.length / requiredSkills.length : 0.6;
  const kwRatio = jdKeywords.length > 0 ? presentKeywords.length / jdKeywords.length : 0.6;
  const hasActionVerbs = /\b(built|designed|implemented|optimized|reduced|improved|deployed|architected)\b/i.test(raw);
  const hasQuantified = /\b\d+%|\b\d+ms|\b\d+x\b|\b\d+\s*(users|requests|records|queries|endpoints)\b/i.test(raw);
  const rawScore = Math.round(reqRatio * 55 + kwRatio * 25 + (hasActionVerbs ? 10 : 0) + (hasQuantified ? 10 : 0));
  const overallMatchScore = Math.max(20, Math.min(96, rawScore));

  // Identify relevant project lines (strictly from resume text — never invented)
  const projectLines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /project|app|platform|system|api|dashboard|engine|portal|bot|service/i.test(l) && l.length >= 15 && l.length <= 120)
    .slice(0, 4);

  const relevantProjects = projectLines.map((line) => {
    const overlapCount = requiredSkills.filter((s) => line.toLowerCase().includes(s.toLowerCase())).length;
    return {
      title: line.replace(/^[•\-*]\s*/, '').slice(0, 80),
      relevance: overlapCount >= 2 ? ('High' as const) : overlapCount === 1 ? ('Medium' as const) : ('Low' as const),
      reason:
        overlapCount > 0
          ? `Matches ${overlapCount} required skill keyword(s) for ${opportunity.company}.`
          : 'Relevant engineering project; consider explicitly highlighting technologies used if accurate.',
    };
  });

  // Honest bullet improvement suggestions (NO fabricated numbers or fake tools)
  const bullets = extractBulletLines(raw);
  const bulletSuggestions = bullets.slice(0, 4).map((original, idx) => {
    const hasNumber = /\d/.test(original);
    const hasWeakStart = /^(worked on|helped with|made|did|responsible for|created a)\b/i.test(original);

    let suggested = original;
    let rationale = 'Clear bullet structure.';

    if (hasWeakStart && !hasNumber) {
      suggested = original.replace(
        /^(worked on|helped with|made|did|responsible for|created a)\s+/i,
        'Built and maintained '
      ) + ' — [add verified outcome/metric only if you measured it]';
      rationale = 'Replaces passive opener with a direct action verb. Only insert real metrics you actually observed.';
    } else if (!hasNumber) {
      suggested = `${original} [Optional: clarify actual scope, e.g., modules built or user/test count if verified]`;
      rationale = 'Adds guidance to surface real measurable impact without inventing numbers.';
    } else {
      suggested = `${original}`;
      rationale = 'Already includes concrete details; verify exact alignment with the target role keywords.';
    }

    return {
      id: `bul-${idx + 1}`,
      original,
      suggested,
      rationale,
      approved: false,
    };
  });

  const formattingRecommendations: string[] = [];
  if (raw.length < 300) {
    formattingRecommendations.push('Resume text looks short. Upload your full text/PDF resume for a deeper keyword and bullet audit.');
  }
  if (!/education|cgpa|b\.tech|btech|degree/i.test(raw)) {
    formattingRecommendations.push('Include a clear Education section with Degree, Branch, Graduation Year, and verified CGPA.');
  }
  if (!/github|linkedin|portfolio/i.test(raw)) {
    formattingRecommendations.push('Add active GitHub/LinkedIn links if you have public projects to showcase.');
  }
  if (formattingRecommendations.length === 0) {
    formattingRecommendations.push('Core resume sections look present. Keep layout single-column, ATS-readable, and 1 page for campus drives.');
  }

  const roleSpecificSuggestions: string[] = [];
  if (missingSkills.length > 0) {
    roleSpecificSuggestions.push(
      `Only if you genuinely have hands-on experience with them, reflect ${missingSkills.join(', ')} in your Skills/Projects sections. Otherwise prioritize practicing them first.`
    );
  }
  roleSpecificSuggestions.push(
    `Align your top 2 projects to highlight architecture, trade-offs, and debugging relevant to ${opportunity.role} at ${opportunity.company}.`
  );

  return {
    id: `res-${Date.now()}`,
    analyzedAt: new Date().toISOString(),
    opportunityId: opportunity.id,
    company: opportunity.company,
    role: opportunity.role,
    resumeFileName,
    overallMatchScore,
    scoreDisclaimer:
      'Internal heuristic estimate comparing explicit skills/keywords in your resume against the target role. Not an official employer ATS score.',
    matchedSkills,
    missingSkills,
    keywordAnalysis: {
      present: presentKeywords,
      missing: missingKeywords,
    },
    relevantProjects,
    bulletSuggestions,
    formattingRecommendations,
    roleSpecificSuggestions,
    analyzedBy: 'deterministic',
    consentGranted: Boolean(params.consentGranted),
  };
}

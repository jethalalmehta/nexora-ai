import { ApplicationRecord, ApplicationStatus } from '../types';

export const ALL_APPLICATION_STATUSES: ApplicationStatus[] = [
  'Saved',
  'Application Opened',
  'Awaiting Confirmation',
  'Applied',
  'Assessment Scheduled',
  'Interview',
  'Selected',
  'Rejected',
  'Withdrawn',
];

/**
 * Migrate legacy status strings (e.g. "In Progress") to valid ApplicationStatus values.
 */
export function normalizeApplicationStatus(status: string | undefined | null): ApplicationStatus {
  if (!status) return 'Saved';
  const exact = ALL_APPLICATION_STATUSES.find(
    (s) => s.toLowerCase() === status.trim().toLowerCase()
  );
  if (exact) return exact;

  const lower = status.trim().toLowerCase();
  if (lower === 'in progress') return 'Assessment Scheduled';
  if (lower === 'opened') return 'Application Opened';
  if (lower === 'awaiting') return 'Awaiting Confirmation';
  if (lower === 'offer') return 'Selected';
  return 'Saved';
}

export function getApplicationKey(company: string, role: string, opportunityId?: string): string {
  if (opportunityId) return `opp:${opportunityId.trim().toLowerCase()}`;
  return `cr:${company.trim().toLowerCase()}::${role.trim().toLowerCase()}`;
}

/**
 * Prevent duplicate application entries by matching either opportunityId
 * or normalized (company + role) pair.
 */
export function findDuplicateApplicationIndex(
  list: ApplicationRecord[],
  candidate: { company: string; role: string; opportunityId?: string }
): number {
  const cComp = candidate.company.trim().toLowerCase();
  const cRole = candidate.role.trim().toLowerCase();
  return list.findIndex((a) => {
    if (candidate.opportunityId && a.opportunityId && a.opportunityId === candidate.opportunityId) {
      return true;
    }
    return a.company.trim().toLowerCase() === cComp && a.role.trim().toLowerCase() === cRole;
  });
}

export function getDefaultStageForStatus(status: ApplicationStatus): string {
  switch (status) {
    case 'Saved':
      return 'Bookmarked — Ready to Review';
    case 'Application Opened':
      return 'External Portal Opened (Submission Not Yet Confirmed)';
    case 'Awaiting Confirmation':
      return 'Waiting for Student Submission Confirmation';
    case 'Applied':
      return 'Application Confirmed & Submitted';
    case 'Assessment Scheduled':
      return 'Online Assessment Scheduled';
    case 'Interview':
      return 'Interview Scheduled';
    case 'Selected':
      return 'Offer Received & Selected';
    case 'Rejected':
      return 'Application / Round Not Cleared';
    case 'Withdrawn':
      return 'Withdrawn by Student';
  }
}

export function isValidExternalUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

import { ScheduledReminder } from '../types';

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatIcsDate(dateStr: string): string {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) {
    const clean = dateStr.replace(/-/g, '').slice(0, 8);
    return clean.length === 8 ? clean : new Date().toISOString().slice(0, 10).replace(/-/g, '');
  }
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}

/**
 * Generate a real RFC 5545 .ics calendar file for a single or multiple reminders.
 */
export function generateIcsContent(reminders: ScheduledReminder[]): string {
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//NEXORA AI//Placement Intelligence Agent//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  for (const r of reminders) {
    const dtStart = formatIcsDate(r.startDate);
    const nextDay = new Date(r.startDate);
    if (!Number.isNaN(nextDay.getTime())) {
      nextDay.setDate(nextDay.getDate() + 1);
    }
    const dtEnd = r.endDate ? formatIcsDate(r.endDate) : formatIcsDate(nextDay.toISOString());

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${r.externalEventId || r.id}@nexora-ai.local`);
    lines.push(`SEQUENCE:${r.revisionCount || 0}`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART;VALUE=DATE:${dtStart}`);
    lines.push(`DTEND;VALUE=DATE:${dtEnd}`);
    lines.push(`SUMMARY:${escapeIcsText(r.title)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(r.description)}`);
    lines.push('BEGIN:VALARM');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:${escapeIcsText(r.title)}`);
    lines.push('TRIGGER:-P1D');
    lines.push('END:VALARM');
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

export function downloadIcsFile(reminders: ScheduledReminder[], filename = 'nexora-placement-schedule.ics'): void {
  if (typeof window === 'undefined' || reminders.length === 0) return;
  const content = generateIcsContent(reminders);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Detect scheduling conflicts between reminders on the same date.
 */
export function detectCalendarConflicts(
  candidateDate: string,
  existingReminders: ScheduledReminder[],
  excludeOpportunityId?: string
): ScheduledReminder[] {
  const targetDay = candidateDate.slice(0, 10);
  return existingReminders.filter(
    (r) =>
      r.startDate.slice(0, 10) === targetDay &&
      (!excludeOpportunityId || r.opportunityId !== excludeOpportunityId)
  );
}

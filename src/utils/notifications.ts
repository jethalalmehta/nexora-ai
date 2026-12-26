import { DailyGoal, Opportunity, OverdueAlert, ScheduledReminder } from '../types';
import { daysUntilISO } from './noticeParser';

export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export function getBrowserNotificationPermission(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return 'denied';
  }
}

/**
 * Send a real Browser Notification while the app tab is open.
 * Does NOT claim background push delivery when the browser is closed.
 */
export function sendBrowserNotification(title: string, body: string): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    new Notification(title, {
      body,
      tag: `nexora-${title.slice(0, 24)}`,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Automatically detect overdue tasks, missed deadlines, and past uncompleted assessments
 * whenever the application opens.
 */
export function detectOverdueItems(params: {
  tasks: DailyGoal[];
  reminders: ScheduledReminder[];
  opportunities: Opportunity[];
}): OverdueAlert[] {
  const alerts: OverdueAlert[] = [];

  for (const task of params.tasks) {
    if (task.completed || !task.deadline) continue;
    const days = daysUntilISO(task.deadline);
    if (days !== null && days < 0) {
      alerts.push({
        id: `ov-task-${task.id}`,
        kind: 'task',
        title: task.title,
        date: task.deadline,
        daysOverdue: Math.abs(days),
      });
    }
  }

  for (const rem of params.reminders) {
    const days = daysUntilISO(rem.startDate);
    if (days !== null && days < 0) {
      alerts.push({
        id: `ov-rem-${rem.id}`,
        kind: rem.eventType === 'assessment' ? 'assessment' : 'deadline',
        title: rem.title,
        date: rem.startDate,
        daysOverdue: Math.abs(days),
      });
    }
  }

  for (const opp of params.opportunities) {
    if (opp.applied || !opp.deadlineDate) continue;
    if (params.reminders.some((r) => r.opportunityId === opp.id)) continue;
    const days = daysUntilISO(opp.deadlineDate);
    if (days !== null && days < 0) {
      alerts.push({
        id: `ov-opp-${opp.id}`,
        kind: 'deadline',
        title: `${opp.company} (${opp.role}) deadline passed`,
        date: opp.deadlineDate,
        daysOverdue: Math.abs(days),
      });
    }
  }

  return alerts.sort((a, b) => b.daysOverdue - a.daysOverdue).slice(0, 8);
}

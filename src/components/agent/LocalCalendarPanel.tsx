import React, { useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Bell,
  BellOff,
  AlertTriangle,
  Plus,
} from 'lucide-react';
import { OverdueAlert, ScheduledReminder } from '../../types';
import { downloadIcsFile } from '../../utils/calendarIcs';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  sendBrowserNotification,
} from '../../utils/notifications';

interface LocalCalendarPanelProps {
  reminders: ScheduledReminder[];
  overdueAlerts: OverdueAlert[];
  onAddReminder: (rem: ScheduledReminder) => void;
  onToast: (msg: string) => void;
}

export const LocalCalendarPanel: React.FC<LocalCalendarPanelProps> = ({
  reminders,
  overdueAlerts,
  onAddReminder,
  onToast,
}) => {
  const [viewDate, setViewDate] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [notifPerm, setNotifPerm] = useState(() => getBrowserNotificationPermission());
  const [newTitle, setNewTitle] = useState('');

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDayWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const eventsByDate = useMemo(() => {
    const map: Record<string, ScheduledReminder[]> = {};
    for (const r of reminders) {
      const key = r.startDate.slice(0, 10);
      map[key] = map[key] ? [...map[key], r] : [r];
    }
    return map;
  }, [reminders]);

  const monthLabel = viewDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const selectedEvents = eventsByDate[selectedDate] || [];

  const handleEnableNotifications = async () => {
    const perm = await requestBrowserNotificationPermission();
    setNotifPerm(perm);
    if (perm === 'granted') {
      sendBrowserNotification('Nexora AI Reminders Enabled', 'In-tab placement reminders are active while this page stays open.');
      onToast('Browser notifications enabled (active while this browser tab is open).');
    } else if (perm === 'denied') {
      onToast('Notifications blocked by browser settings. In-app reminders remain active.');
    } else {
      onToast('Browser Notification API is not supported here. In-app reminders remain active.');
    }
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const rem: ScheduledReminder = {
      id: `rem-local-${Date.now()}`,
      company: newTitle.trim().split(' ')[0] || 'Placement',
      title: newTitle.trim(),
      eventType: 'prep_session',
      startDate: selectedDate,
      description: 'Created in Nexora local calendar.',
      provider: 'local',
      updatedAt: new Date().toISOString(),
      revisionCount: 0,
    };
    onAddReminder(rem);
    setNewTitle('');
    onToast(`Reminder added for ${selectedDate}.`);
  };

  const todayIso = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  return (
    <div className="bg-white border border-[#E8EAF0] rounded-2xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E8EAF0]">
        <div>
          <h2 className="text-[16px] font-semibold text-[#111827] flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#6D4AFF]" />
            <span>Local calendar</span>
          </h2>
          <p className="text-[12px] text-[#64748B]">
            Alerts fire while this browser tab is open.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleEnableNotifications}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg border ${
              notifPerm === 'granted'
                ? 'bg-[#d1fae5] text-[#065f46] border-[#6ee7b7]'
                : 'bg-[#fcf8ff] text-[#170065] border-[#d1c8ff]'
            }`}
          >
            {notifPerm === 'granted' ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
            <span>{notifPerm === 'granted' ? 'Alerts On' : 'Enable Alerts'}</span>
          </button>
          {reminders.length > 0 && (
            <button
              type="button"
              onClick={() => {
                downloadIcsFile(reminders);
                onToast('Downloaded .ics calendar file.');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold bg-[#09090D] text-[#E3E0F2] rounded-lg"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export .ics</span>
            </button>
          )}
        </div>
      </div>

      {/* Overdue Alert Banner */}
      {overdueAlerts.length > 0 && (
        <div className="p-3 rounded-xl bg-[#fef2f2] border border-[#fca5a5] text-xs text-[#93000a] space-y-1">
          <div className="font-bold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{overdueAlerts.length} Overdue Item(s) Detected</span>
          </div>
          {overdueAlerts.slice(0, 3).map((ov) => (
            <div key={ov.id} className="text-[11px]">
              • {ov.title} ({ov.date} — {ov.daysOverdue}d overdue)
            </div>
          ))}
        </div>
      )}

      {/* Month Navigator */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setViewDate(new Date(year, month - 1, 1))}
          className="p-1.5 rounded-lg hover:bg-[#f1ebff] text-[#47464b]"
          aria-label="Previous month"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-sm font-black text-[#09090D]">{monthLabel}</span>
        <button
          type="button"
          onClick={() => setViewDate(new Date(year, month + 1, 1))}
          className="p-1.5 rounded-lg hover:bg-[#f1ebff] text-[#47464b]"
          aria-label="Next month"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Weekday Headers + Days Grid */}
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-[#78767b] uppercase">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
          <div key={d} className="py-1">{d}</div>
        ))}
        {Array.from({ length: firstDayWeekday }).map((_, i) => (
          <div key={`pad-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }).map((_, idx) => {
          const dayNum = idx + 1;
          const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
          const evCount = (eventsByDate[iso] || []).length;
          const isSelected = iso === selectedDate;
          const isToday = iso === todayIso;
          return (
            <button
              key={iso}
              type="button"
              onClick={() => setSelectedDate(iso)}
              className={`h-9 rounded-lg text-xs font-mono-code relative flex flex-col items-center justify-center transition-colors ${
                isSelected
                  ? 'bg-[#6D4AFF] text-white font-medium'
                  : isToday
                  ? 'bg-[#F1EEFF] text-[#6D4AFF] font-medium'
                  : 'hover:bg-[#F3F4F8] text-[#111827]'
              }`}
            >
              <span>{dayNum}</span>
              {evCount > 0 && (
                <span className={`w-1.5 h-1.5 rounded-full absolute bottom-1 ${isSelected ? 'bg-[#10b981]' : 'bg-[#7568D8]'}`} />
              )}
            </button>
          );
        })}
      </div>

      {/* Selected Day Events & Quick Add */}
      <div className="pt-3 border-t border-[#e5e0f4] space-y-2.5 text-xs">
        <div className="font-bold text-[#09090D]">Events on {selectedDate}</div>
        {selectedEvents.length === 0 ? (
          <div className="text-[#78767b] text-[11px]">No events scheduled on this date.</div>
        ) : (
          <div className="space-y-1.5">
            {selectedEvents.map((ev) => (
              <div key={ev.id} className="p-2.5 rounded-xl bg-[#fcf8ff] border border-[#e5e0f4]">
                <div className="font-bold text-[#09090D]">{ev.title}</div>
                <div className="text-[11px] text-[#5f5888]">{ev.description}</div>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleQuickAdd} className="flex gap-2 pt-1">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Add reminder for selected date..."
            className="flex-1 px-3 py-1.5 text-xs bg-[#fcf8ff] border border-[#c8c5cb] rounded-lg outline-none focus:border-[#7568D8]"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#09090D] text-[#E3E0F2] text-xs font-bold rounded-lg"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </form>
      </div>
    </div>
  );
};

import React, { useMemo, useRef, useState } from 'react';
import {
  Paperclip,
  ArrowUp,
  FileSearch,
  CalendarClock,
  FileText,
  CheckCircle2,
  Circle,
  XCircle,
  Info,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  ArrowRight,
  Cpu,
  Plus,
  Trash2,
  Check,
  X,
  Zap,
} from 'lucide-react';
import {
  AgentActivityEvent,
  AgentMemoryItem,
  AgentStatus,
  ApplicationRecord,
  DailyGoal,
  IntelligenceMode,
  LocalAiStatus,
  Opportunity,
  PendingApproval,
  PracticeHistoryEntry,
  PracticeTopic,
  PreparationPlan,
  RejectionRecord,
  ScheduledReminder,
  SkillScores,
  StudentProfile,
} from '../../types';
import { OpportunityScanner } from './OpportunityScanner';
import { LocalCalendarPanel } from './LocalCalendarPanel';
import { LOCAL_AI_MODELS, localAiService } from '../../services/localAiService';
import { runLocalAgentGoal } from '../../agents/localOrchestrator';
import { detectOverdueItems } from '../../utils/notifications';
import { daysUntilISO } from '../../utils/noticeParser';
import { extractTextFromDocument } from '../../utils/documentProcessor';
import { NavTab } from '../Navbar';

interface CommandCenterProps {
  student: StudentProfile;
  opportunities: Opportunity[];
  applications: ApplicationRecord[];
  practiceHistory: PracticeHistoryEntry[];
  skillScores: SkillScores;
  dailyGoals: DailyGoal[];
  activePlan: PreparationPlan | null;
  reminders: ScheduledReminder[];
  rejections: RejectionRecord[];
  activities: AgentActivityEvent[];
  memory: AgentMemoryItem[];
  pendingApprovals: PendingApproval[];
  localAiStatus: LocalAiStatus;
  dexieReady: boolean;
  agentStatus: AgentStatus;
  onSetAgentStatus: (s: AgentStatus) => void;
  onOpportunitySaved: (opp: Opportunity, isRevision: boolean) => void;
  onPlanUpdated: (plan: PreparationPlan, tasks: DailyGoal[]) => void;
  onRemindersUpdated: (reminders: ScheduledReminder[]) => void;
  onAddActivities: (events: AgentActivityEvent[]) => void;
  onToggleGoal: (id: string) => void;
  onUpdateMemory: (items: AgentMemoryItem[]) => void;
  onAddApproval: (approval: PendingApproval) => void;
  onResolveApproval: (id: string, approved: boolean) => void;
  onLoadDemoProfile: () => void;
  onNavigate: (tab: NavTab, subTab?: any, topic?: PracticeTopic) => void;
  onToast: (msg: string) => void;
}

type DrawerTab = 'none' | 'scanner' | 'calendar' | 'approvals' | 'settings';

const MODE_LABEL: Record<IntelligenceMode, string> = {
  local_ai_ready: 'Local AI Ready',
  downloading_model: 'Downloading Local AI Model',
  local_ai_processing: 'Local AI Processing',
  rule_based: 'Rule-Based Mode',
  offline: 'Offline Mode',
};

export const CommandCenter: React.FC<CommandCenterProps> = ({
  student,
  opportunities,
  applications,
  practiceHistory,
  skillScores,
  dailyGoals,
  activePlan,
  reminders,
  rejections,
  activities,
  memory,
  pendingApprovals,
  localAiStatus,
  dexieReady,
  onSetAgentStatus,
  onOpportunitySaved,
  onPlanUpdated,
  onRemindersUpdated,
  onAddActivities,
  onToggleGoal,
  onUpdateMemory,
  onAddApproval,
  onResolveApproval,
  onLoadDemoProfile,
  onNavigate,
  onToast,
}) => {
  const [commandInput, setCommandInput] = useState('');
  const [agentReply, setAgentReply] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [showAllLogs, setShowAllLogs] = useState(false);
  const [expandedActivityId, setExpandedActivityId] = useState<string | null>(null);
  const [openDrawer, setOpenDrawer] = useState<DrawerTab>('none');
  const [selectedModelId, setSelectedModelId] = useState(localAiStatus.modelId);
  const [newMemKey, setNewMemKey] = useState('');
  const [newMemValue, setNewMemValue] = useState('');
  const [newMemCat, setNewMemCat] = useState<AgentMemoryItem['category']>('preference');
  const attachRef = useRef<HTMLInputElement>(null);

  const activePending = pendingApprovals.filter((a) => a.status === 'pending');

  const overdueAlerts = useMemo(
    () => detectOverdueItems({ tasks: dailyGoals, reminders, opportunities }),
    [dailyGoals, reminders, opportunities]
  );

  const upcomingDeadlines = useMemo(() => {
    return [
      ...reminders.map((r) => ({
        id: r.id,
        title: r.title,
        date: r.startDate,
        daysLeft: daysUntilISO(r.startDate),
      })),
      ...opportunities
        .filter((o) => o.deadlineDate || o.assessmentDate)
        .filter(
          (o) =>
            !reminders.some(
              (r) =>
                r.opportunityId === o.id ||
                r.company.toLowerCase() === o.company.toLowerCase()
            )
        )
        .map((o) => {
          const dt = o.assessmentDate || o.deadlineDate || '';
          return {
            id: `dl-${o.id}`,
            title: o.assessmentDate ? `${o.company} assessment` : `${o.company} deadline`,
            date: dt,
            daysLeft: daysUntilISO(dt),
          };
        }),
    ]
      .sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999))
      .slice(0, 4);
  }, [reminders, opportunities]);

  const handleRunCommand = async (goalOverride?: string) => {
    const goal = (goalOverride !== undefined ? goalOverride : commandInput).trim();
    if (!goal || isRunning) return;
    setCommandInput(goalOverride !== undefined ? '' : commandInput);
    setAgentReply(null);
    setIsRunning(true);
    onSetAgentStatus('executing');

    try {
      const result = await runLocalAgentGoal(goal, {
        student,
        opportunities,
        applications,
        dailyGoals,
        practiceHistory,
        skillScores,
        activePlan,
        reminders,
        rejections,
      });
      setAgentReply(result.reply);
      if (result.activities.length) onAddActivities(result.activities);
      if (result.updatedPlan) {
        onPlanUpdated(result.updatedPlan, result.updatedTasks || result.updatedPlan.days[0]?.tasks || []);
      }
      if (result.navigateTo) {
        onNavigate(result.navigateTo.tab, result.navigateTo.subTab);
      }
      if (!goalOverride) setCommandInput('');
      onSetAgentStatus('completed');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to process request.');
      onSetAgentStatus('failed');
    } finally {
      setIsRunning(false);
    }
  };

  const handleQuickAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      onToast(`Extracting ${file.name} locally...`);
      const extracted = await extractTextFromDocument(file);
      if (extracted.text.trim()) {
        setOpenDrawer('scanner');
        setCommandInput(`Extracted ${file.name} (${extracted.text.length} chars) — review in Analyze Notice below.`);
        onToast(`Ready to analyze ${file.name} (${extracted.method}).`);
      } else {
        onToast('No readable text detected in file.');
      }
    } catch {
      onToast('Could not read file locally. Try the Analyze Notice drawer.');
    } finally {
      if (attachRef.current) attachRef.current.value = '';
    }
  };

  const handleLoadLocalModel = async () => {
    const ok = await localAiService.loadModel(selectedModelId);
    onToast(
      ok
        ? `Local AI loaded (${localAiService.getStatus().device.toUpperCase()}).`
        : 'Model download unavailable — continuing in Rule-Based Mode.'
    );
  };

  const handleAddMemory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemKey.trim() || !newMemValue.trim()) return;
    onUpdateMemory([
      {
        id: `mem-${Date.now()}`,
        category: newMemCat,
        key: newMemKey.trim(),
        value: newMemValue.trim(),
        updatedAt: new Date().toISOString(),
      },
      ...memory,
    ]);
    setNewMemKey('');
    setNewMemValue('');
    onToast('Saved to local memory.');
  };

  const completedTasks = dailyGoals.filter((g) => g.completed).length;
  const progressPct = dailyGoals.length > 0 ? Math.round((completedTasks / dailyGoals.length) * 100) : 0;
  const visibleActivities = showAllLogs ? activities : activities.slice(0, 4);

  return (
    <section className="py-10 sm:py-16 bg-[#F8F9FC] nexora-page-transition">
      <div className="max-w-[960px] mx-auto px-4 sm:px-6 space-y-10">
        {/* Centered Input-First Header */}
        <div className="text-center space-y-4">
          <div className="inline-flex items-center gap-2 text-[12px] font-medium text-[#64748B]">
            <span
              className={`w-2 h-2 rounded-full ${
                localAiStatus.isLoaded
                  ? 'bg-[#16845B]'
                  : localAiStatus.mode === 'offline'
                  ? 'bg-[#B7791F]'
                  : 'bg-[#6D4AFF]'
              }`}
            />
            <span>{MODE_LABEL[localAiStatus.mode]}</span>
            {localAiStatus.mode === 'downloading_model' && (
              <span className="font-mono-code">· {localAiStatus.progress}%</span>
            )}
          </div>

          <h1 className="text-[30px] sm:text-[40px] font-semibold tracking-[-0.025em] text-[#111827] leading-tight">
            How can I help with your placements?
          </h1>

          {/* Elegant AI Input Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleRunCommand();
            }}
            className="mt-6 bg-white border border-[#E8EAF0] focus-within:border-[#6D4AFF] rounded-2xl p-2 pl-4 flex items-center gap-2 shadow-[0_2px_12px_rgba(17,24,39,0.04)] transition-colors"
          >
            <input
              ref={attachRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
              className="hidden"
              onChange={handleQuickAttachment}
            />
            <button
              type="button"
              onClick={() => attachRef.current?.click()}
              className="w-10 h-10 rounded-xl text-[#64748B] hover:text-[#111827] hover:bg-[#F3F4F8] transition-colors flex items-center justify-center shrink-0"
              aria-label="Attach placement notice"
              title="Attach PDF, screenshot, or text notice"
            >
              <Paperclip className="w-4 h-4" />
            </button>

            <input
              type="text"
              value={commandInput}
              onChange={(e) => setCommandInput(e.target.value)}
              placeholder="Upload a placement notice or ask Nexora anything..."
              className="flex-1 min-w-0 py-2.5 text-[15px] text-[#111827] placeholder:text-[#94A3B8] bg-transparent outline-none"
            />

            <button
              type="submit"
              disabled={isRunning || !commandInput.trim()}
              className="w-10 h-10 rounded-xl bg-[#6D4AFF] hover:bg-[#5B3DE0] disabled:bg-[#E8EAF0] disabled:text-[#94A3B8] text-white flex items-center justify-center shrink-0 transition-colors"
              aria-label="Send prompt"
            >
              {isRunning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ArrowUp className="w-4 h-4" />}
            </button>
          </form>

          {/* Maximum 3 Quick Actions */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setOpenDrawer(openDrawer === 'scanner' ? 'none' : 'scanner')}
              className={`h-9 px-3.5 rounded-full text-[13px] font-medium border inline-flex items-center gap-1.5 transition-colors ${
                openDrawer === 'scanner'
                  ? 'bg-[#F1EEFF] text-[#6D4AFF] border-[#D8CEFF]'
                  : 'bg-white text-[#111827] border-[#E8EAF0] hover:bg-[#F3F4F8]'
              }`}
            >
              <FileSearch className="w-3.5 h-3.5" />
              Analyze Notice
            </button>
            <button
              type="button"
              onClick={() => handleRunCommand('What should I study today?')}
              className="h-9 px-3.5 rounded-full text-[13px] font-medium border bg-white text-[#111827] border-[#E8EAF0] hover:bg-[#F3F4F8] inline-flex items-center gap-1.5 transition-colors"
            >
              <CalendarClock className="w-3.5 h-3.5" />
              Plan Preparation
            </button>
            <button
              type="button"
              onClick={() => onNavigate('prepare')}
              className="h-9 px-3.5 rounded-full text-[13px] font-medium border bg-white text-[#111827] border-[#E8EAF0] hover:bg-[#F3F4F8] inline-flex items-center gap-1.5 transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              Review Resume
            </button>
          </div>
        </div>

        {/* Agent Response (only when present) */}
        {agentReply && (
          <div className="bg-white border border-[#E8EAF0] rounded-2xl p-5 text-[14px] text-[#111827] leading-relaxed whitespace-pre-line">
            {agentReply}
          </div>
        )}

        {/* Adaptive Replan Diff Banner (only when a deadline actually changed) */}
        {activePlan?.replanDiff && (
          <div className="bg-[#FEFCE8] border border-[#FDE68A] rounded-2xl p-5 text-[14px] space-y-1.5">
            <div className="font-medium text-[#92400E] flex flex-wrap items-center justify-between gap-2">
              <span>
                Plan adapted for {activePlan.company}: {activePlan.replanDiff.previousDays}d → {activePlan.replanDiff.newDays}d
              </span>
              <span className="text-[12px] font-mono-code">
                {activePlan.replanDiff.preservedCompletedCount} preserved · {activePlan.replanDiff.postponedCount} deferred
              </span>
            </div>
            <p className="text-[13px] text-[#64748B]">{activePlan.replanDiff.explanation}</p>
          </div>
        )}

        {/* Pending Approval Prompt (surfaced calmly only when needed) */}
        {activePending.length > 0 && openDrawer !== 'approvals' && (
          <div className="bg-white border border-[#FDE68A] rounded-2xl px-5 py-3.5 flex items-center justify-between gap-3 text-[13px]">
            <span className="text-[#111827]">
              <strong>{activePending.length}</strong> action{activePending.length === 1 ? '' : 's'} waiting for your confirmation
            </span>
            <button
              type="button"
              onClick={() => setOpenDrawer('approvals')}
              className="text-[#6D4AFF] font-medium hover:underline shrink-0"
            >
              Review
            </button>
          </div>
        )}

        {/* Progressive Disclosure Drawer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8EAF0] pb-2">
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Workspace panels">
            {[
              { id: 'scanner', label: 'Notice Scanner & Demo' },
              { id: 'calendar', label: `Calendar${overdueAlerts.length ? ` (${overdueAlerts.length})` : ''}` },
              { id: 'approvals', label: `Approvals${activePending.length ? ` (${activePending.length})` : ''}` },
              { id: 'settings', label: 'Local AI & Memory' },
            ].map((t) => {
              const isOpen = openDrawer === t.id;
              return (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={isOpen}
                  type="button"
                  onClick={() => setOpenDrawer(isOpen ? 'none' : (t.id as DrawerTab))}
                  className={`px-3 py-1.5 text-[13px] font-medium rounded-lg transition-colors ${
                    isOpen
                      ? 'bg-[#F1EEFF] text-[#6D4AFF]'
                      : 'text-[#64748B] hover:text-[#111827] hover:bg-[#F3F4F8]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              onLoadDemoProfile();
              setOpenDrawer('scanner');
            }}
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#64748B] hover:text-[#6D4AFF] transition-colors"
          >
            <Zap className="w-3.5 h-3.5" />
            Load demo profile
          </button>
        </div>

        {/* Progressive Disclosure Panel */}
        {openDrawer === 'scanner' && (
          <OpportunityScanner
            student={student}
            opportunities={opportunities}
            skillScores={skillScores}
            activePlan={activePlan}
            reminders={reminders}
            localAiStatus={localAiStatus}
            onOpportunitySaved={onOpportunitySaved}
            onPlanUpdated={onPlanUpdated}
            onRemindersUpdated={onRemindersUpdated}
            onAddActivities={onAddActivities}
            onAddApproval={onAddApproval}
            onSetAgentStatus={onSetAgentStatus}
            onToast={onToast}
          />
        )}

        {openDrawer === 'calendar' && (
          <LocalCalendarPanel
            reminders={reminders}
            overdueAlerts={overdueAlerts}
            onAddReminder={(rem) => onRemindersUpdated([rem, ...reminders])}
            onToast={onToast}
          />
        )}

        {openDrawer === 'approvals' && (
          <div className="bg-white border border-[#E8EAF0] rounded-2xl p-6 space-y-4">
            <h2 className="text-[16px] font-semibold text-[#111827]">Pending confirmations</h2>
            {activePending.length === 0 ? (
              <p className="text-[14px] text-[#64748B]">Nothing waiting for approval.</p>
            ) : (
              <div className="divide-y divide-[#E8EAF0]">
                {activePending.map((apr) => (
                  <div key={apr.id} className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-[14px] font-medium text-[#111827]">{apr.title}</div>
                      <div className="text-[13px] text-[#64748B] mt-0.5">{apr.description}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onResolveApproval(apr.id, true)}
                        className="h-9 px-3 rounded-lg bg-[#6D4AFF] text-white text-[13px] font-medium inline-flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" /> Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => onResolveApproval(apr.id, false)}
                        className="h-9 px-3 rounded-lg bg-white border border-[#E8EAF0] text-[#64748B] hover:text-[#111827] text-[13px] font-medium inline-flex items-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" /> Dismiss
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {openDrawer === 'settings' && (
          <div className="bg-white border border-[#E8EAF0] rounded-2xl p-6 space-y-6">
            {/* Local AI Model Control */}
            <div className="space-y-3 pb-6 border-b border-[#E8EAF0]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-[16px] font-semibold text-[#111827] inline-flex items-center gap-2">
                    <Cpu className="w-4 h-4 text-[#6D4AFF]" />
                    On-device AI model
                  </h2>
                  <p className="text-[13px] text-[#64748B] mt-0.5">
                    {localAiStatus.statusText} · Storage: {dexieReady ? 'IndexedDB (Dexie)' : 'localStorage'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedModelId}
                    disabled={localAiStatus.isBusy}
                    onChange={(e) => setSelectedModelId(e.target.value)}
                    className="h-9 px-2.5 text-[13px] bg-white border border-[#E8EAF0] rounded-lg"
                    aria-label="Local AI model"
                  >
                    {LOCAL_AI_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  {!localAiStatus.isLoaded ? (
                    <button
                      type="button"
                      disabled={localAiStatus.mode === 'downloading_model'}
                      onClick={handleLoadLocalModel}
                      className="h-9 px-4 rounded-lg bg-[#6D4AFF] hover:bg-[#5B3DE0] text-white text-[13px] font-medium disabled:opacity-50"
                    >
                      {localAiStatus.mode === 'downloading_model' ? `${localAiStatus.progress}%` : 'Load model'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => localAiService.unloadModel()}
                      className="h-9 px-4 rounded-lg bg-white border border-[#E8EAF0] text-[#DC2626] text-[13px] font-medium"
                    >
                      Unload
                    </button>
                  )}
                </div>
              </div>

              {localAiStatus.mode === 'downloading_model' && (
                <div className="h-1.5 bg-[#F1EEFF] rounded-full overflow-hidden">
                  <div className="h-full bg-[#6D4AFF] transition-all" style={{ width: `${localAiStatus.progress}%` }} />
                </div>
              )}
              {localAiStatus.error && (
                <p className="text-[12px] text-[#B7791F]">{localAiStatus.error}</p>
              )}
            </div>

            {/* Agent Memory */}
            <div className="space-y-3">
              <h3 className="text-[15px] font-semibold text-[#111827]">Saved memory</h3>
              <form onSubmit={handleAddMemory} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <select
                  value={newMemCat}
                  onChange={(e) => setNewMemCat(e.target.value as AgentMemoryItem['category'])}
                  className="sm:col-span-3 h-10 px-2.5 text-[13px] bg-[#F8F9FC] border border-[#E8EAF0] rounded-lg"
                >
                  <option value="preference">Preference</option>
                  <option value="goal">Goal</option>
                  <option value="strength">Strength</option>
                  <option value="weakness">Weakness</option>
                </select>
                <input
                  type="text"
                  value={newMemKey}
                  onChange={(e) => setNewMemKey(e.target.value)}
                  placeholder="Key"
                  className="sm:col-span-3 h-10 px-3 text-[13px] bg-[#F8F9FC] border border-[#E8EAF0] rounded-lg"
                />
                <input
                  type="text"
                  value={newMemValue}
                  onChange={(e) => setNewMemValue(e.target.value)}
                  placeholder="Value"
                  className="sm:col-span-4 h-10 px-3 text-[13px] bg-[#F8F9FC] border border-[#E8EAF0] rounded-lg"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 h-10 rounded-lg bg-[#111827] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </form>

              <div className="divide-y divide-[#E8EAF0]">
                {memory.map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-[13px]">
                    <div className="min-w-0">
                      <span className="font-medium text-[#111827]">{item.key}</span>
                      <span className="text-[#CBD5E1] mx-2">·</span>
                      <span className="text-[#64748B]">{item.value}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUpdateMemory(memory.filter((m) => m.id !== item.id))}
                      className="text-[#94A3B8] hover:text-[#DC2626]"
                      aria-label={`Delete ${item.key}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Essential Focus Grid: Today's Priorities + Upcoming Deadlines */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Today's Priorities */}
          <div className="md:col-span-7 bg-white border border-[#E8EAF0] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[#111827]">
                Today's priorities
                {activePlan ? <span className="text-[#64748B] font-normal"> · {activePlan.company}</span> : null}
              </h2>
              <span className="text-[12px] font-mono-code text-[#64748B] tabular-nums">{progressPct}%</span>
            </div>

            <div className="h-1 bg-[#F1EEFF] rounded-full overflow-hidden">
              <div className="h-full bg-[#6D4AFF] transition-all duration-300" style={{ width: `${progressPct}%` }} />
            </div>

            <div className="divide-y divide-[#E8EAF0]">
              {dailyGoals.slice(0, 4).map((task) => (
                <div key={task.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => onToggleGoal(task.id)}
                      className="mt-0.5 text-[#94A3B8] hover:text-[#6D4AFF] shrink-0"
                      aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
                    >
                      {task.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-[#16845B]" />
                      ) : (
                        <Circle className="w-4 h-4" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <div className={`text-[14px] font-medium truncate ${task.completed ? 'line-through text-[#94A3B8]' : 'text-[#111827]'}`}>
                        {task.title}
                      </div>
                      {task.estimatedMinutes && (
                        <div className="text-[12px] text-[#64748B]">{task.estimatedMinutes} min</div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(task.targetTab as NavTab, task.targetSubTab, task.practiceTopic)}
                    className="text-[12px] font-medium text-[#6D4AFF] hover:text-[#5B3DE0] inline-flex items-center gap-1 shrink-0"
                  >
                    Start <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Upcoming Deadlines */}
          <div className="md:col-span-5 bg-white border border-[#E8EAF0] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[#111827]">Upcoming deadlines</h2>
              <button
                type="button"
                onClick={() => setOpenDrawer('calendar')}
                className="text-[12px] font-medium text-[#6D4AFF] hover:underline"
              >
                Calendar
              </button>
            </div>

            {upcomingDeadlines.length === 0 ? (
              <p className="text-[13px] text-[#64748B] py-4">
                No dated deadlines yet. Analyze a placement notice to schedule one.
              </p>
            ) : (
              <div className="divide-y divide-[#E8EAF0]">
                {upcomingDeadlines.map((dl) => {
                  const urgent = dl.daysLeft !== null && dl.daysLeft <= 2;
                  return (
                    <div key={dl.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[14px] font-medium text-[#111827] truncate">{dl.title}</div>
                        <div className="text-[12px] font-mono-code text-[#64748B]">{dl.date}</div>
                      </div>
                      <span
                        className={`text-[12px] font-medium shrink-0 ${
                          urgent ? 'text-[#DC2626]' : 'text-[#64748B]'
                        }`}
                      >
                        {dl.daysLeft === null
                          ? 'TBD'
                          : dl.daysLeft <= 0
                          ? 'Today'
                          : dl.daysLeft === 1
                          ? 'Tomorrow'
                          : `${dl.daysLeft}d`}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Recent Agent Activity (Clean Vertical Timeline, Details Collapsed) */}
        <div className="bg-white border border-[#E8EAF0] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-semibold text-[#111827]">Recent agent activity</h2>
            {activities.length > 4 && (
              <button
                type="button"
                onClick={() => setShowAllLogs((v) => !v)}
                className="text-[12px] font-medium text-[#64748B] hover:text-[#111827]"
              >
                {showAllLogs ? 'Show less' : `View all (${activities.length})`}
              </button>
            )}
          </div>

          {activities.length === 0 ? (
            <p className="text-[13px] text-[#64748B]">
              No activity yet. Run a prompt or analyze a placement notice to start.
            </p>
          ) : (
            <div className="relative pl-5 space-y-4 before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-[#E8EAF0]">
              {visibleActivities.map((ev) => {
                const isExpanded = expandedActivityId === ev.id;
                return (
                  <div key={ev.id} className="relative">
                    <span className="absolute -left-5 top-0.5 bg-white">
                      {ev.status === 'success' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#16845B]" />
                      ) : ev.status === 'error' ? (
                        <XCircle className="w-3.5 h-3.5 text-[#DC2626]" />
                      ) : (
                        <Info className="w-3.5 h-3.5 text-[#64748B]" />
                      )}
                    </span>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[#111827]">{ev.label}</div>
                        <div className="text-[12px] text-[#64748B] mt-0.5">
                          {new Date(ev.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          {ev.explanation ? ` · ${ev.explanation}` : ''}
                        </div>
                      </div>
                      {ev.result !== undefined && (
                        <button
                          type="button"
                          onClick={() => setExpandedActivityId(isExpanded ? null : ev.id)}
                          className="text-[#94A3B8] hover:text-[#111827] shrink-0 p-1"
                          aria-label="Toggle step details"
                        >
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                      )}
                    </div>
                    {isExpanded && ev.result !== undefined && (
                      <pre className="mt-2 p-3 rounded-lg bg-[#F8F9FC] border border-[#E8EAF0] text-[11px] font-mono-code text-[#334155] overflow-x-auto max-h-44">
                        {JSON.stringify(ev.result, null, 2)}
                      </pre>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

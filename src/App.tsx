import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  initialOpportunities,
  initialStudentProfile,
  initialApplications,
  initialDailyGoals,
  initialRejections,
} from './data/mockData';
import {
  AgentActivityEvent,
  AgentMemoryItem,
  AgentStatus,
  ApplicationRecord,
  DailyGoal,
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
} from './types';
import { evaluateEligibility } from './utils/eligibility';
import {
  findDuplicateApplicationIndex,
  getDefaultStageForStatus,
  isValidExternalUrl,
} from './utils/applicationStatus';
import {
  STORAGE_KEYS,
  DEFAULT_AGENT_MEMORY,
  safeReadJSON,
  safeWriteJSON,
  loadMigratedApplications,
  computeSkillScoresFromHistory,
  computeStudyStreak,
} from './utils/storage';
import { localAiService } from './services/localAiService';
import { ensureDexieMigrated, syncSnapshotToDexie } from './db/nexoraDb';
import { Navbar, NavTab } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { JourneyFlow } from './components/JourneyFlow';
import { TodaysPlacement } from './components/TodaysPlacement';
import { PracticeSection } from './components/PracticeSection';
import { OnboardingModal } from './components/OnboardingModal';
import { OpportunityFeed } from './components/OpportunityFeed';
import { OpportunityModal } from './components/OpportunityModal';
import { CompanySearchPage } from './components/CompanySearchPage';
import { ResumeGrill } from './components/ResumeGrill';
import { ProgressPage, ProgressSubTab } from './components/ProgressPage';
import { StudentProfileModal } from './components/StudentProfileModal';
import { CommandCenter } from './components/agent/CommandCenter';
import { CursorGlow } from './components/CursorGlow';
import { Footer } from './components/Footer';
import { CheckCircle2 } from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('opportunities');
  const [progressSubTab, setProgressSubTab] = useState<ProgressSubTab>('dashboard');

  // Persisted Student Profile (backward compatible)
  const [student, setStudent] = useState<StudentProfile>(() =>
    safeReadJSON<StudentProfile>(STORAGE_KEYS.STUDENT_PROFILE, initialStudentProfile)
  );

  // Onboarding wizard state
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(STORAGE_KEYS.ONBOARDED);
    } catch {
      return false;
    }
  });

  // Persisted Opportunities (merges any newly scanned opportunities cleanly)
  const [rawOpportunities, setRawOpportunities] = useState<Opportunity[]>(() =>
    safeReadJSON<Opportunity[]>(STORAGE_KEYS.OPPORTUNITIES, initialOpportunities)
  );

  // Persisted & migrated Applications (9 statuses, deduplicated by company+role)
  const [applications, setApplications] = useState<ApplicationRecord[]>(() =>
    loadMigratedApplications(initialApplications)
  );

  // Persisted Daily Goals
  const [dailyGoals, setDailyGoals] = useState<DailyGoal[]>(() =>
    safeReadJSON<DailyGoal[]>(STORAGE_KEYS.DAILY_GOALS, initialDailyGoals)
  );

  // Practice History & Skill Scores
  const [practiceHistory, setPracticeHistory] = useState<PracticeHistoryEntry[]>(() =>
    safeReadJSON<PracticeHistoryEntry[]>(STORAGE_KEYS.PRACTICE_HISTORY, [])
  );
  const [skillScores, setSkillScores] = useState<SkillScores>(() =>
    safeReadJSON<SkillScores>(STORAGE_KEYS.SKILL_SCORES, {
      DSA: 55,
      DBMS: 75,
      'Operating Systems': 70,
      Aptitude: 60,
      SQL: 70,
      OOP: 62,
    })
  );

  // Adaptive Preparation Plan & Reminders
  const [activePlan, setActivePlan] = useState<PreparationPlan | null>(() =>
    safeReadJSON<PreparationPlan | null>(STORAGE_KEYS.PREP_PLAN, null)
  );
  const [reminders, setReminders] = useState<ScheduledReminder[]>(() =>
    safeReadJSON<ScheduledReminder[]>(STORAGE_KEYS.REMINDERS, [])
  );

  // Rejections (persisted)
  const [rejections, setRejections] = useState<RejectionRecord[]>(() =>
    safeReadJSON<RejectionRecord[]>(STORAGE_KEYS.REJECTIONS, initialRejections)
  );

  // AI Agent State
  const [agentStatus, setAgentStatus] = useState<AgentStatus>('ready');
  const [agentActivities, setAgentActivities] = useState<AgentActivityEvent[]>(() =>
    safeReadJSON<AgentActivityEvent[]>(STORAGE_KEYS.AGENT_ACTIVITY, [])
  );
  const [agentMemory, setAgentMemory] = useState<AgentMemoryItem[]>(() =>
    safeReadJSON<AgentMemoryItem[]>(STORAGE_KEYS.AGENT_MEMORY, DEFAULT_AGENT_MEMORY)
  );
  const [pendingApprovals, setPendingApprovals] = useState<PendingApproval[]>(() =>
    safeReadJSON<PendingApproval[]>(STORAGE_KEYS.PENDING_APPROVALS, [])
  );

  // Zero-Key Local AI Status & Dexie.js IndexedDB Migration
  const [localAiStatus, setLocalAiStatus] = useState<LocalAiStatus>(() => localAiService.getStatus());
  const [dexieReady, setDexieReady] = useState(false);

  useEffect(() => {
    const unsub = localAiService.subscribe(setLocalAiStatus);
    ensureDexieMigrated().then((res) => setDexieReady(res.available));
    return () => {
      unsub();
    };
  }, []);

  // Mirror state updates into Dexie.js IndexedDB (local-first persistence)
  useEffect(() => {
    if (!dexieReady) return;
    syncSnapshotToDexie({
      student,
      opportunities: rawOpportunities,
      applications,
      activities: agentActivities,
      activePlan,
      practiceHistory,
      skillScores,
      reminders,
      memory: agentMemory,
      rejections,
    });
  }, [
    dexieReady,
    student,
    rawOpportunities,
    applications,
    agentActivities,
    activePlan,
    practiceHistory,
    skillScores,
    reminders,
    agentMemory,
    rejections,
  ]);

  const [selectedPracticeTopic, setSelectedPracticeTopic] = useState<PracticeTopic | undefined>(undefined);
  const [selectedOpportunityModal, setSelectedOpportunityModal] = useState<Opportunity | null>(null);
  const [grillTargetOpportunity, setGrillTargetOpportunity] = useState<Opportunity | null>(null);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedRef = useRef<HTMLDivElement>(null);

  const triggerToast = useCallback((msg: string) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToastMessage(msg);
    toastTimeoutRef.current = setTimeout(() => {
      setToastMessage(null);
      toastTimeoutRef.current = null;
    }, 3800);
  }, []);

  // Hash routing
  const parseRouteFromHash = useCallback(() => {
    const hash = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
    if (!hash) return;

    if (hash === 'applications' || hash === 'interviews' || hash === 'offers' || hash === 'rejections' || hash === 'autopsy') {
      setActiveTab('progress');
      setProgressSubTab(hash === 'autopsy' ? 'rejections' : (hash as ProgressSubTab));
      return;
    }
    if (hash === 'scanner' || hash === 'agent') {
      setActiveTab('agent');
      return;
    }
    if (hash === 'practice') {
      setActiveTab('practice');
      return;
    }

    const [mainRoute, subParam] = hash.split('/');
    if (['agent', 'opportunities', 'practice', 'companies', 'prepare', 'progress'].includes(mainRoute)) {
      setActiveTab(mainRoute as NavTab);
    }
    if (mainRoute === 'progress' && subParam && ['dashboard', 'applications', 'interviews', 'offers', 'rejections'].includes(subParam)) {
      setProgressSubTab(subParam as ProgressSubTab);
    }
  }, []);

  useEffect(() => {
    parseRouteFromHash();
    window.addEventListener('hashchange', parseRouteFromHash);
    window.addEventListener('popstate', parseRouteFromHash);
    return () => {
      window.removeEventListener('hashchange', parseRouteFromHash);
      window.removeEventListener('popstate', parseRouteFromHash);
    };
  }, [parseRouteFromHash]);

  const handleNavigate = (tab: NavTab, subTab?: ProgressSubTab, practiceTopic?: PracticeTopic) => {
    if (practiceTopic) setSelectedPracticeTopic(practiceTopic);
    setActiveTab(tab);
    if (tab === 'progress' && subTab) {
      setProgressSubTab(subTab);
      window.location.hash = `#/${tab}/${subTab}`;
    } else {
      window.location.hash = `#/${tab}`;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Persist helpers
  const persistOpportunities = (next: Opportunity[]) => {
    setRawOpportunities(next);
    safeWriteJSON(STORAGE_KEYS.OPPORTUNITIES, next);
  };
  const persistApplications = (updater: (prev: ApplicationRecord[]) => ApplicationRecord[]) => {
    setApplications((prev) => {
      const next = updater(prev);
      safeWriteJSON(STORAGE_KEYS.APPLICATIONS, next);
      return next;
    });
  };
  const persistGoals = (next: DailyGoal[]) => {
    setDailyGoals(next);
    safeWriteJSON(STORAGE_KEYS.DAILY_GOALS, next);
  };

  // Dynamically evaluate eligibility across ALL opportunities using centralized single source of truth
  const opportunities = useMemo(() => {
    return rawOpportunities.map((opp) => {
      const evalResult = evaluateEligibility(opp.eligibility, student);
      const matchedApp = applications.find(
        (a) =>
          (a.opportunityId && a.opportunityId === opp.id) ||
          (a.company.trim().toLowerCase() === opp.company.trim().toLowerCase() &&
            a.role.trim().toLowerCase() === opp.role.trim().toLowerCase())
      );

      return {
        ...opp,
        matchScore: evalResult.matchScore,
        applied: matchedApp?.status === 'Applied' || matchedApp?.status === 'Assessment Scheduled' || matchedApp?.status === 'Interview' || matchedApp?.status === 'Selected',
        applicationStatus: matchedApp?.status,
        eligibility: {
          ...opp.eligibility,
          status: evalResult.status,
          reasons: evalResult.reasons,
          metCriteria: evalResult.metCriteria,
          missingFields: evalResult.missingFields,
          userCgpa: student.cgpa,
          userBranch: student.branch,
          hasActiveBacklogs: student.activeBacklogs > 0,
        },
      };
    });
  }, [rawOpportunities, student, applications]);

  const eligibleCount = useMemo(
    () => opportunities.filter((o) => o.eligibility.status === 'eligible').length,
    [opportunities]
  );

  const streakDays = useMemo(() => computeStudyStreak(practiceHistory), [practiceHistory]);

  // Toggle daily goal completion (AND sync into activePlan so replanning preserves completed work!)
  const handleToggleGoal = (id: string) => {
    setDailyGoals((prev) => {
      let nextCompletedVal = false;
      const updated = prev.map((g) => {
        if (g.id === id) {
          const nextCompleted = !g.completed;
          nextCompletedVal = nextCompleted;
          return {
            ...g,
            completed: nextCompleted,
            current: nextCompleted ? g.target : Math.max(0, g.target - 1),
            status: nextCompleted ? ('completed' as const) : ('active' as const),
          };
        }
        return g;
      });
      safeWriteJSON(STORAGE_KEYS.DAILY_GOALS, updated);

      // Sync completion state into activePlan.days so deadline replans preserve completed tasks
      setActivePlan((prevPlan) => {
        if (!prevPlan) return prevPlan;
        const nextPlan: PreparationPlan = {
          ...prevPlan,
          updatedAt: new Date().toISOString(),
          days: prevPlan.days.map((day) => ({
            ...day,
            tasks: day.tasks.map((t) =>
              t.id === id
                ? {
                    ...t,
                    completed: nextCompletedVal,
                    current: nextCompletedVal ? t.target : Math.max(0, t.target - 1),
                    status: nextCompletedVal ? ('completed' as const) : ('active' as const),
                  }
                : t
            ),
          })),
        };
        safeWriteJSON(STORAGE_KEYS.PREP_PLAN, nextPlan);
        return nextPlan;
      });

      return updated;
    });
  };

  // Complete onboarding
  const handleCompleteOnboarding = (updatedProfile: StudentProfile) => {
    setStudent(updatedProfile);
    safeWriteJSON(STORAGE_KEYS.STUDENT_PROFILE, updatedProfile);
    try {
      localStorage.setItem(STORAGE_KEYS.ONBOARDED, 'true');
    } catch {
      // ignore
    }
    setIsOnboardingOpen(false);
    triggerToast(`Welcome ${updatedProfile.name.split(' ')[0]}! Cutoffs recalculated for ${updatedProfile.branch}.`);
  };

  /**
   * PHASE 1 FIX — APPLICATION TRACKING
   * Opening an external portal marks status as "Application Opened" (NEVER "Applied"!).
   * Adds a confirmation prompt to Approval Center so student explicitly confirms submission.
   * Prevents duplicates using (opportunityId | company + role).
   */
  const handleApplyOpportunity = (opp: Opportunity) => {
    const validUrl = isValidExternalUrl(opp.applyUrl) ? opp.applyUrl : undefined;
    if (!validUrl) {
      triggerToast(`No verified application URL is specified for ${opp.company}. Verify with your TPO notice.`);
      return;
    }

    if (typeof window !== 'undefined') {
      window.open(validUrl, '_blank', 'noopener,noreferrer');
    }

    const todayFormatted = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    persistApplications((prev) => {
      const existingIdx = findDuplicateApplicationIndex(prev, {
        company: opp.company,
        role: opp.role,
        opportunityId: opp.id,
      });

      if (existingIdx >= 0) {
        const existing = prev[existingIdx];
        // Never downgrade a confirmed/advanced application back to "Application Opened"
        if (['Applied', 'Assessment Scheduled', 'Interview', 'Selected', 'Rejected'].includes(existing.status)) {
          return prev;
        }
        const copy = [...prev];
        copy[existingIdx] = {
          ...existing,
          status: 'Application Opened',
          openedAt: new Date().toISOString(),
          applicationUrl: validUrl,
          currentStage: getDefaultStageForStatus('Application Opened'),
          nextStep: 'Confirm submission in Approval Center or Progress once you finish the portal form.',
        };
        return copy;
      }

      const newApp: ApplicationRecord = {
        id: `app-${opp.id}-${Date.now()}`,
        opportunityId: opp.id,
        company: opp.company,
        role: opp.role,
        ctc: opp.ctc,
        location: opp.location,
        appliedDate: todayFormatted,
        openedAt: new Date().toISOString(),
        status: 'Application Opened',
        applicationUrl: validUrl,
        currentStage: getDefaultStageForStatus('Application Opened'),
        nextStep: 'Confirm submission after completing the external application form.',
      };
      return [newApp, ...prev];
    });

    // Queue explicit confirmation prompt (deduplicated)
    setPendingApprovals((prev) => {
      const alreadyPending = prev.some(
        (p) =>
          p.status === 'pending' &&
          p.actionType === 'confirm_application_submitted' &&
          (p.payload as { opportunityId?: string })?.opportunityId === opp.id
      );
      if (alreadyPending) return prev;
      const apr: PendingApproval = {
        id: `apr-app-${Date.now()}`,
        createdAt: new Date().toISOString(),
        actionType: 'confirm_application_submitted',
        title: `Did you submit your ${opp.company} application?`,
        description: `External portal opened for ${opp.role}. Approve ONLY after you actually submitted the application form to mark it as Applied.`,
        payload: { opportunityId: opp.id, company: opp.company, role: opp.role },
        status: 'pending',
      };
      const next = [apr, ...prev];
      safeWriteJSON(STORAGE_KEYS.PENDING_APPROVALS, next);
      return next;
    });

    triggerToast(`Opened ${opp.company} portal. Marked as "Application Opened" — confirm submission after applying.`);
  };

  // Explicit student confirmation toggle for Applied status
  const handleToggleApplied = (oppId: string) => {
    const targetOpp = opportunities.find((o) => o.id === oppId);
    if (!targetOpp) return;

    const nextConfirmed = !targetOpp.applied;
    persistApplications((prev) => {
      const idx = findDuplicateApplicationIndex(prev, {
        company: targetOpp.company,
        role: targetOpp.role,
        opportunityId: targetOpp.id,
      });

      if (nextConfirmed) {
        const entry: ApplicationRecord = {
          id: idx >= 0 ? prev[idx].id : `app-${targetOpp.id}-${Date.now()}`,
          opportunityId: targetOpp.id,
          company: targetOpp.company,
          role: targetOpp.role,
          ctc: targetOpp.ctc,
          location: targetOpp.location,
          appliedDate: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
          confirmedAt: new Date().toISOString(),
          status: 'Applied',
          verificationSource: 'student_confirmed',
          applicationUrl: targetOpp.applyUrl,
          currentStage: getDefaultStageForStatus('Applied'),
          nextStep: 'Awaiting shortlist response from recruiter or placement cell.',
        };
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], ...entry };
          return copy;
        }
        return [entry, ...prev];
      } else {
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = {
            ...copy[idx],
            status: 'Saved',
            currentStage: getDefaultStageForStatus('Saved'),
            confirmedAt: undefined,
          };
          return copy;
        }
        return prev;
      }
    });

    triggerToast(
      nextConfirmed
        ? `Confirmed! ${targetOpp.company} marked as Applied.`
        : `Changed ${targetOpp.company} back to Saved.`
    );
  };

  // Agent callbacks
  const handleOpportunitySaved = (opp: Opportunity, isRevision: boolean) => {
    setRawOpportunities((prev) => {
      const next = isRevision
        ? prev.map((o) => (o.id === opp.id ? opp : o))
        : [opp, ...prev.filter((o) => o.id !== opp.id)];
      safeWriteJSON(STORAGE_KEYS.OPPORTUNITIES, next);
      return next;
    });
  };

  const handlePlanUpdated = (plan: PreparationPlan, tasks: DailyGoal[]) => {
    setActivePlan(plan);
    safeWriteJSON(STORAGE_KEYS.PREP_PLAN, plan);
    if (tasks.length > 0) {
      persistGoals(tasks);
    }
  };

  const handleRemindersUpdated = (nextReminders: ScheduledReminder[]) => {
    setReminders(nextReminders);
    safeWriteJSON(STORAGE_KEYS.REMINDERS, nextReminders);
  };

  const handleAddActivities = (events: AgentActivityEvent[]) => {
    setAgentActivities((prev) => {
      const next = [...events, ...prev].slice(0, 80);
      safeWriteJSON(STORAGE_KEYS.AGENT_ACTIVITY, next);
      return next;
    });
  };

  const handleUpdateMemory = (items: AgentMemoryItem[]) => {
    setAgentMemory(items);
    safeWriteJSON(STORAGE_KEYS.AGENT_MEMORY, items);
  };

  const handleAddApproval = (approval: PendingApproval) => {
    setPendingApprovals((prev) => {
      const next = [approval, ...prev];
      safeWriteJSON(STORAGE_KEYS.PENDING_APPROVALS, next);
      return next;
    });
  };

  const handleResolveApproval = (id: string, approved: boolean) => {
    const target = pendingApprovals.find((a) => a.id === id);
    const next = pendingApprovals.map((a) =>
      a.id === id ? { ...a, status: approved ? ('approved' as const) : ('rejected' as const) } : a
    );
    setPendingApprovals(next);
    safeWriteJSON(STORAGE_KEYS.PENDING_APPROVALS, next);

    if (target && approved && target.actionType === 'confirm_application_submitted') {
      const payload = target.payload as { opportunityId?: string; company?: string };
      if (payload.opportunityId) {
        const opp = opportunities.find((o) => o.id === payload.opportunityId);
        if (opp && !opp.applied) {
          handleToggleApplied(opp.id);
        }
      }
      triggerToast(`Confirmed submission for ${payload.company || 'application'}.`);
    } else if (target && approved && target.actionType === 'confirm_uncertain_notice') {
      const draft = target.payload as {
        company?: string | null;
        role?: string | null;
        ctc?: string | null;
        location?: string | null;
        minCgpa?: number | null;
        allowedBranches?: string[];
        maxActiveBacklogs?: number | null;
        requiredSkills?: string[];
        rounds?: string[];
        description?: string | null;
        applicationDeadline?: string | null;
        assessmentDate?: string | null;
        noticeHash?: string;
        rawText?: string;
      };
      if (draft?.company) {
        const newOpp: Opportunity = {
          id: `opp-reviewed-${Date.now()}`,
          company: draft.company,
          role: draft.role || 'Not specified',
          type: 'Full-time',
          ctc: draft.ctc || 'Not specified',
          location: draft.location || 'Not specified',
          deadline: draft.applicationDeadline ? `Deadline: ${draft.applicationDeadline}` : draft.assessmentDate ? `Assessment: ${draft.assessmentDate}` : 'Needs verification',
          deadlineDate: draft.applicationDeadline || undefined,
          assessmentDate: draft.assessmentDate || undefined,
          deadlineDays: null,
          matchScore: 65,
          eligibility: {
            status: 'needs_verification',
            reasons: ['Saved after student review — verify missing criteria with TPO.'],
            minCgpa: draft.minCgpa ?? null,
            userCgpa: student.cgpa,
            allowedBranches: draft.allowedBranches || [],
            userBranch: student.branch,
            backlogsAllowed: draft.maxActiveBacklogs !== null && draft.maxActiveBacklogs !== undefined ? draft.maxActiveBacklogs > 0 : null,
            maxActiveBacklogs: draft.maxActiveBacklogs ?? null,
            hasActiveBacklogs: student.activeBacklogs > 0,
          },
          skills: draft.requiredSkills || [],
          rounds: draft.rounds || [],
          description: draft.description || 'Reviewed incomplete notice.',
          noticeHash: draft.noticeHash,
          noticeRawText: draft.rawText,
          source: 'Parsed Circular',
          version: 1,
          versionHistory: [],
        };
        handleOpportunitySaved(newOpp, false);
        triggerToast(`Saved ${newOpp.company} as "Needs Verification".`);
      } else {
        triggerToast('Approved notice review, but no company name was present to save.');
      }
    } else if (target) {
      triggerToast(approved ? `Approved: ${target.title}` : `Dismissed: ${target.title}`);
    }
    setAgentStatus('ready');
  };

  // Phase 4: Practice completion feeds back into skill scores & memory
  const handlePracticeCompleted = (entry: PracticeHistoryEntry) => {
    setPracticeHistory((prev) => {
      const nextHistory = [entry, ...prev].slice(0, 50);
      safeWriteJSON(STORAGE_KEYS.PRACTICE_HISTORY, nextHistory);
      setSkillScores((prevScores) => {
        const updatedScores = computeSkillScoresFromHistory(nextHistory, prevScores);
        safeWriteJSON(STORAGE_KEYS.SKILL_SCORES, updatedScores);
        return updatedScores;
      });
      return nextHistory;
    });
    handleAddActivities([
      {
        id: `prac-act-${Date.now()}`,
        timestamp: new Date().toISOString(),
        toolName: 'getPracticeHistory',
        label: `Recorded quiz result: ${entry.topic} (${entry.accuracy}%)`,
        status: 'success',
        explanation:
          entry.weakTopics.length > 0
            ? `Updated skill profile. Weak areas detected: ${entry.weakTopics.map((w) => w.topic).join(', ')}.`
            : `Updated skill profile. Strong accuracy on ${entry.topic}.`,
        source: 'deterministic',
      },
    ]);
    triggerToast(`Quiz saved (${entry.accuracy}%). Skill profile updated for adaptive planning.`);
  };

  // Phase 11: 1-Click NovaTech Demo Student Profile
  const handleLoadDemoProfile = () => {
    const demoStudent: StudentProfile = {
      name: 'Aman',
      email: 'aman.demo@nexora.local',
      college: 'Sample Demo Institute',
      degree: 'B.Tech',
      branch: 'Computer Science & Engineering',
      graduationYear: 2026,
      cgpa: 7.8,
      activeBacklogs: 0,
      skills: ['DSA', 'SQL', 'OOP', 'Python'],
      resumeFileName: 'Aman_CSE_Demo_Resume.pdf',
      targetRole: 'Software Engineer',
      dailyStudyHours: 3,
      availableDocuments: ['Updated Resume'],
    };
    const demoSkills: SkillScores = {
      DSA: 45,
      DBMS: 80,
      'Operating Systems': 70,
      Aptitude: 60,
      SQL: 72,
      OOP: 62,
    };
    setStudent(demoStudent);
    setSkillScores(demoSkills);
    safeWriteJSON(STORAGE_KEYS.STUDENT_PROFILE, demoStudent);
    safeWriteJSON(STORAGE_KEYS.SKILL_SCORES, demoSkills);
    // Align initial daily goals with Aman's actual weak areas (DSA 45%, Aptitude 60%, OOP 62%)
    const demoGoals: DailyGoal[] = [
      {
        id: 'demo-goal-dsa',
        icon: '🧠',
        title: 'Strengthen DSA Weakness',
        subtitle: 'Current baseline: 45% — highest priority for Software Engineer roles',
        current: 0,
        target: 10,
        unit: 'MCQs',
        completed: false,
        targetTab: 'practice',
        practiceTopic: 'DSA',
        priority: 'Critical',
        estimatedMinutes: 75,
        reason: 'DSA (45%) is Aman’s lowest skill score.',
      },
      {
        id: 'demo-goal-apt',
        icon: '⚡',
        title: 'Timed Aptitude Speed Drill',
        subtitle: 'Current baseline: 60% — build OA pacing',
        current: 0,
        target: 5,
        unit: 'MCQs',
        completed: false,
        targetTab: 'practice',
        practiceTopic: 'Aptitude',
        priority: 'High',
        estimatedMinutes: 45,
        reason: 'Aptitude (60%) needs reinforcement for online assessments.',
      },
      {
        id: 'demo-goal-oop',
        icon: '🏗️',
        title: 'OOP Fundamentals Check',
        subtitle: 'Current baseline: 62% — core interview concept',
        current: 0,
        target: 5,
        unit: 'MCQs',
        completed: false,
        targetTab: 'practice',
        practiceTopic: 'OOP',
        priority: 'Medium',
        estimatedMinutes: 45,
        reason: 'OOP (62%) supports machine coding & technical rounds.',
      },
    ];
    persistGoals(demoGoals);
    triggerToast('Loaded NovaTech demo profile: Aman (CSE, 7.8 CGPA, 0 backlogs, 3h/day, DSA 45%, DBMS 80%, OS 70%, Aptitude 60%).');
  };

  const handlePrepareOpportunity = (opp: Opportunity) => {
    setGrillTargetOpportunity(opp);
    handleNavigate('prepare');
  };

  const handlePrepareForCompany = (companyName: string) => {
    const matched =
      opportunities.find((o) => o.company.toLowerCase().includes(companyName.toLowerCase())) ||
      opportunities[0];
    setGrillTargetOpportunity(matched);
    handleNavigate('prepare');
  };

  const handleScrollToFeed = () => {
    setActiveTab('opportunities');
    window.location.hash = '#/opportunities';
    feedRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleGoToCompanies = () => handleNavigate('companies');

  return (
    <div className="min-h-screen bg-[#F8F9FC] text-[#111827] flex flex-col relative selection:bg-[#F1EEFF] selection:text-[#5B3DE0]">
      <CursorGlow />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 bg-[#111827] text-white border border-[#1F2937] px-4 py-3 rounded-xl shadow-lg flex items-center gap-2.5 text-[13px] font-medium nexora-toast-enter max-w-md"
        >
          <CheckCircle2 className="w-4 h-4 text-[#10b981] shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      <Navbar
        activeTab={activeTab}
        onSelectTab={(tab) => handleNavigate(tab)}
        onOpenProfile={() => setIsProfileOpen(true)}
        student={student}
      />

      <main className="flex-1 relative z-0">
        {activeTab === 'agent' && (
          <div key="tab-agent">
            <CommandCenter
              student={student}
              opportunities={opportunities}
              applications={applications}
              practiceHistory={practiceHistory}
              skillScores={skillScores}
              dailyGoals={dailyGoals}
              activePlan={activePlan}
              reminders={reminders}
              rejections={rejections}
              activities={agentActivities}
              memory={agentMemory}
              pendingApprovals={pendingApprovals}
              localAiStatus={localAiStatus}
              dexieReady={dexieReady}
              agentStatus={agentStatus}
              onSetAgentStatus={setAgentStatus}
              onOpportunitySaved={handleOpportunitySaved}
              onPlanUpdated={handlePlanUpdated}
              onRemindersUpdated={handleRemindersUpdated}
              onAddActivities={handleAddActivities}
              onToggleGoal={handleToggleGoal}
              onUpdateMemory={handleUpdateMemory}
              onAddApproval={handleAddApproval}
              onResolveApproval={handleResolveApproval}
              onLoadDemoProfile={handleLoadDemoProfile}
              onNavigate={handleNavigate}
              onToast={triggerToast}
            />
          </div>
        )}

        {activeTab === 'opportunities' && (
          <div key="tab-opportunities">
            <HeroSection
              student={student}
              onLaunchAgent={() => handleNavigate('agent')}
              onFindMatches={handleScrollToFeed}
              onSearchCompanies={handleGoToCompanies}
              onAnalyzeNotice={() => handleNavigate('agent')}
              onSelectSampleOpportunity={() => {
                const sampleOpp = opportunities.find((o) => o.company.toLowerCase().includes('microsoft')) || opportunities[0];
                setSelectedOpportunityModal(sampleOpp);
              }}
              onPrepareSample={() => handleNavigate('agent')}
              eligibleCount={eligibleCount}
              totalCount={opportunities.length}
            />

            <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10">
              <TodaysPlacement
                goals={dailyGoals}
                streakDays={streakDays}
                planSummary={activePlan?.reason}
                onToggleGoal={handleToggleGoal}
                onNavigate={(tab, subTab, topic) => handleNavigate(tab, subTab, topic)}
                onResetGoals={() => {
                  persistGoals(initialDailyGoals);
                  triggerToast('Daily placement goals reset for a new productive day!');
                }}
              />
            </div>

            <JourneyFlow onNavigate={(tab, subTab) => handleNavigate(tab, subTab)} />

            <div ref={feedRef}>
              <OpportunityFeed
                opportunities={opportunities}
                onSelectOpportunity={(opp) => setSelectedOpportunityModal(opp)}
                onPrepareOpportunity={handlePrepareOpportunity}
                onApplyOpportunity={handleApplyOpportunity}
                onSearchCompanies={handleGoToCompanies}
              />
            </div>
          </div>
        )}

        {activeTab === 'practice' && (
          <div key="tab-practice">
            <PracticeSection
              initialTopic={selectedPracticeTopic}
              onNavigateToCompany={handleGoToCompanies}
              onPracticeCompleted={handlePracticeCompleted}
            />
          </div>
        )}

        {activeTab === 'companies' && (
          <div key="tab-companies">
            <CompanySearchPage
              student={student}
              onPrepareRole={handlePrepareOpportunity}
              onSelectRoleModal={(opp) => setSelectedOpportunityModal(opp)}
              onApplyRole={handleApplyOpportunity}
              onFixGap={(topic) => {
                setSelectedPracticeTopic(topic);
                handleNavigate('practice', undefined, topic);
              }}
            />
          </div>
        )}

        {activeTab === 'prepare' && (
          <div key="tab-prepare">
            <ResumeGrill
              opportunities={opportunities}
              selectedOpportunity={grillTargetOpportunity}
              onSelectOpportunity={(opp) => setGrillTargetOpportunity(opp)}
              student={student}
              onNavigateProgress={(subtab) => handleNavigate('progress', subtab)}
              onToast={triggerToast}
            />
          </div>
        )}

        {activeTab === 'progress' && (
          <div key="tab-progress">
            <ProgressPage
              onPrepareForCompany={handlePrepareForCompany}
              initialSubTab={progressSubTab}
              onSubTabChange={(sub) => {
                setProgressSubTab(sub);
                window.location.hash = `#/progress/${sub}`;
              }}
              applications={applications}
              onUpdateApplications={setApplications}
              rejections={rejections}
              onUpdateRejections={setRejections}
              practiceHistory={practiceHistory}
              opportunities={opportunities}
              onStartTopicPractice={(topic) => handleNavigate('practice', undefined, topic)}
            />
          </div>
        )}
      </main>

      <OnboardingModal
        isOpen={isOnboardingOpen}
        initialProfile={student}
        onComplete={handleCompleteOnboarding}
        onClose={() => {
          setIsOnboardingOpen(false);
          try {
            localStorage.setItem(STORAGE_KEYS.ONBOARDED, 'true');
          } catch {
            // ignore
          }
        }}
      />

      <OpportunityModal
        opportunity={selectedOpportunityModal}
        student={student}
        onClose={() => setSelectedOpportunityModal(null)}
        onPrepare={handlePrepareOpportunity}
        onToggleApplied={handleToggleApplied}
        onApply={handleApplyOpportunity}
        onFixGap={(topic) => {
          setSelectedOpportunityModal(null);
          setSelectedPracticeTopic(topic);
          handleNavigate('practice', undefined, topic);
        }}
      />

      <StudentProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        student={student}
        onUpdateStudent={(updated) => {
          setStudent(updated);
          safeWriteJSON(STORAGE_KEYS.STUDENT_PROFILE, updated);
          triggerToast(`Profile updated: ${updated.cgpa} CGPA (${updated.branch}). All cutoffs recalculated!`);
        }}
      />

      <Footer onSelectTab={(tab, subTab) => handleNavigate(tab, subTab)} />
    </div>
  );
}

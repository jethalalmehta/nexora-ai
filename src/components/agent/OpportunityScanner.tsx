import React, { useState, useRef } from 'react';
import {
  FileText,
  Upload,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  RefreshCw,
  ShieldCheck,
  Calendar,
  ArrowRight,
  Cpu,
} from 'lucide-react';
import {
  AgentActivityEvent,
  DailyGoal,
  LocalAiStatus,
  Opportunity,
  ParsedNoticeDraft,
  PendingApproval,
  PreparationPlan,
  ScheduledReminder,
  SkillScores,
  StudentProfile,
} from '../../types';
import {
  buildOpportunityVersionSnapshot,
  daysUntilISO,
  detectDuplicateOrRevision,
  DuplicateCheckResult,
  getNovaTechSampleCirculars,
  parseNoticeDeterministic,
} from '../../utils/noticeParser';
import { evaluateEligibility } from '../../utils/eligibility';
import {
  analyzeSkillGapsDeterministic,
  generatePreparationPlanDeterministic,
} from '../../utils/adaptivePlanner';
import { detectCalendarConflicts } from '../../utils/calendarIcs';
import { extractTextFromDocument } from '../../utils/documentProcessor';
import { localAiService } from '../../services/localAiService';

interface OpportunityScannerProps {
  student: StudentProfile;
  opportunities: Opportunity[];
  skillScores: SkillScores;
  activePlan: PreparationPlan | null;
  reminders: ScheduledReminder[];
  localAiStatus: LocalAiStatus;
  onOpportunitySaved: (opp: Opportunity, isRevision: boolean) => void;
  onPlanUpdated: (plan: PreparationPlan, tasks: DailyGoal[]) => void;
  onRemindersUpdated: (reminders: ScheduledReminder[]) => void;
  onAddActivities: (events: AgentActivityEvent[]) => void;
  onAddApproval: (approval: PendingApproval) => void;
  onSetAgentStatus: (status: 'ready' | 'analyzing' | 'planning' | 'executing' | 'waiting_for_approval' | 'completed' | 'failed') => void;
  onToast: (msg: string) => void;
}

export const OpportunityScanner: React.FC<OpportunityScannerProps> = ({
  student,
  opportunities,
  skillScores,
  activePlan,
  reminders,
  localAiStatus,
  onOpportunitySaved,
  onPlanUpdated,
  onRemindersUpdated,
  onAddActivities,
  onAddApproval,
  onSetAgentStatus,
  onToast,
}) => {
  const [rawText, setRawText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [docProgress, setDocProgress] = useState<{ pct: number; label: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [draft, setDraft] = useState<ParsedNoticeDraft | null>(null);
  const [dupResult, setDupResult] = useState<DuplicateCheckResult | null>(null);
  const [scanSummary, setScanSummary] = useState<string[]>([]);
  const [extractionSourceLabel, setExtractionSourceLabel] = useState<string>('Rule-Based Parser');
  const [localAiNote, setLocalAiNote] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const sampleCirculars = getNovaTechSampleCirculars();

  const downloadSampleFile = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const makeEvt = (
    toolName: string,
    label: string,
    status: AgentActivityEvent['status'],
    explanation: string,
    result?: unknown,
    source: 'gemini' | 'deterministic' = 'deterministic'
  ): AgentActivityEvent => ({
    id: `scan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    toolName,
    label,
    status,
    explanation,
    result,
    source,
    durationMs: 0,
  });

  const executePipelineFromDraft = (parsed: ParsedNoticeDraft, sourceLabel: string, isSample: boolean) => {
    const events: AgentActivityEvent[] = [];
    const summary: string[] = [];

    events.push(
      makeEvt(
        'extractPlacementNotice',
        `Placement notice extracted (${parsed.company || 'Unidentified company'})`,
        'success',
        `Processed locally in your browser via ${sourceLabel} — zero external API calls.`,
        parsed,
        'deterministic'
      )
    );

    const dup = detectDuplicateOrRevision(parsed, opportunities);
    setDupResult(dup);

    if (dup.kind === 'exact_duplicate' && dup.existingOpportunity) {
      events.push(
        makeEvt(
          'saveAgentActivity',
          `Duplicate notice detected for ${dup.existingOpportunity.company}`,
          'skipped',
          'Identical notice hash / unchanged fields. Prevented duplicate opportunity, tasks, and reminders.',
          { existingId: dup.existingOpportunity.id },
          'deterministic'
        )
      );
      summary.push(`Duplicate notice detected for ${dup.existingOpportunity.company} — no duplicate opportunity, tasks, or reminders were created.`);
      setScanSummary(summary);
      onAddActivities(events);
      onSetAgentStatus('completed');
      onToast(`Duplicate notice ignored for ${dup.existingOpportunity.company}.`);
      return;
    }

    if (!parsed.company || parsed.minCgpa === null || parsed.allowedBranches.length === 0) {
      onAddApproval({
        id: `apr-uncertain-${Date.now()}`,
        createdAt: new Date().toISOString(),
        actionType: 'confirm_uncertain_notice',
        title: `Review incomplete notice (${parsed.company || 'Unknown company'})`,
        description: `Missing or uncertain fields: ${parsed.uncertainFields.join(', ') || 'company/eligibility criteria'}. Review before saving dependent tasks.`,
        payload: parsed,
        status: 'pending',
      });
      events.push(
        makeEvt(
          'evaluateEligibility',
          'Eligibility marked Needs Verification',
          'success',
          'Missing eligibility details in notice. Requested student review before saving dependent plan.',
          { missing: parsed.uncertainFields },
          'deterministic'
        )
      );
      summary.push('Some required eligibility fields are missing or uncertain — added to Approval Center for your review.');
      setScanSummary(summary);
      onAddActivities(events);
      onSetAgentStatus('waiting_for_approval');
      onToast('Notice needs your review — check uncertain fields in Approval Center.');
      return;
    }

    onSetAgentStatus('planning');

    const eligResult = evaluateEligibility(
      {
        minCgpa: parsed.minCgpa,
        allowedBranches: parsed.allowedBranches,
        maxActiveBacklogs: parsed.maxActiveBacklogs,
        graduationYear: parsed.graduationYear,
      },
      student
    );

    events.push(
      makeEvt(
        'getStudentProfile',
        'Student profile retrieved',
        'success',
        `${student.name} · ${student.branch} · ${student.cgpa} CGPA · ${student.activeBacklogs} active backlogs · ${student.dailyStudyHours || 3}h/day`,
        student,
        'deterministic'
      )
    );
    events.push(
      makeEvt(
        'evaluateEligibility',
        `Eligibility verified: ${eligResult.status.replace('_', ' ')}`,
        'success',
        eligResult.status === 'eligible'
          ? eligResult.metCriteria.join(' · ')
          : eligResult.reasons.join(' · '),
        eligResult,
        'deterministic'
      )
    );
    summary.push(`Eligibility: ${eligResult.status.replace('_', ' ').toUpperCase()} (${eligResult.metCriteria.length} met, ${eligResult.reasons.length} issue(s)).`);

    let targetOpp: Opportunity;
    const isRevision = dup.kind === 'revised_notice' && Boolean(dup.existingOpportunity);

    if (isRevision && dup.existingOpportunity) {
      const prev = dup.existingOpportunity;
      const versionSnap = buildOpportunityVersionSnapshot(
        prev,
        dup.changedFields,
        `Revised notice: ${dup.changedFields.map((c) => `${c.field} ${c.oldValue} → ${c.newValue}`).join('; ')}`
      );
      const nextDate = parsed.assessmentDate || prev.assessmentDate;
      const nextDeadline = parsed.applicationDeadline || prev.deadlineDate;
      targetOpp = {
        ...prev,
        assessmentDate: nextDate,
        deadlineDate: nextDeadline,
        deadline: nextDate
          ? `Assessment: ${nextDate}`
          : nextDeadline
          ? `Deadline: ${nextDeadline}`
          : prev.deadline,
        deadlineDays: daysUntilISO(nextDate || nextDeadline),
        interviewDate: parsed.interviewDate || prev.interviewDate,
        noticeHash: parsed.noticeHash,
        noticeRawText: parsed.rawText,
        version: (prev.version || 1) + 1,
        versionHistory: [...(prev.versionHistory || []), versionSnap],
        sourceExcerpts: { ...prev.sourceExcerpts, ...parsed.sourceExcerpts },
        matchScore: eligResult.matchScore,
        eligibility: {
          ...prev.eligibility,
          status: eligResult.status,
          reasons: eligResult.reasons,
          metCriteria: eligResult.metCriteria,
          missingFields: eligResult.missingFields,
          minCgpa: parsed.minCgpa,
          allowedBranches: parsed.allowedBranches,
          maxActiveBacklogs: parsed.maxActiveBacklogs,
          backlogsAllowed: parsed.maxActiveBacklogs !== null ? parsed.maxActiveBacklogs > 0 : prev.eligibility.backlogsAllowed,
          userCgpa: student.cgpa,
          userBranch: student.branch,
          hasActiveBacklogs: student.activeBacklogs > 0,
        },
        updatedAt: new Date().toISOString(),
      };
      summary.push(`Revised notice (v${targetOpp.version}) detected: ${dup.changedFields.map((c) => `${c.field} changed from ${c.oldValue} to ${c.newValue}`).join('; ')}.`);
    } else {
      const targetDate = parsed.assessmentDate || parsed.applicationDeadline;
      targetOpp = {
        id: `opp-scan-${parsed.company.toLowerCase().replace(/[^a-z0-9]/g, '')}-${Date.now()}`,
        company: parsed.company,
        role: parsed.role || 'Not specified',
        type: 'Full-time',
        ctc: parsed.ctc || 'Not specified',
        location: parsed.location || 'Not specified',
        deadline: parsed.applicationDeadline
          ? `Deadline: ${parsed.applicationDeadline}`
          : parsed.assessmentDate
          ? `Assessment: ${parsed.assessmentDate}`
          : 'Not specified',
        deadlineDate: parsed.applicationDeadline || undefined,
        assessmentDate: parsed.assessmentDate || undefined,
        interviewDate: parsed.interviewDate || undefined,
        deadlineDays: daysUntilISO(targetDate),
        matchScore: eligResult.matchScore,
        eligibility: {
          status: eligResult.status,
          reasons: eligResult.reasons,
          metCriteria: eligResult.metCriteria,
          missingFields: eligResult.missingFields,
          minCgpa: parsed.minCgpa,
          userCgpa: student.cgpa,
          allowedBranches: parsed.allowedBranches,
          userBranch: student.branch,
          backlogsAllowed: parsed.maxActiveBacklogs !== null ? parsed.maxActiveBacklogs > 0 : null,
          maxActiveBacklogs: parsed.maxActiveBacklogs,
          hasActiveBacklogs: student.activeBacklogs > 0,
          graduationYear: parsed.graduationYear,
          sourceExcerpts: parsed.sourceExcerpts,
        },
        skills: parsed.requiredSkills,
        rounds: parsed.rounds,
        requiredDocuments: parsed.requiredDocuments,
        description: parsed.description || 'Extracted from placement circular.',
        noticeRawText: parsed.rawText,
        noticeHash: parsed.noticeHash,
        applyUrl: parsed.applyUrl || undefined,
        source: isSample ? 'Sample Demo Notice' : 'Parsed Circular',
        isSample,
        version: 1,
        versionHistory: [],
        uncertainFields: parsed.uncertainFields,
        sourceExcerpts: parsed.sourceExcerpts,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      summary.push(`Saved new opportunity: ${targetOpp.company} — ${targetOpp.role}.`);
    }

    onOpportunitySaved(targetOpp, isRevision);

    const gaps = analyzeSkillGapsDeterministic(targetOpp, skillScores, student);
    const highGapCount = gaps.prioritized.filter((p) => p.priority === 'Critical' || p.priority === 'High').length;
    events.push(
      makeEvt(
        'analyzeSkillGaps',
        `${highGapCount} priority skill gap(s) identified`,
        'success',
        gaps.prioritized.map((p) => `${p.topic}: ${p.currentScore}% (${p.priority})`).join(' · '),
        gaps,
        'deterministic'
      )
    );
    if (gaps.missingDocuments.length > 0) {
      summary.push(`Missing documents to prepare: ${gaps.missingDocuments.join(', ')}.`);
    }

    const shouldReplacePlan = isRevision && activePlan && activePlan.company.toLowerCase() === targetOpp.company.toLowerCase();
    const newPlan = generatePreparationPlanDeterministic({
      opportunity: targetOpp,
      student,
      skillScores,
      existingPlan: shouldReplacePlan ? activePlan : null,
      generatedBy: 'deterministic',
    });
    const todayTasks = newPlan.days[0]?.tasks || [];

    events.push(
      makeEvt(
        isRevision ? 'updatePreparationPlan' : 'generatePreparationPlan',
        isRevision
          ? `Adaptive replan: ${newPlan.replanDiff?.previousDays ?? '?'}d → ${newPlan.totalDays}d`
          : `${newPlan.totalDays}-day preparation plan generated`,
        'success',
        newPlan.replanDiff?.explanation || newPlan.reason,
        newPlan,
        'deterministic'
      )
    );
    events.push(
      makeEvt(
        'createDailyTasks',
        `${todayTasks.length} daily practice task(s) created`,
        'success',
        `Capped at ${newPlan.dailyStudyMinutes} min/day (${student.dailyStudyHours || 3}h/day).`,
        todayTasks,
        'deterministic'
      )
    );
    onPlanUpdated(newPlan, todayTasks);
    summary.push(
      isRevision
        ? `Adaptive replan complete: replaced ${newPlan.replanDiff?.previousDays ?? '?'}-day plan with a focused ${newPlan.totalDays}-day revision sprint.`
        : `Generated ${newPlan.totalDays}-day preparation plan with ${todayTasks.length} tasks for today.`
    );

    const reminderDate = targetOpp.assessmentDate || targetOpp.deadlineDate;
    if (reminderDate) {
      const existingRemIdx = reminders.findIndex(
        (r) =>
          r.company.toLowerCase() === targetOpp.company.toLowerCase() &&
          r.eventType === (targetOpp.assessmentDate ? 'assessment' : 'deadline')
      );
      const conflicts = detectCalendarConflicts(reminderDate, reminders, targetOpp.id);
      let nextReminders: ScheduledReminder[];
      if (existingRemIdx >= 0) {
        const old = reminders[existingRemIdx];
        const updatedRem: ScheduledReminder = {
          ...old,
          startDate: reminderDate,
          title: `${targetOpp.company} ${targetOpp.assessmentDate ? 'Assessment' : 'Deadline'} (Updated v${targetOpp.version || 1})`,
          description: `Updated from ${old.startDate} to ${reminderDate}. ${targetOpp.role}.`,
          updatedAt: new Date().toISOString(),
          revisionCount: old.revisionCount + 1,
        };
        nextReminders = reminders.map((r, i) => (i === existingRemIdx ? updatedRem : r));
        events.push(
          makeEvt(
            'updateCalendarEvent',
            `Existing reminder updated (${old.startDate} → ${reminderDate})`,
            'success',
            `Updated existing reminder in IndexedDB instead of creating a duplicate.${conflicts.length ? ` Conflict: ${conflicts.length} other event(s) on ${reminderDate}.` : ''}`,
            updatedRem,
            'deterministic'
          )
        );
        summary.push(`Updated existing reminder date from ${old.startDate} to ${reminderDate} (no duplicate created).`);
      } else {
        const createdRem: ScheduledReminder = {
          id: `rem-${targetOpp.id}-${Date.now()}`,
          opportunityId: targetOpp.id,
          company: targetOpp.company,
          title: `${targetOpp.company} ${targetOpp.assessmentDate ? 'Assessment' : 'Deadline'}`,
          eventType: targetOpp.assessmentDate ? 'assessment' : 'deadline',
          startDate: reminderDate,
          description: `${targetOpp.company} — ${targetOpp.role}. Prep focus: ${newPlan.prioritizedTopics.slice(0, 2).map((p) => p.topic).join(', ')}.`,
          provider: 'local',
          updatedAt: new Date().toISOString(),
          revisionCount: 0,
        };
        nextReminders = [createdRem, ...reminders];
        events.push(
          makeEvt(
            'scheduleCalendarEvent',
            `Reminder scheduled for ${reminderDate}`,
            'success',
            `Saved to local calendar with .ics export ready.${conflicts.length ? ` Warning: ${conflicts.length} conflict(s) on this date.` : ''}`,
            createdRem,
            'deterministic'
          )
        );
        summary.push(`Scheduled reminder for ${targetOpp.company} on ${reminderDate} (.ics download ready).`);
      }
      onRemindersUpdated(nextReminders);
    }

    setScanSummary(summary);
    onAddActivities(events);
    onSetAgentStatus('completed');
    onToast(
      isRevision
        ? `Revised ${targetOpp.company} notice processed! Plan replanned to ${newPlan.totalDays} day(s).`
        : `${targetOpp.company} opportunity scanned, verified & planned!`
    );
  };

  const handleScan = async (overrideText?: string, isSample = false) => {
    let textToScan = overrideText !== undefined ? overrideText : rawText;
    if (!textToScan.trim() && !selectedFile) {
      setErrorMsg('Paste a placement notice or upload a PDF, screenshot image, or TXT file first.');
      return;
    }

    setErrorMsg(null);
    setScanSummary([]);
    setDupResult(null);
    setLocalAiNote(null);
    setIsScanning(true);
    onSetAgentStatus('analyzing');

    try {
      let methodLabel = 'Rule-Based Parser';

      // Real local in-browser PDF.js or Tesseract.js OCR extraction — ZERO API keys!
      if (selectedFile && !overrideText && !textToScan.trim()) {
        const extracted = await extractTextFromDocument(selectedFile, (pct, label) => {
          setDocProgress({ pct, label });
        });
        textToScan = extracted.text;
        setRawText(textToScan);
        methodLabel =
          extracted.method === 'pdfjs'
            ? `PDF.js (${extracted.pages || 1}p) + Rule-Based Parser`
            : extracted.method === 'tesseract_ocr'
            ? 'Tesseract.js OCR + Rule-Based Parser'
            : 'Plain Text + Rule-Based Parser';
        setDocProgress(null);

        if (!textToScan.trim()) {
          setErrorMsg('No readable text was detected in this document. Try a clearer image or paste the text.');
          onSetAgentStatus('failed');
          return;
        }
      }

      const localDraft = parseNoticeDeterministic(textToScan);
      setDraft(localDraft);
      setExtractionSourceLabel(methodLabel);

      // Optional on-device Local AI contextual summary (only if model is already loaded in Web Worker)
      if (localAiStatus.isLoaded) {
        const aiRes = await localAiService.generate(
          [
            {
              role: 'system',
              content:
                'Summarize the placement notice risk/urgency in 2 short sentences using ONLY the facts in the text. Never invent missing fields.',
            },
            {
              role: 'user',
              content: textToScan.slice(0, 1500),
            },
          ],
          110
        );
        if (aiRes.ok && aiRes.text) {
          setLocalAiNote(aiRes.text);
          setExtractionSourceLabel(`${methodLabel} + Local AI (${localAiStatus.device.toUpperCase()})`);
        }
      }

      executePipelineFromDraft(localDraft, methodLabel, isSample);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Local document scan failed';
      setErrorMsg(msg);
      setDocProgress(null);
      onSetAgentStatus('failed');
      onAddActivities([
        makeEvt('extractPlacementNotice', 'Document scan failed', 'error', msg),
      ]);
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <div className="bg-white border border-[#E8EAF0] rounded-2xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E8EAF0]">
        <div>
          <h2 className="text-[18px] font-semibold text-[#111827]">
            Notice scanner
          </h2>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            Local PDF.js, Tesseract.js OCR & rule-based extraction. Zero API keys.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => downloadSampleFile(sampleCirculars.circular1, 'NovaTech_Circular_1_Initial.txt')}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 text-[12px] font-medium bg-[#F8F9FC] hover:bg-[#F3F4F8] text-[#111827] border border-[#E8EAF0] rounded-lg transition-colors"
          >
            <Download className="w-3 h-3 text-[#64748B]" />
            <span>Sample 1</span>
          </button>
          <button
            type="button"
            onClick={() => downloadSampleFile(sampleCirculars.circular2, 'NovaTech_Circular_2_Revised.txt')}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 text-[12px] font-medium bg-[#F8F9FC] hover:bg-[#F3F4F8] text-[#111827] border border-[#E8EAF0] rounded-lg transition-colors"
          >
            <Download className="w-3 h-3 text-[#64748B]" />
            <span>Sample 2</span>
          </button>
        </div>
      </div>

      {/* Input Area */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="notice-raw-input" className="text-xs font-bold text-[#09090D] uppercase tracking-wider">
            Paste WhatsApp message, TPO email, or upload PDF / screenshot
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRawText(sampleCirculars.circular1);
                setSelectedFile(null);
              }}
              className="text-[11px] font-bold text-[#170065] bg-[#f1ebff] hover:bg-[#e5deff] px-2.5 py-1 rounded-md border border-[#d1c8ff]"
            >
              Load NovaTech Circular 1 (+5d)
            </button>
            <button
              type="button"
              onClick={() => {
                setRawText(sampleCirculars.circular2);
                setSelectedFile(null);
              }}
              className="text-[11px] font-bold text-[#855300] bg-[#fff0c2] hover:bg-[#fde68a] px-2.5 py-1 rounded-md border border-[#fcd34d]"
            >
              Load Revised Circular 2 (Tomorrow)
            </button>
          </div>
        </div>

        <textarea
          id="notice-raw-input"
          rows={6}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="Paste placement circular text here — or upload a PDF/screenshot below for local PDF.js / Tesseract.js OCR extraction..."
          className="w-full p-3.5 text-xs font-mono-code bg-[#fcf8ff] border border-[#c8c5cb] focus:border-[#7568D8] focus:ring-2 focus:ring-[#7568D8]/20 rounded-2xl outline-none transition-all resize-y"
        />

        {docProgress && (
          <div className="p-3 rounded-xl bg-[#f1ebff] border border-[#d1c8ff] space-y-1.5 text-xs">
            <div className="flex justify-between font-bold text-[#170065]">
              <span>{docProgress.label}</span>
              <span className="font-mono-code">{docProgress.pct}%</span>
            </div>
            <div className="h-2 bg-white rounded-full overflow-hidden">
              <div className="h-full bg-[#7568D8] transition-all duration-200" style={{ width: `${docProgress.pct}%` }} />
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                setSelectedFile(file);
                setRawText('');
                setErrorMsg(null);
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#1c1a28] bg-[#fcf8ff] hover:bg-[#f1ebff] border border-[#c8c5cb] rounded-xl transition-colors"
            >
              <Upload className="w-3.5 h-3.5 text-[#7568D8]" />
              <span className="max-w-[220px] truncate">{selectedFile ? selectedFile.name : 'Upload PDF / Screenshot / TXT'}</span>
            </button>
            {selectedFile && (
              <button
                type="button"
                onClick={() => {
                  setSelectedFile(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="text-xs text-[#93000a] hover:underline"
              >
                Remove
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={isScanning}
            onClick={() => handleScan(undefined, rawText.includes('[SAMPLE DEMO NOTICE'))}
            className="h-10 px-5 rounded-[10px] bg-[#6D4AFF] hover:bg-[#5B3DE0] disabled:opacity-50 text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
          >
            {isScanning ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>{isScanning ? 'Extracting...' : 'Scan & Run'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#ffdad6] border border-[#ba1a1a]/30 text-xs font-semibold text-[#93000a] flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {dupResult?.kind === 'exact_duplicate' && (
        <div className="p-4 rounded-2xl bg-[#f1ebff] border border-[#c8c0f7] text-xs text-[#170065] flex items-start gap-2.5">
          <Copy className="w-4 h-4 shrink-0 mt-0.5 text-[#7568D8]" />
          <div>
            <strong>Exact Duplicate Prevented:</strong> This notice matches existing opportunity <strong>{dupResult.existingOpportunity?.company} — {dupResult.existingOpportunity?.role}</strong>. Zero duplicate opportunities, tasks, or reminders were created.
          </div>
        </div>
      )}

      {dupResult?.kind === 'revised_notice' && dupResult.changedFields.length > 0 && (
        <div className="p-4 rounded-2xl bg-[#fff0c2]/70 border border-[#fcd34d] space-y-2">
          <div className="flex items-center gap-2 text-xs font-black text-[#855300]">
            <AlertTriangle className="w-4 h-4" />
            <span>Revised Notice Detected — Before vs. After Changes</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {dupResult.changedFields.map((ch, idx) => (
              <div key={idx} className="bg-white/90 border border-[#fde68a] rounded-xl p-2.5">
                <div className="font-bold text-[#09090D]">{ch.field}</div>
                <div className="font-mono-code text-[11px] mt-0.5">
                  <span className="line-through text-[#93000a]">{ch.oldValue}</span>
                  <span className="mx-1.5 text-[#78767b]">→</span>
                  <span className="font-bold text-[#065f46]">{ch.newValue}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {draft && (
        <div className="bg-[#F8F9FC] text-[#111827] rounded-xl p-5 border border-[#E8EAF0] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E8EAF0]">
            <span className="text-[13px] font-semibold text-[#111827]">
              Extracted fields
            </span>
            <span className="text-[12px] font-mono-code text-[#64748B]">
              {extractionSourceLabel}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3 text-[13px]">
            {[
              { label: 'Company', value: draft.company },
              { label: 'Role', value: draft.role },
              { label: 'CTC', value: draft.ctc },
              { label: 'Location', value: draft.location },
              { label: 'Min CGPA', value: draft.minCgpa !== null ? String(draft.minCgpa) : null },
              { label: 'Branches', value: draft.allowedBranches.length ? draft.allowedBranches.join(', ') : null },
              { label: 'Max Backlogs', value: draft.maxActiveBacklogs !== null ? String(draft.maxActiveBacklogs) : null },
              { label: 'Deadline', value: draft.applicationDeadline },
              { label: 'Assessment', value: draft.assessmentDate },
            ].map((item) => (
              <div key={item.label}>
                <div className="text-[11px] text-[#64748B]">{item.label}</div>
                <div className={`font-medium truncate ${item.value ? 'text-[#111827]' : 'text-[#94A3B8] italic'}`}>
                  {item.value || 'Not specified'}
                </div>
              </div>
            ))}
          </div>

          {localAiNote && (
            <div className="pt-3 border-t border-[#E8EAF0] text-[13px] text-[#111827]">
              <span className="text-[11px] font-medium text-[#6D4AFF] block mb-0.5">Local AI summary</span>
              {localAiNote}
            </div>
          )}

          {scanSummary.length > 0 && (
            <div className="pt-3 border-t border-[#E8EAF0] space-y-1 text-[13px] text-[#16845B]">
              {scanSummary.map((line, i) => (
                <div key={i} className="flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span className="text-[#111827]">{line}</span>
                </div>
              ))}
            </div>
          )}

          {Object.values(draft.sourceExcerpts || {}).some(Boolean) && (
            <details className="pt-2 border-t border-[#E8EAF0] text-[12px] text-[#64748B]">
              <summary className="cursor-pointer font-medium hover:text-[#111827]">Source excerpts</summary>
              <div className="mt-2 space-y-1 font-mono-code">
                {Object.entries(draft.sourceExcerpts).map(([k, v]) =>
                  v ? <div key={k}><span className="text-[#111827]">{k}:</span> "{v}"</div> : null
                )}
              </div>
            </details>
          )}
        </div>
      )}
    </div>
  );
};

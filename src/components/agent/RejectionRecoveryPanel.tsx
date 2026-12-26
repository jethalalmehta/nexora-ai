import React, { useState } from 'react';
import { HeartHandshake, Sparkles, AlertTriangle, CheckCircle2, ArrowRight, Info } from 'lucide-react';
import { Opportunity, PracticeHistoryEntry, PracticeTopic, RejectionRecord } from '../../types';
import { analyzeRejectionDeterministic } from '../../utils/rejectionAnalyzer';

interface RejectionRecoveryPanelProps {
  previousRejections: RejectionRecord[];
  practiceHistory: PracticeHistoryEntry[];
  opportunities: Opportunity[];
  onSaveRejection: (record: RejectionRecord) => void;
  onStartTopicPractice?: (topic: PracticeTopic) => void;
}

export const RejectionRecoveryPanel: React.FC<RejectionRecoveryPanelProps> = ({
  previousRejections,
  practiceHistory,
  opportunities,
  onSaveRejection,
  onStartTopicPractice,
}) => {
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('Software Engineer');
  const [stage, setStage] = useState<RejectionRecord['stage']>('Aptitude / Online Test');
  const [assessmentScore, setAssessmentScore] = useState('');
  const [questionsAttempted, setQuestionsAttempted] = useState('');
  const [interviewFeedback, setInterviewFeedback] = useState('');
  const [difficultTopics, setDifficultTopics] = useState('');
  const [personalObservations, setPersonalObservations] = useState('');
  const [rejectionEmail, setRejectionEmail] = useState('');
  const [result, setResult] = useState<RejectionRecord | null>(null);

  const handleAnalyze = (e: React.FormEvent) => {
    e.preventDefault();
    if (!company.trim()) return;
    const record = analyzeRejectionDeterministic({
      input: {
        company: company.trim(),
        role: role.trim(),
        stage,
        assessmentScore: assessmentScore.trim() || undefined,
        questionsAttempted: questionsAttempted.trim() || undefined,
        interviewFeedback: interviewFeedback.trim() || undefined,
        difficultTopics: difficultTopics
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        personalObservations: personalObservations.trim() || undefined,
        rejectionEmail: rejectionEmail.trim() || undefined,
      },
      previousRejections,
      practiceHistory,
      opportunities,
    });
    setResult(record);
    onSaveRejection(record);
  };

  return (
    <div className="bg-white border border-[#E8EAF0] rounded-2xl p-6 space-y-5">
      <div className="pb-3 border-b border-[#E8EAF0]">
        <h3 className="text-[18px] font-semibold text-[#111827]">Rejection recovery analysis</h3>
        <p className="text-[13px] text-[#64748B] mt-0.5">
          Separates confirmed feedback from possible explanations locally.
        </p>
      </div>

      <form onSubmit={handleAnalyze} className="space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            required
            type="text"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Company name (e.g. NovaTech)"
            className="p-2.5 bg-[#fcf8ff] border border-[#c8c5cb] rounded-xl"
          />
          <input
            type="text"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="Applied role"
            className="p-2.5 bg-[#fcf8ff] border border-[#c8c5cb] rounded-xl"
          />
          <select
            value={stage}
            onChange={(e) => setStage(e.target.value as RejectionRecord['stage'])}
            className="p-2.5 bg-[#fcf8ff] border border-[#c8c5cb] rounded-xl"
          >
            <option value="Aptitude / Online Test">Aptitude / Online Test</option>
            <option value="Technical Round 1">Technical Round 1</option>
            <option value="Technical Round 2">Technical Round 2</option>
            <option value="HR Round">HR Round</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            value={assessmentScore}
            onChange={(e) => setAssessmentScore(e.target.value)}
            placeholder="Assessment score (optional)"
            className="p-2.5 bg-[#fcf8ff] border border-[#c8c5cb] rounded-xl"
          />
          <input
            type="text"
            value={questionsAttempted}
            onChange={(e) => setQuestionsAttempted(e.target.value)}
            placeholder="Questions attempted (e.g. 2/3)"
            className="p-2.5 bg-[#fcf8ff] border border-[#c8c5cb] rounded-xl"
          />
          <input
            type="text"
            value={difficultTopics}
            onChange={(e) => setDifficultTopics(e.target.value)}
            placeholder="Difficult topics (comma-separated)"
            className="p-2.5 bg-[#fcf8ff] border border-[#c8c5cb] rounded-xl"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <textarea
            rows={2}
            value={interviewFeedback}
            onChange={(e) => setInterviewFeedback(e.target.value)}
            placeholder="Confirmed interviewer/recruiter feedback (if any)..."
            className="p-2.5 bg-[#fcf8ff] border border-[#c8c5cb] rounded-xl"
          />
          <textarea
            rows={2}
            value={personalObservations}
            onChange={(e) => setPersonalObservations(e.target.value)}
            placeholder="Your own observations (e.g. ran out of time on quant)..."
            className="p-2.5 bg-[#fcf8ff] border border-[#c8c5cb] rounded-xl"
          />
        </div>

        <textarea
          rows={2}
          value={rejectionEmail}
          onChange={(e) => setRejectionEmail(e.target.value)}
          placeholder="Paste rejection email text (optional)..."
          className="w-full p-2.5 bg-[#fcf8ff] border border-[#c8c5cb] rounded-xl"
        />

        <button
          type="submit"
          className="h-10 inline-flex items-center gap-2 px-5 bg-[#6D4AFF] hover:bg-[#5B3DE0] text-white text-[13px] font-medium rounded-[10px] nexora-btn-press"
        >
          <Sparkles className="w-4 h-4" />
          <span>Generate recovery plan</span>
        </button>
      </form>

      {result && (
        <div className="bg-[#09090D] text-[#E3E0F2] border border-[#252332] rounded-2xl p-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#15151C] border border-[#10b981]/30 rounded-xl p-3.5 space-y-1.5">
              <div className="font-bold text-[#10b981] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Confirmed Feedback / Evidence
              </div>
              {(result.confirmedFeedback || []).map((f, i) => (
                <div key={i} className="text-[#E3E0F2]">• {f}</div>
              ))}
            </div>

            <div className="bg-[#15151C] border border-[#f59e0b]/30 rounded-xl p-3.5 space-y-1.5">
              <div className="font-bold text-[#f59e0b] flex items-center gap-1.5">
                <Info className="w-4 h-4" /> Possible Explanations (Unconfirmed)
              </div>
              {(result.possibleExplanations || []).map((e, i) => (
                <div key={i} className="text-[#c8c5cb]">• {e}</div>
              ))}
            </div>
          </div>

          {result.recoveryPlan && (
            <div className="space-y-2">
              <div className="font-bold text-[#C7BFEA] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#7568D8]" />
                <span>Targeted Recovery Actions · Reassess on {result.recoveryPlan.reassessmentDate}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {result.recoveryPlan.actions.map((act, i) => (
                  <div key={i} className="bg-[#15151C] border border-[#252332] rounded-xl p-3 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-white">{act.title}</div>
                      <div className="text-[11px] text-[#968DC8]">{act.estimatedMinutes} min · {act.reason}</div>
                    </div>
                    {act.topic && onStartTopicPractice && (
                      <button
                        type="button"
                        onClick={() => onStartTopicPractice(act.topic!)}
                        className="px-2.5 py-1 bg-[#7568D8] text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                      >
                        Practice <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

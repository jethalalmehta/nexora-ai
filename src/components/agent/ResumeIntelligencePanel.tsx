import React, { useState, useRef } from 'react';
import {
  FileText,
  Upload,
  Sparkles,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Download,
  AlertTriangle,
  Info,
} from 'lucide-react';
import { Opportunity, ResumeAnalysisResult, StudentProfile } from '../../types';
import { analyzeResumeDeterministic } from '../../utils/resumeAnalyzer';
import { extractTextFromDocument } from '../../utils/documentProcessor';

interface ResumeIntelligencePanelProps {
  opportunity: Opportunity;
  student: StudentProfile;
  onAnalysisSaved?: (result: ResumeAnalysisResult) => void;
  onToast?: (msg: string) => void;
}

export const ResumeIntelligencePanel: React.FC<ResumeIntelligencePanelProps> = ({
  opportunity,
  student,
  onAnalysisSaved,
  onToast,
}) => {
  const [resumeText, setResumeText] = useState('');
  const [fileName, setFileName] = useState(student.resumeFileName || 'resume.pdf');
  const [consentGranted, setConsentGranted] = useState(false);
  const [analysis, setAnalysis] = useState<ResumeAnalysisResult | null>(null);
  const [approvedBulletIds, setApprovedBulletIds] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setErrorMsg(null);
    try {
      const extracted = await extractTextFromDocument(file);
      if (extracted.text.trim()) {
        setResumeText(extracted.text.slice(0, 12000));
        onToast?.(
          `Extracted text locally from ${file.name} (${extracted.method === 'pdfjs' ? `PDF.js · ${extracted.pages || 1} page(s)` : extracted.method === 'tesseract_ocr' ? 'Tesseract.js OCR' : 'Text file'}).`
        );
      } else {
        setErrorMsg('No readable text detected in file. Try pasting your resume text below.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to extract text from file locally.');
    }
  };

  const handleAnalyze = () => {
    if (!consentGranted) {
      setErrorMsg('Please grant consent before running resume analysis.');
      return;
    }
    if (!resumeText.trim()) {
      setErrorMsg('Paste your resume text or upload a readable .txt/.pdf resume first.');
      return;
    }
    setErrorMsg(null);
    const result = analyzeResumeDeterministic({
      resumeText,
      resumeFileName: fileName,
      opportunity,
      student,
      consentGranted: true,
    });
    setAnalysis(result);
    setApprovedBulletIds({});
    onAnalysisSaved?.(result);
    onToast?.(`Resume analyzed for ${opportunity.company} (${result.overallMatchScore}% internal estimate).`);
  };

  const handleExportApproved = () => {
    if (!analysis) return;
    const approved = analysis.bulletSuggestions.filter((b) => approvedBulletIds[b.id]);
    const lines = [
      `NEXORA AI — Approved Resume Improvements for ${analysis.company} (${analysis.role})`,
      `File: ${analysis.resumeFileName}`,
      `Internal Match Estimate: ${analysis.overallMatchScore}% (Not an official employer ATS score)`,
      '',
      'Matched Skills: ' + (analysis.matchedSkills.join(', ') || 'None detected'),
      'Missing Skills (practice before claiming): ' + (analysis.missingSkills.join(', ') || 'None'),
      '',
      'APPROVED BULLET REVISIONS:',
      ...(approved.length > 0
        ? approved.map((b, i) => `${i + 1}. ORIGINAL: ${b.original}\n   SUGGESTED: ${b.suggested}\n   NOTE: ${b.rationale}`)
        : ['(No bullet revisions approved yet.)']),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexora-resume-suggestions-${analysis.company.toLowerCase().replace(/[^a-z0-9]/g, '')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast?.('Exported approved resume suggestions.');
  };

  return (
    <div className="bg-white border border-[#E8EAF0] rounded-2xl p-6 mb-8 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E8EAF0]">
        <div>
          <h2 className="text-[18px] font-semibold text-[#111827]">
            Resume match · {opportunity.company}
          </h2>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            Local PDF.js extraction and keyword analysis. Never invents experience or metrics.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.txt,.md"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#fcf8ff] hover:bg-[#f1ebff] border border-[#c8c5cb] rounded-xl"
          >
            <Upload className="w-3.5 h-3.5 text-[#7568D8]" />
            <span className="max-w-[240px] truncate">{fileName ? `File: ${fileName}` : 'Upload Resume'}</span>
          </button>
        </div>
      </div>

      <textarea
        rows={5}
        value={resumeText}
        onChange={(e) => setResumeText(e.target.value)}
        placeholder="Paste your resume text (Education, Skills, Projects, Bullet points) to compare against this role..."
        className="w-full p-3.5 text-xs font-mono-code bg-[#fcf8ff] border border-[#c8c5cb] focus:border-[#7568D8] rounded-2xl outline-none"
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <label className="flex items-start gap-2 text-xs text-[#47464b] cursor-pointer max-w-xl">
          <input
            type="checkbox"
            checked={consentGranted}
            onChange={(e) => setConsentGranted(e.target.checked)}
            className="mt-0.5 accent-[#7568D8]"
          />
          <span>
            <ShieldCheck className="w-3.5 h-3.5 text-[#10b981] inline mr-1" />
            I consent to analyzing my resume content for <strong>{opportunity.company}</strong>. Resume data stays local unless I invoke a cloud AI model.
          </span>
        </label>

        <button
          type="button"
          onClick={handleAnalyze}
          className="h-10 px-5 bg-[#6D4AFF] hover:bg-[#5B3DE0] text-white text-[13px] font-medium rounded-[10px] inline-flex items-center justify-center gap-2 nexora-btn-press"
        >
          <FileText className="w-4 h-4" />
          <span>Analyze resume</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-[#ffdad6] border border-[#ba1a1a]/30 text-xs font-semibold text-[#93000a] flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {analysis && (
        <div className="bg-[#09090D] text-[#E3E0F2] border border-[#252332] rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#252332]">
            <div>
              <div className="text-[11px] font-mono-code text-[#968DC8] uppercase">Internal Estimate</div>
              <div className="text-3xl font-black font-mono-code text-white">
                {analysis.overallMatchScore}% Match
              </div>
              <p className="text-[11px] text-[#968DC8] mt-1 flex items-center gap-1">
                <Info className="w-3.5 h-3.5 shrink-0" />
                {analysis.scoreDisclaimer}
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportApproved}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#E3E0F2] text-[#09090D] text-xs font-bold rounded-xl self-start sm:self-auto"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Approved Changes</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="bg-[#15151C] border border-[#252332] rounded-xl p-4 space-y-2">
              <div className="font-bold text-[#10b981] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Matched Skills ({analysis.matchedSkills.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {analysis.matchedSkills.length ? (
                  analysis.matchedSkills.map((s) => (
                    <span key={s} className="px-2 py-0.5 bg-[#10b981]/15 text-[#10b981] rounded font-mono-code">
                      {s}
                    </span>
                  ))
                ) : (
                  <span className="text-[#78767b]">No explicit matches found in text.</span>
                )}
              </div>
            </div>

            <div className="bg-[#15151C] border border-[#252332] rounded-xl p-4 space-y-2">
              <div className="font-bold text-[#f59e0b] flex items-center gap-1.5">
                <XCircle className="w-4 h-4" /> Missing Skills ({analysis.missingSkills.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {analysis.missingSkills.length ? (
                  analysis.missingSkills.map((s) => (
                    <span key={s} className="px-2 py-0.5 bg-[#f59e0b]/15 text-[#f59e0b] rounded font-mono-code">
                      {s}
                    </span>
                  ))
                ) : (
                  <span className="text-[#10b981]">All listed job skills detected!</span>
                )}
              </div>
            </div>
          </div>

          {analysis.bulletSuggestions.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-xs font-mono-code font-bold uppercase text-[#C7BFEA]">
                Bullet Point Suggestions (Approve Before Exporting)
              </div>
              {analysis.bulletSuggestions.map((b) => {
                const isApproved = Boolean(approvedBulletIds[b.id]);
                return (
                  <div key={b.id} className="bg-[#15151C] border border-[#252332] rounded-xl p-3.5 text-xs space-y-1.5">
                    <div className="text-[#968DC8]">
                      <strong className="text-[#E3E0F2]">Original:</strong> {b.original}
                    </div>
                    <div className="text-[#d1fae5]">
                      <strong>Suggested:</strong> {b.suggested}
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-[#78767b]">{b.rationale}</span>
                      <button
                        type="button"
                        onClick={() => setApprovedBulletIds((prev) => ({ ...prev, [b.id]: !prev[b.id] }))}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                          isApproved ? 'bg-[#10b981] text-[#09090D]' : 'bg-[#252332] text-[#E3E0F2]'
                        }`}
                      >
                        {isApproved ? '✓ Approved' : 'Approve'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="bg-[#15151C] border border-[#252332] rounded-xl p-3.5 space-y-1">
              <div className="font-bold text-[#C7BFEA]">Formatting Recommendations</div>
              {analysis.formattingRecommendations.map((r, i) => (
                <div key={i} className="text-[#c8c5cb]">• {r}</div>
              ))}
            </div>
            <div className="bg-[#15151C] border border-[#252332] rounded-xl p-3.5 space-y-1">
              <div className="font-bold text-[#C7BFEA]">Role-Specific Suggestions</div>
              {analysis.roleSpecificSuggestions.map((r, i) => (
                <div key={i} className="text-[#c8c5cb]">• {r}</div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

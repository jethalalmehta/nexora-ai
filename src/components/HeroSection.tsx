import React from 'react';
import { ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import { StudentProfile } from '../types';

interface HeroSectionProps {
  student?: StudentProfile;
  onLaunchAgent: () => void;
  onFindMatches: () => void;
  onSearchCompanies?: () => void;
  onAnalyzeNotice?: () => void;
  onSelectSampleOpportunity?: () => void;
  onPrepareSample?: () => void;
  eligibleCount: number;
  totalCount: number;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  student,
  onLaunchAgent,
  onFindMatches,
  onAnalyzeNotice,
  eligibleCount,
  totalCount,
}) => {
  const pct = totalCount > 0 ? Math.round((eligibleCount / totalCount) * 100) : 0;

  return (
    <section className="pt-14 pb-16 sm:pt-20 sm:pb-24 bg-[#F8F9FC] nexora-page-transition">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          {/* Left: Calm, spacious value proposition */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 text-[13px] font-medium text-[#6D4AFF]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#6D4AFF]" />
              <span>AI-powered placement assistant</span>
            </div>

            <h1 className="text-[40px] sm:text-[56px] lg:text-[64px] font-semibold tracking-[-0.03em] text-[#111827] leading-[1.06]">
              Your placement journey,
              <br />
              <span className="text-[#64748B]">simplified.</span>
            </h1>

            <p className="text-[16px] sm:text-[18px] text-[#64748B] leading-relaxed max-w-xl">
              Discover opportunities, prepare smarter and stay ahead of every placement deadline.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onLaunchAgent}
                className="h-11 px-6 rounded-[10px] bg-[#6D4AFF] hover:bg-[#5B3DE0] text-white text-[14px] font-medium inline-flex items-center justify-center gap-2 nexora-btn-press"
              >
                <span>Launch AI Agent</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onFindMatches}
                className="h-11 px-6 rounded-[10px] bg-white hover:bg-[#F3F4F8] text-[#111827] border border-[#E8EAF0] text-[14px] font-medium inline-flex items-center justify-center nexora-btn-press"
              >
                Explore Opportunities
              </button>
            </div>
          </div>

          {/* Right: Single calm preview card */}
          <div className="lg:col-span-5">
            <div
              role="button"
              tabIndex={0}
              onClick={onAnalyzeNotice || onLaunchAgent}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  (onAnalyzeNotice || onLaunchAgent)();
                }
              }}
              className="bg-white border border-[#E8EAF0] rounded-2xl p-6 sm:p-7 space-y-6 cursor-pointer nexora-card-lift"
              aria-label="Open Nexora AI workspace"
            >
              <div className="flex items-center justify-between pb-4 border-b border-[#E8EAF0]">
                <div>
                  <div className="text-[13px] font-medium text-[#64748B]">Placement readiness</div>
                  <div className="text-[28px] font-semibold tracking-tight text-[#111827] mt-0.5 tabular-nums">
                    {eligibleCount} <span className="text-[16px] font-normal text-[#64748B]">of {totalCount} eligible</span>
                  </div>
                </div>
                <span className="text-[14px] font-semibold text-[#6D4AFF] tabular-nums">
                  {pct}%
                </span>
              </div>

              <div className="h-1.5 w-full bg-[#F1EEFF] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#6D4AFF] rounded-full transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="space-y-3 text-[14px]">
                <div className="flex items-center justify-between text-[#111827]">
                  <span className="inline-flex items-center gap-2 text-[#64748B]">
                    <CheckCircle2 className="w-4 h-4 text-[#16845B]" />
                    Eligibility check
                  </span>
                  <span className="font-medium tabular-nums">
                    {student?.cgpa ?? '—'} CGPA · {student?.activeBacklogs ?? 0} backlogs
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#111827]">
                  <span className="inline-flex items-center gap-2 text-[#64748B]">
                    <Clock className="w-4 h-4 text-[#6D4AFF]" />
                    Study budget
                  </span>
                  <span className="font-medium tabular-nums">
                    {student?.dailyStudyHours ?? 3} hrs / day
                  </span>
                </div>
              </div>

              <div className="pt-4 border-t border-[#E8EAF0] flex items-center justify-between text-[13px] font-medium text-[#6D4AFF]">
                <span>Analyze a placement notice</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

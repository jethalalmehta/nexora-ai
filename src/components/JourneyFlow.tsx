import React from 'react';
import { FileSearch, CheckCircle2, RefreshCw, ArrowRight } from 'lucide-react';
import { NavTab } from './Navbar';
import { ProgressSubTab } from './ProgressPage';

interface JourneyFlowProps {
  onNavigate: (tab: NavTab, subTab?: ProgressSubTab) => void;
}

export const JourneyFlow: React.FC<JourneyFlowProps> = ({ onNavigate }) => {
  const steps = [
    {
      num: '01',
      title: 'Analyze any notice',
      desc: 'Paste an email or upload a PDF or screenshot. Extract cutoffs, skills and dates locally.',
      icon: FileSearch,
      action: () => onNavigate('agent'),
    },
    {
      num: '02',
      title: 'Verify & plan',
      desc: 'Check exact branch and CGPA eligibility and get a realistic plan built around weak topics.',
      icon: CheckCircle2,
      action: () => onNavigate('companies'),
    },
    {
      num: '03',
      title: 'Adapt & track',
      desc: 'Automatically replan when deadlines shift, update reminders, and track every application.',
      icon: RefreshCw,
      action: () => onNavigate('progress', 'applications'),
    },
  ];

  return (
    <section className="py-12 sm:py-16 border-y border-[#E8EAF0] bg-white">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="max-w-xl mb-10">
          <h2 className="text-[24px] sm:text-[28px] font-semibold tracking-tight text-[#111827]">
            How it works
          </h2>
          <p className="text-[15px] text-[#64748B] mt-1.5">
            One calm workflow from placement circular to offer letter.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <button
                key={step.num}
                type="button"
                onClick={step.action}
                className="text-left p-6 rounded-2xl bg-[#F8F9FC] hover:bg-[#F3F4F8] border border-[#E8EAF0] flex flex-col justify-between gap-6 transition-colors group"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-[#64748B]">
                    <Icon className="w-5 h-5 text-[#6D4AFF]" />
                    <span className="text-[12px] font-mono-code">{step.num}</span>
                  </div>
                  <h3 className="text-[17px] font-semibold text-[#111827]">
                    {step.title}
                  </h3>
                  <p className="text-[14px] text-[#64748B] leading-relaxed">
                    {step.desc}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#6D4AFF]">
                  Open <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};

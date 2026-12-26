import React from 'react';
import { NavTab } from './Navbar';
import { ProgressSubTab } from './ProgressPage';

interface FooterProps {
  onSelectTab: (tab: NavTab, subTab?: ProgressSubTab) => void;
}

export const Footer: React.FC<FooterProps> = ({ onSelectTab }) => {
  return (
    <footer className="border-t border-[#E8EAF0] bg-[#F8F9FC] py-8 mt-12">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[13px] text-[#64748B]">
        <div className="flex items-center gap-2.5">
          <span className="w-5 h-5 rounded bg-[#6D4AFF] text-white flex items-center justify-center text-[10px] font-semibold">
            N
          </span>
          <span className="font-medium text-[#111827]">Nexora AI</span>
          <span className="text-[#CBD5E1]">·</span>
          <span>Your placement journey, simplified.</span>
        </div>

        <nav className="flex flex-wrap items-center gap-5" aria-label="Footer navigation">
          <button type="button" onClick={() => onSelectTab('agent')} className="hover:text-[#111827] transition-colors">
            AI Agent
          </button>
          <button type="button" onClick={() => onSelectTab('opportunities')} className="hover:text-[#111827] transition-colors">
            Opportunities
          </button>
          <button type="button" onClick={() => onSelectTab('practice')} className="hover:text-[#111827] transition-colors">
            Practice
          </button>
          <button type="button" onClick={() => onSelectTab('companies')} className="hover:text-[#111827] transition-colors">
            Companies
          </button>
          <button type="button" onClick={() => onSelectTab('progress', 'applications')} className="hover:text-[#111827] transition-colors">
            Progress
          </button>
          <a
            href="https://github.com/jethalalmehta/nexora-ai"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[#111827] transition-colors"
          >
            GitHub
          </a>
        </nav>
      </div>
    </footer>
  );
};

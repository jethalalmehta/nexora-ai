import React, { useState, useEffect, useRef } from 'react';
import { Menu, X, ChevronDown } from 'lucide-react';
import { StudentProfile } from '../types';

export type NavTab = 'agent' | 'opportunities' | 'practice' | 'companies' | 'prepare' | 'progress';

interface NavbarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenProfile: () => void;
  student: StudentProfile;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onSelectTab,
  onOpenProfile,
  student,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setMoreOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const primaryItems: { id: NavTab; label: string }[] = [
    { id: 'agent', label: 'AI Agent' },
    { id: 'opportunities', label: 'Opportunities' },
    { id: 'practice', label: 'Practice' },
    { id: 'progress', label: 'Progress' },
  ];

  const secondaryItems: { id: NavTab; label: string; desc: string }[] = [
    { id: 'companies', label: 'Companies', desc: 'Directory & role cutoffs' },
    { id: 'prepare', label: 'Resume & Prep', desc: 'Match resume & mock drill' },
  ];

  const initials = (student.name || 'S')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const isMoreActive = activeTab === 'companies' || activeTab === 'prepare';

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-[#E8EAF0]">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-4">
        {/* Left: Brand */}
        <button
          type="button"
          onClick={() => onSelectTab('opportunities')}
          className="inline-flex items-center gap-2.5 text-left rounded-lg shrink-0"
        >
          <span className="w-6 h-6 rounded-md bg-[#6D4AFF] text-white flex items-center justify-center text-xs font-semibold tracking-tight">
            N
          </span>
          <span className="text-[16px] font-semibold tracking-tight text-[#111827]">
            Nexora AI
          </span>
        </button>

        {/* Center: Essential Navigation */}
        <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
          {primaryItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative px-3.5 py-2 text-[14px] font-medium rounded-lg nexora-btn-press whitespace-nowrap ${
                  isActive
                    ? 'text-[#6D4AFF] bg-[#F1EEFF]'
                    : 'text-[#64748B] hover:text-[#111827] hover:bg-[#F3F4F8]'
                }`}
              >
                {item.label}
              </button>
            );
          })}

          {/* More Menu */}
          <div className="relative" ref={moreRef}>
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              className={`inline-flex items-center gap-1 px-3.5 py-2 text-[14px] font-medium rounded-lg nexora-btn-press ${
                isMoreActive
                  ? 'text-[#6D4AFF] bg-[#F1EEFF]'
                  : 'text-[#64748B] hover:text-[#111827] hover:bg-[#F3F4F8]'
              }`}
            >
              <span>More</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
            </button>

            {moreOpen && (
              <div className="absolute right-0 mt-2 w-60 bg-white border border-[#E8EAF0] rounded-xl shadow-lg p-1.5 nexora-modal-dialog z-50">
                {secondaryItems.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      onSelectTab(sub.id);
                      setMoreOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors ${
                      activeTab === sub.id ? 'bg-[#F1EEFF]' : 'hover:bg-[#F8F9FC]'
                    }`}
                  >
                    <div className={`text-[13px] font-medium ${activeTab === sub.id ? 'text-[#6D4AFF]' : 'text-[#111827]'}`}>
                      {sub.label}
                    </div>
                    <div className="text-[12px] text-[#64748B]">{sub.desc}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </nav>

        {/* Right: Minimal Profile Control */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenProfile}
            className="inline-flex items-center gap-2.5 p-1 sm:pl-1 sm:pr-3 rounded-full border border-[#E8EAF0] hover:border-[#D1D5E0] bg-white nexora-btn-press"
            aria-label="Open student profile"
          >
            <span className="w-7 h-7 rounded-full bg-[#F1EEFF] text-[#6D4AFF] flex items-center justify-center text-[11px] font-semibold">
              {initials}
            </span>
            <span className="hidden sm:inline text-[13px] font-medium text-[#111827] max-w-[100px] truncate">
              {student.name.split(' ')[0]}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden p-2.5 rounded-lg text-[#64748B] hover:text-[#111827] hover:bg-[#F3F4F8]"
            aria-label="Toggle menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Clean Mobile Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-white border-t border-[#E8EAF0] px-4 py-3 space-y-1 nexora-modal-dialog">
          {[...primaryItems, ...secondaryItems].map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-[14px] font-medium transition-colors ${
                  isActive
                    ? 'bg-[#F1EEFF] text-[#6D4AFF]'
                    : 'text-[#111827] hover:bg-[#F8F9FC]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}
    </header>
  );
};

import React, { useState, useMemo } from 'react';
import { Search, Building2, AlertCircle } from 'lucide-react';
import { Opportunity } from '../types';
import { OpportunityCard } from './OpportunityCard';

interface OpportunityFeedProps {
  opportunities: Opportunity[];
  onSelectOpportunity: (opp: Opportunity) => void;
  onPrepareOpportunity: (opp: Opportunity) => void;
  onApplyOpportunity?: (opp: Opportunity) => void;
  onSearchCompanies?: () => void;
  isLoading?: boolean;
}

export const OpportunityFeed: React.FC<OpportunityFeedProps> = ({
  opportunities,
  onSelectOpportunity,
  onPrepareOpportunity,
  onApplyOpportunity,
  onSearchCompanies,
  isLoading = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'eligible' | 'closing_soon' | 'internship' | 'fulltime'>('all');

  const filteredOpportunities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return opportunities.filter((opp) => {
      // Search matching
      const matchesSearch =
        !q ||
        opp.company.toLowerCase().includes(q) ||
        opp.role.toLowerCase().includes(q) ||
        opp.skills.some((s) => s.toLowerCase().includes(q));

      if (!matchesSearch) return false;

      // Filter category
      if (filterType === 'eligible') {
        return opp.eligibility.status === 'eligible';
      }
      if (filterType === 'closing_soon') {
        return opp.deadlineDays !== null && opp.deadlineDays <= 3;
      }
      if (filterType === 'internship') {
        return opp.type.toLowerCase().includes('intern');
      }
      if (filterType === 'fulltime') {
        return opp.type === 'Full-time';
      }
      return true;
    });
  }, [opportunities, searchQuery, filterType]);

  const eligibleCount = opportunities.filter((o) => o.eligibility.status === 'eligible').length;

  return (
    <section className="py-12 sm:py-16 bg-[#F8F9FC] nexora-page-transition">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-[24px] sm:text-[28px] font-semibold text-[#111827] tracking-tight">
              Opportunities
            </h2>
            <p className="text-[14px] text-[#64748B] mt-1">
              {eligibleCount} of {opportunities.length} eligible based on your profile.
            </p>
          </div>

          {onSearchCompanies && (
            <button
              type="button"
              onClick={onSearchCompanies}
              className="self-start md:self-auto h-10 px-4 inline-flex items-center gap-2 bg-white hover:bg-[#F3F4F8] text-[#111827] border border-[#E8EAF0] text-[13px] font-medium rounded-[10px] nexora-btn-press"
            >
              <Building2 className="w-4 h-4 text-[#64748B]" />
              <span>Company directory</span>
            </button>
          )}
        </div>

        {/* Search & Filter Toolbar */}
        <div className="mb-8 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search company, role, or skill..."
              className="w-full h-10 pl-10 pr-14 text-[14px] bg-white border border-[#E8EAF0] focus:border-[#6D4AFF] rounded-[10px] outline-none placeholder:text-[#94A3B8]"
              aria-label="Filter opportunities by keyword"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[12px] font-medium text-[#64748B] hover:text-[#111827]"
                aria-label="Clear search filter"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0" role="tablist" aria-label="Opportunity filters">
            {[
              { id: 'all', label: `All (${opportunities.length})` },
              { id: 'eligible', label: `Eligible (${eligibleCount})` },
              { id: 'closing_soon', label: 'Closing soon' },
              { id: 'internship', label: 'Internships' },
              { id: 'fulltime', label: 'Full-time' },
            ].map((f) => (
              <button
                key={f.id}
                role="tab"
                aria-selected={filterType === f.id}
                onClick={() => setFilterType(f.id as any)}
                className={`h-9 px-3 text-[13px] font-medium rounded-lg whitespace-nowrap transition-colors ${
                  filterType === f.id
                    ? 'bg-[#F1EEFF] text-[#6D4AFF]'
                    : 'text-[#64748B] hover:text-[#111827] hover:bg-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Loading State: Skeleton Loaders */}
        {isLoading && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((sk) => (
              <div
                key={sk}
                className="bg-[#f1ebff] border border-[#d1c8ff] rounded-2xl p-6 space-y-4 animate-pulse"
              >
                <div className="flex justify-between items-start">
                  <div className="space-y-2 w-3/4">
                    <div className="h-3 w-20 bg-[#d1c8ff] rounded" />
                    <div className="h-5 w-44 bg-[#c8c0f7] rounded" />
                    <div className="h-3 w-32 bg-[#d1c8ff] rounded" />
                  </div>
                  <div className="w-14 h-14 rounded-full bg-[#d1c8ff]" />
                </div>
                <div className="h-7 w-28 bg-[#d1c8ff] rounded" />
                <div className="h-3 w-40 bg-[#d1c8ff] rounded" />
                <div className="h-3 w-full bg-[#d1c8ff] rounded" />
                <div className="h-8 w-full bg-[#c8c0f7] rounded pt-2" />
              </div>
            ))}
          </div>
        )}

        {/* Loaded Cards Grid */}
        {!isLoading && filteredOpportunities.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredOpportunities.map((opportunity) => (
              <OpportunityCard
                key={opportunity.id}
                opportunity={opportunity}
                onSelect={onSelectOpportunity}
                onPrepare={onPrepareOpportunity}
                onApply={onApplyOpportunity}
              />
            ))}
          </div>
        )}

        {/* Empty State */}
        {!isLoading && filteredOpportunities.length === 0 && (
          <div className="bg-[#f1ebff] border border-[#d1c8ff] rounded-2xl p-8 sm:p-12 text-center max-w-lg mx-auto my-8 shadow-xs nexora-modal-dialog">
            <div className="w-12 h-12 rounded-full bg-[#e5deff] text-[#170065] mx-auto flex items-center justify-center mb-4">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-[#09090D]">
              {searchQuery ? 'No opportunities match your filter' : 'No opportunities found'}
            </h3>
            <p className="text-xs sm:text-sm text-[#47464b] mt-1.5 max-w-sm mx-auto leading-relaxed">
              {searchQuery
                ? `We couldn't find matches for "${searchQuery}". Clear your search or reset filters.`
                : 'Explore recruiting companies in the Company Directory to view openings.'}
            </p>

            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFilterType('all');
                  }}
                  className="px-4 py-2 text-xs font-semibold bg-[#09090D] hover:bg-[#1b1b1f] text-[#E3E0F2] rounded-lg shadow-xs nexora-btn-press transition-colors"
                >
                  Clear all filters
                </button>
              ) : onSearchCompanies ? (
                <button
                  type="button"
                  onClick={onSearchCompanies}
                  className="px-5 py-2.5 text-xs font-bold bg-[#09090D] hover:bg-[#1b1b1f] text-[#E3E0F2] rounded-lg inline-flex items-center gap-2 shadow-xs nexora-btn-press transition-colors"
                >
                  <Building2 className="w-4 h-4 text-[#7568D8]" />
                  <span>Browse Companies</span>
                </button>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

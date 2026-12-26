import React from 'react';
import { ArrowRight, Clock, ExternalLink } from 'lucide-react';
import { Opportunity } from '../types';
import { EligibilityBadge } from './EligibilityBadge';

interface OpportunityCardProps {
  opportunity: Opportunity;
  onSelect: (opp: Opportunity) => void;
  onPrepare: (opp: Opportunity) => void;
  onApply?: (opp: Opportunity) => void;
}

export const OpportunityCard: React.FC<OpportunityCardProps> = ({
  opportunity,
  onSelect,
  onApply,
}) => {
  const isEligibleOrBorderline =
    opportunity.eligibility.status === 'eligible' ||
    opportunity.eligibility.status === 'borderline';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(opportunity)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(opportunity);
        }
      }}
      className="group bg-white border border-[#E8EAF0] hover:border-[#CBD5E1] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 cursor-pointer nexora-card-lift"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[12px] font-medium text-[#64748B] truncate">
              {opportunity.company}
            </div>
            <h3 className="text-[17px] font-semibold text-[#111827] mt-0.5 truncate group-hover:text-[#6D4AFF] transition-colors">
              {opportunity.role}
            </h3>
          </div>
          <span className="text-[12px] font-mono-code font-medium text-[#6D4AFF] shrink-0">
            {opportunity.matchScore}%
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#64748B]">
          <span className="font-medium text-[#111827]">{opportunity.ctc}</span>
          <span>·</span>
          <span>{opportunity.type}</span>
          <span>·</span>
          <span className={`inline-flex items-center gap-1 ${opportunity.deadlineDays !== null && opportunity.deadlineDays <= 2 ? 'text-[#DC2626] font-medium' : ''}`}>
            <Clock className="w-3.5 h-3.5" />
            {opportunity.deadline}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <EligibilityBadge eligibility={opportunity.eligibility} showDetails={false} />
          {opportunity.applicationStatus && (
            <span className="text-[12px] text-[#64748B]">
              · {opportunity.applicationStatus}
            </span>
          )}
        </div>
      </div>

      <div className="pt-4 border-t border-[#E8EAF0] flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(opportunity);
          }}
          className="text-[13px] font-medium text-[#111827] group-hover:text-[#6D4AFF] inline-flex items-center gap-1 transition-colors"
        >
          <span>View details</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>

        {onApply && isEligibleOrBorderline && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onApply(opportunity);
            }}
            className="text-[13px] font-medium text-[#6D4AFF] hover:text-[#5B3DE0] inline-flex items-center gap-1"
          >
            <span>
              {opportunity.applied
                ? 'Portal'
                : opportunity.applicationStatus === 'Application Opened'
                ? 'Resume'
                : 'Apply'}
            </span>
            <ExternalLink className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  );
};

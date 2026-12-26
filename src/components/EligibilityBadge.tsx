import React from 'react';
import { EligibilityDetail } from '../types';

interface EligibilityBadgeProps {
  eligibility: EligibilityDetail;
  showDetails?: boolean;
}

export const EligibilityBadge: React.FC<EligibilityBadgeProps> = ({
  eligibility,
  showDetails = true,
}) => {
  const { status, reasons, missingFields, minCgpa, userCgpa } = eligibility;

  if (status === 'eligible') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#16845B] bg-[#ECFDF5] px-2.5 py-0.5 rounded-full w-fit">
        <span className="w-1.5 h-1.5 rounded-full bg-[#16845B]" />
        Eligible
      </span>
    );
  }

  if (status === 'borderline') {
    return (
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#B7791F] bg-[#FEFCE8] px-2.5 py-0.5 rounded-full w-fit">
          <span className="w-1.5 h-1.5 rounded-full bg-[#B7791F]" />
          Borderline
        </span>
        {showDetails && (
          <p className="text-[12px] text-[#64748B]">
            CGPA {userCgpa ?? 'N/A'} near min {minCgpa ?? 'N/A'}
          </p>
        )}
      </div>
    );
  }

  if (status === 'needs_verification') {
    return (
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475569] bg-[#F1F5F9] px-2.5 py-0.5 rounded-full w-fit">
          <span className="w-1.5 h-1.5 rounded-full bg-[#64748B]" />
          Needs verification
        </span>
        {showDetails && (missingFields?.length || reasons?.length) ? (
          <p className="text-[12px] text-[#64748B]">
            Missing: {(missingFields && missingFields.length ? missingFields : reasons).slice(0, 2).join(', ')}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#DC2626] bg-[#FEF2F2] px-2.5 py-0.5 rounded-full w-fit">
        <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626]" />
        Not eligible
      </span>
      {showDetails && reasons && reasons.length > 0 && (
        <p className="text-[12px] text-[#DC2626]/90 leading-snug">
          {reasons[0].replace(/^✕\s*/, '')}
        </p>
      )}
    </div>
  );
};

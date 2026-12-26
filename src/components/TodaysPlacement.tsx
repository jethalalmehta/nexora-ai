import React from 'react';
import { DailyGoal, PracticeTopic } from '../types';
import { CheckCircle2, Circle, ArrowRight, RotateCcw } from 'lucide-react';
import { NavTab } from './Navbar';
import { ProgressSubTab } from './ProgressPage';

interface TodaysPlacementProps {
  goals: DailyGoal[];
  streakDays?: number;
  planSummary?: string;
  onToggleGoal: (id: string) => void;
  onNavigate: (tab: NavTab, subTab?: ProgressSubTab, practiceTopic?: PracticeTopic) => void;
  onResetGoals?: () => void;
}

export const TodaysPlacement: React.FC<TodaysPlacementProps> = ({
  goals,
  streakDays = 0,
  planSummary,
  onToggleGoal,
  onNavigate,
  onResetGoals,
}) => {
  const completedCount = goals.filter((g) => g.completed || g.current >= g.target).length;
  const totalCount = goals.length;
  const percentComplete = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <section className="py-10 sm:py-12">
      <div className="bg-white border border-[#E8EAF0] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-tight text-[#111827]">
              Today's priorities
            </h2>
            <p className="text-[14px] text-[#64748B] mt-1">
              {planSummary || 'Focused actions ordered by urgency and weak areas.'}
            </p>
          </div>

          <div className="flex items-center gap-4 text-[13px] text-[#64748B] shrink-0">
            <span className="tabular-nums font-medium text-[#111827]">
              {completedCount}/{totalCount} done
            </span>
            {streakDays > 0 && (
              <span className="tabular-nums">{streakDays}d streak</span>
            )}
            {onResetGoals && (
              <button
                type="button"
                onClick={onResetGoals}
                className="inline-flex items-center gap-1 text-[#64748B] hover:text-[#111827] transition-colors"
                title="Reset daily checklist"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Thin minimal progress bar */}
        <div className="h-1.5 w-full bg-[#F1EEFF] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#6D4AFF] rounded-full transition-all duration-300"
            style={{ width: `${percentComplete}%` }}
          />
        </div>

        {/* Clean divider-separated checklist rows (no nested cards) */}
        <div className="divide-y divide-[#E8EAF0]">
          {goals.map((goal) => {
            const isDone = goal.completed || goal.current >= goal.target;
            return (
              <div key={goal.id} className="py-4 flex items-center justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => onToggleGoal(goal.id)}
                    className="mt-0.5 shrink-0 text-[#94A3B8] hover:text-[#6D4AFF] transition-colors"
                    aria-label={isDone ? `Mark ${goal.title} incomplete` : `Mark ${goal.title} complete`}
                  >
                    {isDone ? (
                      <CheckCircle2 className="w-5 h-5 text-[#16845B]" />
                    ) : (
                      <Circle className="w-5 h-5" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <div className={`text-[15px] font-medium ${isDone ? 'line-through text-[#94A3B8]' : 'text-[#111827]'}`}>
                      {goal.title}
                    </div>
                    <div className="text-[13px] text-[#64748B] mt-0.5 truncate">
                      {goal.subtitle}
                      {goal.estimatedMinutes ? ` · ${goal.estimatedMinutes} min` : ''}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate(goal.targetTab as NavTab, goal.targetSubTab as ProgressSubTab, goal.practiceTopic)}
                  className="inline-flex items-center gap-1 text-[13px] font-medium text-[#6D4AFF] hover:text-[#5B3DE0] shrink-0"
                >
                  <span>Start</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

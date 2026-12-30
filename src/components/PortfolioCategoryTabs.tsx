import React from 'react';
import {
  PORTFOLIO_CATEGORY_TABS,
  type PortfolioCategoryTab,
} from '../utils/portfolioFilters';

interface PortfolioCategoryTabsProps {
  value: PortfolioCategoryTab;
  onChange: (tab: PortfolioCategoryTab) => void;
  counts?: Partial<Record<PortfolioCategoryTab, number>>;
  className?: string;
}

export const PortfolioCategoryTabs: React.FC<PortfolioCategoryTabsProps> = ({
  value,
  onChange,
  counts,
  className = '',
}) => {
  return (
    <div
      role="tablist"
      aria-label="Portfolio category filters"
      className={`inline-flex items-stretch gap-1 rounded-t-2xl rounded-b-xl bg-slate-100/95 dark:bg-[#090c12] border border-slate-200 dark:border-slate-800/90 p-1 shadow-inner max-w-full overflow-x-auto no-scrollbar scroll-smooth ${className}`}
    >
      {PORTFOLIO_CATEGORY_TABS.map((tab) => {
        const isActive = value === tab;
        const count = counts?.[tab];
        const isGoldTab = tab === 'Digital Gold';
        const isSilverTab = tab === 'Digital Silver';

        const activeStyles = isGoldTab
          ? 'bg-amber-500/12 dark:bg-[#201809] text-slate-950 dark:text-amber-200 border-amber-500/80 dark:border-amber-400/75 shadow-[0_0_16px_rgba(245,158,11,0.18)]'
          : isSilverTab
            ? 'bg-slate-400/15 dark:bg-[#171c26] text-slate-950 dark:text-slate-100 border-slate-400/80 dark:border-slate-300/65 shadow-[0_0_16px_rgba(148,163,184,0.18)]'
            : 'bg-emerald-500/12 dark:bg-[#0e1f17] text-slate-950 dark:text-white border-emerald-500/80 dark:border-emerald-400/75 shadow-[0_0_16px_rgba(16,185,129,0.18)]';

        const badgeActiveStyles = isGoldTab
          ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
          : isSilverTab
            ? 'bg-slate-400/25 text-slate-700 dark:text-slate-200'
            : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300';

        return (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab)}
            className={`group relative inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-t-xl rounded-b-lg text-xs font-display tracking-tight whitespace-nowrap shrink-0 min-h-[38px] border transition-all duration-200 ease-out cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 ${
              isGoldTab
                ? 'focus-visible:ring-amber-400/60'
                : isSilverTab
                  ? 'focus-visible:ring-slate-400/60'
                  : 'focus-visible:ring-emerald-400/60'
            } ${
              isActive
                ? `${activeStyles} font-semibold`
                : 'bg-white/60 dark:bg-[#10141e]/75 font-medium text-slate-500 dark:text-slate-400 border-slate-200/70 dark:border-slate-800/80 hover:text-slate-900 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-white dark:hover:bg-[#151a27]'
            }`}
          >
            <span>{tab}</span>
            {typeof count === 'number' && (
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md tabular-nums transition-colors ${
                  isActive
                    ? badgeActiveStyles
                    : 'bg-slate-200/70 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-300'
                }`}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

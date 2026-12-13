import React, { useMemo, useState, useEffect } from 'react';
import { Building2, Landmark, Layers } from 'lucide-react';
import type { ApplicationBreakdownSummary, PortfolioCategoryTab } from '../utils/portfolioFilters';
import { googleFavicon, googleFaviconV2, resolveProviderBrand } from '../utils/logoResolver';
import { getCompanyInitials } from '../services/companyLogoService';
import { isLogoFailed, markLogoFailed } from '../utils/logoCache';

interface ApplicationBreakdownSectionProps {
  summary: ApplicationBreakdownSummary;
  selectedCategory: PortfolioCategoryTab;
  formatCurrency: (val: number) => string;
}

const APP_ACCENTS: Record<
  string,
  { badge: string; bar: string }
> = {
  groww: {
    badge: 'bg-teal-500/15 text-teal-600 dark:text-teal-300 border-teal-500/30',
    bar: 'bg-teal-500',
  },
  dhan: {
    badge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
    bar: 'bg-emerald-500',
  },
  lemon: {
    badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
    bar: 'bg-amber-500',
  },
  univest: {
    badge: 'bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-500/30',
    bar: 'bg-blue-500',
  },
  phonepe: {
    badge: 'bg-purple-500/15 text-purple-600 dark:text-purple-300 border-purple-500/30',
    bar: 'bg-purple-500',
  },
  'google pay': {
    badge: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30',
    bar: 'bg-sky-500',
  },
  paytm: {
    badge: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-500/30',
    bar: 'bg-cyan-500',
  },
  fampay: {
    badge: 'bg-pink-500/15 text-pink-600 dark:text-pink-300 border-pink-500/30',
    bar: 'bg-pink-500',
  },
  zerodha: {
    badge: 'bg-orange-500/15 text-orange-600 dark:text-orange-300 border-orange-500/30',
    bar: 'bg-orange-500',
  },
  bank: {
    badge: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/30',
    bar: 'bg-indigo-500',
  },
  other: {
    badge: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30',
    bar: 'bg-slate-500',
  },
};

function getAppAccent(name: string): { badge: string; bar: string } {
  const key = name.trim().toLowerCase();
  if (APP_ACCENTS[key]) return APP_ACCENTS[key];
  if (key.includes('bank')) return APP_ACCENTS.bank;
  return {
    badge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 border-emerald-500/25',
    bar: 'bg-emerald-500',
  };
}

const ApplicationLogo: React.FC<{ name: string }> = ({ name }) => {
  const candidates = useMemo(() => {
    const brand = resolveProviderBrand(name);
    if (!brand?.domain) return [];
    return [googleFaviconV2(brand.domain), googleFavicon(brand.domain)].filter(
      (url) => !isLogoFailed(url)
    );
  }, [name]);

  const [candidateIdx, setCandidateIdx] = useState(0);
  const [failed, setFailed] = useState(candidates.length === 0);

  useEffect(() => {
    setCandidateIdx(0);
    setFailed(candidates.length === 0);
  }, [candidates]);

  const accent = getAppAccent(name);
  const currentSrc = !failed && candidateIdx < candidates.length ? candidates[candidateIdx] : null;
  const cleanLower = name.trim().toLowerCase();

  if (currentSrc) {
    return (
      <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#161b26] border border-slate-200 dark:border-slate-700/80 p-1.5 flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
        <img
          src={currentSrc}
          alt={name}
          loading="lazy"
          className="w-full h-full object-contain rounded-md"
          onError={() => {
            const failedSrc = candidates[candidateIdx];
            if (failedSrc) markLogoFailed(failedSrc);
            if (candidateIdx + 1 < candidates.length) {
              setCandidateIdx((prev) => prev + 1);
            } else {
              setFailed(true);
            }
          }}
        />
      </div>
    );
  }

  return (
    <div
      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 font-display font-bold text-xs ${accent.badge}`}
    >
      {cleanLower === 'bank' || cleanLower.includes('bank') ? (
        <Landmark className="w-4 h-4" />
      ) : cleanLower === 'other' ? (
        <Layers className="w-4 h-4" />
      ) : (
        <span>{getCompanyInitials(name)}</span>
      )}
    </div>
  );
};

export const ApplicationBreakdownSection: React.FC<ApplicationBreakdownSectionProps> = ({
  summary,
  selectedCategory,
  formatCurrency,
}) => {
  return (
    <section className="rounded-2xl bg-white dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800/90 p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-white m-0 truncate">
              Investment Application Breakdown
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-0 font-medium">
              Amount invested grouped by broker or platform (
              {selectedCategory === 'All' ? 'all holdings' : selectedCategory})
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-3 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#10141e] border border-slate-200/80 dark:border-slate-800 self-start sm:self-auto shrink-0">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Overall Invested
          </span>
          <span className="font-display text-sm font-bold text-slate-950 dark:text-white tabular-nums">
            {formatCurrency(summary.totalInvested)}
          </span>
        </div>
      </div>

      {summary.applications.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 font-medium">
          No active application investments recorded for {selectedCategory}.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {summary.applications.map((app) => {
              const accent = getAppAccent(app.name);
              return (
                <div
                  key={app.name}
                  className="rounded-xl bg-slate-50/75 dark:bg-[#10141e] border border-slate-200/80 dark:border-slate-800/85 p-4 flex flex-col justify-between gap-3 transition-colors hover:border-slate-300 dark:hover:border-slate-700 min-w-0"
                >
                  <div className="flex items-center justify-between gap-2.5 min-w-0">
                    <div className="flex items-center gap-3 min-w-0">
                      <ApplicationLogo name={app.name} />
                      <div className="min-w-0">
                        <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white m-0 truncate">
                          {app.name}
                        </h4>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                          {app.holdingCount} holding{app.holdingCount !== 1 ? 's' : ''}
                        </span>
                      </div>
                    </div>

                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                      {app.sharePercent.toFixed(1)}%
                    </span>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        Amount Invested
                      </span>
                      <span className="font-display text-base font-bold text-slate-950 dark:text-white tabular-nums">
                        {formatCurrency(app.investedAmount)}
                      </span>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${accent.bar}`}
                        style={{ width: `${Math.min(100, Math.max(0, app.sharePercent))}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              {summary.applicationCount} active application
              {summary.applicationCount !== 1 ? 's' : ''} · {summary.holdingCount} holding
              {summary.holdingCount !== 1 ? 's' : ''}
            </span>
            <div className="flex items-center gap-2">
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                Overall Total Invested:
              </span>
              <span className="font-display font-bold text-slate-950 dark:text-white tabular-nums">
                {formatCurrency(summary.totalInvested)}
              </span>
            </div>
          </div>
        </>
      )}
    </section>
  );
};

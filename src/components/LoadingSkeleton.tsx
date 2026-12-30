import React from 'react';

export const PageLoadingSkeleton: React.FC = () => {
  return (
    <div
      className="space-y-5 animate-pulse pb-8"
      role="status"
      aria-label="Loading view"
    >
      {/* Header skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="h-7 w-44 rounded-xl bg-slate-200 dark:bg-slate-800/80" />
          <div className="h-4 w-64 max-w-full rounded-lg bg-slate-200/70 dark:bg-slate-800/50" />
        </div>
        <div className="h-11 w-full sm:w-40 rounded-xl bg-slate-200 dark:bg-slate-800/80" />
      </div>

      {/* Summary card skeleton */}
      <div className="rounded-3xl bg-white dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800/90 p-5 sm:p-7 space-y-3">
        <div className="h-3 w-36 rounded bg-slate-200 dark:bg-slate-800/70" />
        <div className="h-9 w-48 rounded-xl bg-slate-200 dark:bg-slate-800/90" />
        <div className="h-3 w-56 max-w-full rounded bg-slate-200/70 dark:bg-slate-800/50" />
      </div>

      {/* Charts / grid skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-2xl bg-white dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800/90 p-5 h-72 flex flex-col justify-between">
          <div className="h-5 w-44 rounded bg-slate-200 dark:bg-slate-800/80" />
          <div className="h-48 w-full rounded-xl bg-slate-100 dark:bg-slate-900/70" />
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800/90 p-5 h-72 flex flex-col justify-between">
          <div className="h-5 w-36 rounded bg-slate-200 dark:bg-slate-800/80" />
          <div className="h-40 w-40 mx-auto rounded-full bg-slate-100 dark:bg-slate-900/70" />
          <div className="h-4 w-full rounded bg-slate-200/70 dark:bg-slate-800/50" />
        </div>
      </div>
    </div>
  );
};

export const AuthLoadingFallback: React.FC = () => {
  return (
    <div
      className="min-h-dvh flex flex-col items-center justify-center bg-[#f8fafc] dark:bg-[#08090d] text-slate-500 dark:text-slate-400 p-6"
      role="status"
      aria-label="Loading FridayTrack"
    >
      <div className="h-10 w-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center mb-3 animate-pulse">
        <div className="h-4 w-4 rounded-full bg-indigo-500" />
      </div>
      <span className="text-xs font-semibold tracking-wider uppercase">
        Loading FridayTrack...
      </span>
    </div>
  );
};

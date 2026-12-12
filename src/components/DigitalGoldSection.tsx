import React from 'react';
import { Coins, History, PlusCircle, MinusCircle } from 'lucide-react';
import type { ConsolidatedHolding } from '../utils/consolidation';
import type { DigitalGoldSummary } from '../utils/portfolioFilters';
import { AssetLogo } from './AssetLogo';

interface DigitalGoldSectionProps {
  summary: DigitalGoldSummary;
  holdings: ConsolidatedHolding[];
  formatCurrency: (val: number) => string;
  onBuyGold?: (holding: ConsolidatedHolding) => void;
  onSellGold?: (holding: ConsolidatedHolding) => void;
  onViewTransactions?: (holding: ConsolidatedHolding) => void;
}

const formatGrams = (val: number): string => {
  return `${val.toLocaleString('en-IN', { maximumFractionDigits: 4 })} g`;
};

export const DigitalGoldSection: React.FC<DigitalGoldSectionProps> = ({
  summary,
  holdings,
  formatCurrency,
  onBuyGold,
  onSellGold,
  onViewTransactions,
}) => {
  return (
    <section className="rounded-2xl bg-white dark:bg-[#0c0f16] border border-amber-500/30 p-5 sm:p-6 shadow-sm space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-500/15 pb-3.5">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-500 flex items-center justify-center shrink-0">
            <Coins className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-amber-100 m-0">
              Digital Gold Portfolio
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0 mt-0.5 font-medium">
              Accumulated gold weight in grams, purchase cost, and provider breakdown
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-[11px] font-semibold self-start sm:self-auto">
          {summary.providerCount} Provider{summary.providerCount !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Acquisition & Weight Metrics Grid (Amount Invested & Grams ONLY) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl bg-amber-500/[0.04] dark:bg-[#14110b] border border-amber-500/20 p-3.5 sm:p-4">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-amber-200/65">
            Net Gold Quantity
          </span>
          <span className="block font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-amber-300 tabular-nums tracking-tight mt-1">
            {formatGrams(summary.remainingGrams)}
          </span>
        </div>

        <div className="rounded-xl bg-slate-50/80 dark:bg-[#111520] border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Avg Price / Gram
          </span>
          <span className="block font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white tabular-nums tracking-tight mt-1">
            {formatCurrency(summary.avgPricePerGram)}
          </span>
        </div>

        <div className="rounded-xl bg-slate-50/80 dark:bg-[#111520] border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Total Accumulated
          </span>
          <span className="block font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white tabular-nums tracking-tight mt-1">
            {formatGrams(summary.totalPurchasedGrams)}
          </span>
        </div>

        <div className="rounded-xl bg-slate-50/80 dark:bg-[#111520] border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Number of Purchases
          </span>
          <span className="block font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white tabular-nums tracking-tight mt-1">
            {summary.purchaseCount}
          </span>
        </div>
      </div>

      {/* Provider Breakdown Cards */}
      {holdings.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 font-medium">
          No active Digital Gold holdings yet. Use Add Investment to record a Digital Gold purchase.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {holdings.map((h) => {
            const buysCount = h.transactions.filter((t) => t.type === 'BUY').length;
            const accumulatedGrams =
              buysCount > 0
                ? h.transactions
                    .filter((t) => t.type === 'BUY')
                    .reduce((s, t) => s + (t.quantity || 0), 0)
                : h.totalBuyQuantity || h.currentQuantity;

            return (
              <div
                key={h.holdingKey}
                className="rounded-xl bg-slate-50/70 dark:bg-[#111520] border border-slate-200/80 dark:border-amber-500/20 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <AssetLogo asset={h} size="md" />
                    <div className="min-w-0">
                      <h4 className="font-display text-xs sm:text-sm font-semibold text-slate-900 dark:text-white m-0 truncate">
                        {h.broker}
                      </h4>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate block">
                        {h.assetName}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="block text-[10px] uppercase tracking-wider font-medium text-slate-400">
                      Amount Invested
                    </span>
                    <span className="block font-display text-sm font-bold text-slate-950 dark:text-amber-300 tabular-nums tracking-tight">
                      {formatCurrency(h.investedAmount)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-200/70 dark:border-slate-800/80 text-[11px]">
                  <div>
                    <span className="block text-[9px] uppercase font-bold text-slate-400">
                      Held Grams
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatGrams(h.currentQuantity)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[9px] uppercase font-bold text-slate-400">
                      Avg Price / g
                    </span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                      {formatCurrency(h.averageBuyPrice || 0)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="block text-[9px] uppercase font-bold text-slate-400">
                      Purchases · Total
                    </span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                      {buysCount || 1} · {formatGrams(accumulatedGrams)}
                    </span>
                  </div>
                </div>

                {(onBuyGold || onSellGold || onViewTransactions) && (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/80">
                    {onViewTransactions && (
                      <button
                        type="button"
                        onClick={() => onViewTransactions(h)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>{h.txCount} Tx</span>
                      </button>
                    )}
                    <div className="flex items-center gap-1.5 ml-auto">
                      {onBuyGold && (
                        <button
                          type="button"
                          onClick={() => onBuyGold(h)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold cursor-pointer transition-colors"
                        >
                          <PlusCircle className="w-3 h-3" />
                          <span>Buy</span>
                        </button>
                      )}
                      {onSellGold && (
                        <button
                          type="button"
                          onClick={() => onSellGold(h)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer transition-colors"
                        >
                          <MinusCircle className="w-3 h-3" />
                          <span>Sell</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

import React, { useState } from 'react';
import { Coins, History, PlusCircle, MinusCircle } from 'lucide-react';
import type { ConsolidatedHolding } from '../utils/consolidation';
import type { DigitalGoldSummary, PreciousMetalSummary } from '../utils/portfolioFilters';
import { formatCommodityWeight, type CommodityDisplayUnit } from '../utils/commodityForm';
import { AssetLogo } from './AssetLogo';

interface DigitalGoldSectionProps {
  metalType?: 'Digital Gold' | 'Digital Silver';
  summary: PreciousMetalSummary | DigitalGoldSummary;
  holdings: ConsolidatedHolding[];
  formatCurrency: (val: number) => string;
  onBuyGold?: (holding: ConsolidatedHolding) => void;
  onSellGold?: (holding: ConsolidatedHolding) => void;
  onViewTransactions?: (holding: ConsolidatedHolding) => void;
}

const DISPLAY_UNITS: { label: string; value: CommodityDisplayUnit }[] = [
  { label: 'Auto', value: 'auto' },
  { label: 'g', value: 'g' },
  { label: 'mg', value: 'mg' },
];

export const DigitalGoldSection: React.FC<DigitalGoldSectionProps> = ({
  metalType = 'Digital Gold',
  summary,
  holdings,
  formatCurrency,
  onBuyGold,
  onSellGold,
  onViewTransactions,
}) => {
  const [displayUnit, setDisplayUnit] = useState<CommodityDisplayUnit>('auto');
  const isSilver = metalType === 'Digital Silver';

  const extended = summary as Partial<PreciousMetalSummary>;
  const totalAcquisitionCost =
    typeof extended.totalAcquisitionCost === 'number'
      ? extended.totalAcquisitionCost
      : summary.totalInvested;
  const totalCharges =
    typeof extended.totalCharges === 'number' ? extended.totalCharges : 0;
  const hasAvgPrice =
    typeof extended.hasAvailableAvgPrice === 'boolean'
      ? extended.hasAvailableAvgPrice
      : summary.avgPricePerGram > 0 && summary.remainingGrams > 0;

  return (
    <section
      className={`rounded-2xl bg-white dark:bg-[#0c0f16] p-5 sm:p-6 shadow-sm space-y-5 ${
        isSilver
          ? 'border border-slate-400/35 dark:border-slate-500/35'
          : 'border border-amber-500/30'
      }`}
    >
      {/* Header */}
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b ${
          isSilver ? 'border-slate-400/20' : 'border-amber-500/15'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border ${
              isSilver
                ? 'bg-slate-400/15 border-slate-400/30 text-slate-600 dark:text-slate-300'
                : 'bg-amber-500/15 border-amber-500/30 text-amber-500'
            }`}
          >
            <Coins className="w-5 h-5" />
          </div>
          <div>
            <h3
              className={`font-display text-sm sm:text-base font-semibold tracking-tight m-0 ${
                isSilver
                  ? 'text-slate-900 dark:text-slate-100'
                  : 'text-slate-900 dark:text-amber-100'
              }`}
            >
              {metalType} Portfolio
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0 mt-0.5 font-medium">
              Accumulated {isSilver ? 'silver' : 'gold'} weight, weighted purchase cost, and provider breakdown
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          {/* Weight Unit Switcher */}
          <div
            role="group"
            aria-label={`${metalType} weight display unit`}
            className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 dark:bg-[#111520] border border-slate-200 dark:border-slate-800 p-0.5"
          >
            {DISPLAY_UNITS.map((u) => {
              const active = displayUnit === u.value;
              return (
                <button
                  key={u.value}
                  type="button"
                  onClick={() => setDisplayUnit(u.value)}
                  className={`px-2.5 py-1.5 sm:px-2 sm:py-1 rounded-md text-[10px] font-bold transition-colors cursor-pointer min-h-[36px] sm:min-h-[28px] ${
                    active
                      ? isSilver
                        ? 'bg-slate-700 text-white dark:bg-slate-200 dark:text-slate-900'
                        : 'bg-amber-500 text-white dark:bg-amber-400 dark:text-slate-950'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {u.label}
                </button>
              );
            })}
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-[11px] font-semibold ${
              isSilver
                ? 'bg-slate-400/10 border-slate-400/30 text-slate-700 dark:text-slate-200'
                : 'bg-amber-500/10 border-amber-500/25 text-amber-700 dark:text-amber-300'
            }`}
          >
            {summary.providerCount} Provider{summary.providerCount !== 1 ? 's' : ''}
          </span>
        </div>
      </div>

      {/* Acquisition & Weight Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <div
          className={`rounded-xl p-3.5 sm:p-4 border ${
            isSilver
              ? 'bg-slate-400/[0.06] dark:bg-[#111520] border-slate-400/25'
              : 'bg-amber-500/[0.04] dark:bg-[#14110b] border-amber-500/20'
          }`}
        >
          <span
            className={`block text-[10px] font-semibold uppercase tracking-wider ${
              isSilver
                ? 'text-slate-500 dark:text-slate-300/75'
                : 'text-slate-500 dark:text-amber-200/65'
            }`}
          >
            Net {isSilver ? 'Silver' : 'Gold'} Held
          </span>
          <span
            className={`block font-display text-lg sm:text-xl font-bold tabular-nums tracking-tight mt-1 ${
              isSilver
                ? 'text-slate-950 dark:text-slate-100'
                : 'text-slate-950 dark:text-amber-300'
            }`}
          >
            {formatCommodityWeight(summary.remainingGrams, displayUnit)}
          </span>
        </div>

        <div className="rounded-xl bg-slate-50/80 dark:bg-[#111520] border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Avg Price / Gram
          </span>
          <span className="block font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white tabular-nums tracking-tight mt-1">
            {hasAvgPrice && summary.avgPricePerGram > 0
              ? formatCurrency(summary.avgPricePerGram)
              : '—'}
          </span>
        </div>

        <div className="rounded-xl bg-slate-50/80 dark:bg-[#111520] border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Total Accumulated
          </span>
          <span className="block font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white tabular-nums tracking-tight mt-1">
            {formatCommodityWeight(summary.totalPurchasedGrams, displayUnit)}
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

        <div className="col-span-2 sm:col-span-1 rounded-xl bg-slate-50/80 dark:bg-[#111520] border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Total Amount Invested
          </span>
          <span className="block font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white tabular-nums tracking-tight mt-1">
            {formatCurrency(summary.totalInvested)}
          </span>
          {totalCharges > 0 && (
            <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate">
              Cost: {formatCurrency(totalAcquisitionCost)} + Charges: {formatCurrency(totalCharges)}
            </span>
          )}
        </div>
      </div>

      {/* Provider Breakdown Cards */}
      {holdings.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 font-medium">
          No active {metalType} holdings yet. Use Add Investment to record a {metalType} purchase.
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
                className={`rounded-xl bg-slate-50/70 dark:bg-[#111520] border p-4 space-y-3 ${
                  isSilver
                    ? 'border-slate-200/80 dark:border-slate-700/60'
                    : 'border-slate-200/80 dark:border-amber-500/20'
                }`}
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
                    <span
                      className={`block font-display text-sm font-bold tabular-nums tracking-tight ${
                        isSilver
                          ? 'text-slate-950 dark:text-slate-100'
                          : 'text-slate-950 dark:text-amber-300'
                      }`}
                    >
                      {formatCurrency(h.investedAmount)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-200/70 dark:border-slate-800/80 text-[11px]">
                  <div>
                    <span className="block text-[9px] uppercase font-bold text-slate-400">
                      Held Weight
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatCommodityWeight(h.currentQuantity, displayUnit)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[9px] uppercase font-bold text-slate-400">
                      Avg Price / g
                    </span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                      {h.averageBuyPrice > 0 ? formatCurrency(h.averageBuyPrice) : '—'}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="block text-[9px] uppercase font-bold text-slate-400">
                      Purchases · Total
                    </span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                      {buysCount || 1} · {formatCommodityWeight(accumulatedGrams, displayUnit)}
                    </span>
                  </div>
                </div>

                {(onBuyGold || onSellGold || onViewTransactions) && (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/80">
                    {onViewTransactions && (
                      <button
                        type="button"
                        onClick={() => onViewTransactions(h)}
                        className={`inline-flex items-center gap-1 text-[11px] font-bold hover:underline cursor-pointer min-h-[38px] sm:min-h-[32px] py-1 ${
                          isSilver
                            ? 'text-slate-600 dark:text-slate-300'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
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
                          className="inline-flex items-center gap-1 px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold cursor-pointer transition-colors min-h-[38px] sm:min-h-[32px]"
                        >
                          <PlusCircle className="w-3 h-3" />
                          <span>Buy</span>
                        </button>
                      )}
                      {onSellGold && (
                        <button
                          type="button"
                          onClick={() => onSellGold(h)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer transition-colors min-h-[38px] sm:min-h-[32px]"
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

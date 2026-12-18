import React, { useState, useMemo } from 'react';
import { useApp } from '../contexts/AppContext';
import { usePortfolio } from '../hooks/usePortfolio';
import {
  Briefcase,
  Plus,
  PieChart as PieChartIcon,
  Layers,
  ArrowUpRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { InvestmentModal } from '../components/InvestmentModal';
import { AssetLogo } from '../components/AssetLogo';
import { PortfolioCategoryTabs } from '../components/PortfolioCategoryTabs';
import { DigitalGoldSection } from '../components/DigitalGoldSection';
import { ApplicationBreakdownSection } from '../components/ApplicationBreakdownSection';
import { getAssetTypeBadgeStyle } from '../utils/badgeStyles';
import {
  isDemoInvestment,
  isDemoTransaction,
} from '../services/portfolioCalculationService';
import {
  getConsolidatedHoldings,
  isHoldingActive,
  formatQuantityWithUnit,
} from '../utils/consolidation';
import { generatePortfolioSnapshots } from '../services/portfolioSnapshotService';
import {
  computeApplicationBreakdown,
  computeCategoryAllocation,
  computeCategoryOverviewSummary,
  computePreciousMetalSummary,
  getPortfolioCategoryCounts,
  isUSStockHolding,
  matchesPortfolioCategoryTab,
  type PortfolioCategoryTab,
} from '../utils/portfolioFilters';
import { isDigitalGoldOrSilverType } from '../utils/commodityForm';

type ChartRange = '1M' | '3M' | '6M' | '1Y' | 'ALL';

const CHART_RANGES: ChartRange[] = ['1M', '3M', '6M', '1Y', 'ALL'];

export const Dashboard: React.FC = () => {
  const {
    formatCurrency,
    navigateTo,
    investments,
    transactions: allTransactions,
    marketPrices,
    dataTypeFilter,
    ownerFilter,
  } = useApp();

  const { holdings } = usePortfolio();

  const [selectedCategory, setSelectedCategory] = useState<PortfolioCategoryTab>('All');
  const [chartRange, setChartRange] = useState<ChartRange>('ALL');
  const [isAssetModalOpen, setIsAssetModalOpen] = useState(false);

  // Filter raw investments & transactions by active global dataTypeFilter and ownerFilter
  const filteredInvs = useMemo(() => {
    return investments.filter((inv) => {
      const isDemo = isDemoInvestment(inv);
      if (dataTypeFilter === 'Real' && isDemo) return false;
      if (dataTypeFilter === 'Demo' && !isDemo) return false;
      if (ownerFilter !== 'All' && inv.owner !== ownerFilter) return false;
      return true;
    });
  }, [investments, dataTypeFilter, ownerFilter]);

  const filteredTxs = useMemo(() => {
    return allTransactions.filter((tx) => {
      const isDemo = isDemoTransaction(tx, investments);
      if (dataTypeFilter === 'Real' && isDemo) return false;
      if (dataTypeFilter === 'Demo' && !isDemo) return false;
      const parent = investments.find((inv) => inv.id === tx.investmentId);
      if (parent && ownerFilter !== 'All' && parent.owner !== ownerFilter) return false;
      return true;
    });
  }, [allTransactions, investments, dataTypeFilter, ownerFilter]);

  // Consolidated holdings & active holdings (single source of truth)
  const consolidatedHoldings = useMemo(() => {
    return getConsolidatedHoldings(holdings, allTransactions, marketPrices);
  }, [holdings, allTransactions, marketPrices]);

  const activeHoldings = useMemo(() => {
    return consolidatedHoldings.filter(isHoldingActive);
  }, [consolidatedHoldings]);

  // Category tab counts across active holdings
  const categoryCounts = useMemo(() => {
    return getPortfolioCategoryCounts(activeHoldings);
  }, [activeHoldings]);

  // Shared overview summary (Total Amount Invested ONLY)
  const overviewSummary = useMemo(() => {
    return computeCategoryOverviewSummary({
      activeHoldings,
      selectedCategory,
    });
  }, [activeHoldings, selectedCategory]);

  // Category-filtered active holdings
  const categoryActiveHoldings = useMemo(() => {
    return activeHoldings.filter((h) =>
      matchesPortfolioCategoryTab(h, selectedCategory)
    );
  }, [activeHoldings, selectedCategory]);

  // Digital Gold & Digital Silver dedicated metrics (active + sold tx counts, accumulated grams)
  const digitalGoldConsolidated = useMemo(() => {
    return consolidatedHoldings.filter((h) =>
      matchesPortfolioCategoryTab(h, 'Digital Gold')
    );
  }, [consolidatedHoldings]);

  const digitalGoldSummary = useMemo(() => {
    return computePreciousMetalSummary(digitalGoldConsolidated, 'Digital Gold');
  }, [digitalGoldConsolidated]);

  const digitalSilverConsolidated = useMemo(() => {
    return consolidatedHoldings.filter((h) =>
      matchesPortfolioCategoryTab(h, 'Digital Silver')
    );
  }, [consolidatedHoldings]);

  const digitalSilverSummary = useMemo(() => {
    return computePreciousMetalSummary(digitalSilverConsolidated, 'Digital Silver');
  }, [digitalSilverConsolidated]);

  // Category-filtered raw investments & transactions for invested-capital timeline
  const categoryFilteredInvs = useMemo(() => {
    return filteredInvs.filter((inv) =>
      matchesPortfolioCategoryTab(inv, selectedCategory)
    );
  }, [filteredInvs, selectedCategory]);

  const categoryFilteredTxs = useMemo(() => {
    const invIds = new Set(categoryFilteredInvs.map((inv) => inv.id));
    return filteredTxs.filter((tx) => invIds.has(tx.investmentId));
  }, [filteredTxs, categoryFilteredInvs]);

  // Historical snapshots of invested capital for selected category & range
  const chartSeries = useMemo(() => {
    if (categoryFilteredInvs.length === 0) return [];

    const snapshots = generatePortfolioSnapshots({
      investments: categoryFilteredInvs,
      transactions: categoryFilteredTxs,
      dateFilter: chartRange === 'ALL' ? 'all-time' : chartRange,
    });

    return snapshots.map((s) => ({
      date: s.displayDate,
      rawDate: s.date,
      investedAmount: s.investedCapital,
    }));
  }, [categoryFilteredInvs, categoryFilteredTxs, chartRange]);

  // Asset allocation breakdown strictly by Amount Invested
  const allocationData = useMemo(() => {
    return computeCategoryAllocation({
      activeHoldings,
      selectedCategory,
    });
  }, [activeHoldings, selectedCategory]);

  // Investment application breakdown strictly by Amount Invested
  const applicationBreakdown = useMemo(() => {
    return computeApplicationBreakdown({
      activeHoldings,
      selectedCategory,
    });
  }, [activeHoldings, selectedCategory]);

  // Top Holdings sorted strictly by largest Amount Invested
  const topHoldings = useMemo(() => {
    return [...categoryActiveHoldings]
      .sort((a, b) => (b.investedAmount ?? 0) - (a.investedAmount ?? 0))
      .slice(0, 6);
  }, [categoryActiveHoldings]);

  return (
    <div className="space-y-6 animate-slide-in pb-10 font-sans">
      {/* 1. Dashboard Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white m-0">
            Dashboard
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 mb-0 font-medium">
            Acquisition cost across your active holdings
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setIsAssetModalOpen(true)}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm shadow-sm transition-all cursor-pointer whitespace-nowrap active:scale-95 min-h-[44px]"
          >
            <Plus className="h-4 w-4" />
            <span>Add Investment</span>
          </button>
        </div>
      </div>

      {/* 2. Single Financial Summary Card: TOTAL AMOUNT INVESTED */}
      <section
        className={`rounded-3xl bg-white dark:bg-[#0b0e14] p-5 sm:p-7 shadow-sm transition-colors ${
          selectedCategory === 'Digital Gold'
            ? 'border border-amber-500/35'
            : selectedCategory === 'Digital Silver'
              ? 'border border-slate-400/40'
              : 'border border-slate-200 dark:border-slate-800/90'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400 block">
              Total Amount Invested
            </span>
            <div className="font-display tabular-nums text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white mt-2">
              {formatCurrency(overviewSummary.totalInvested)}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-2 mb-0">
              Acquisition cost of currently held investments
              {selectedCategory !== 'All' ? ` in ${selectedCategory}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-3 self-start md:self-center">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#121621] border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300">
              <Briefcase
                className={`w-3.5 h-3.5 ${
                  selectedCategory === 'Digital Gold' ? 'text-amber-500' : 'text-emerald-500'
                }`}
              />
              <span>
                <strong className="text-slate-900 dark:text-white tabular-nums">
                  {overviewSummary.activeCount}
                </strong>{' '}
                active holding{overviewSummary.activeCount !== 1 ? 's' : ''}
                {selectedCategory !== 'All' ? ` in ${selectedCategory}` : ''}
              </span>
            </span>
            <div
              className={`hidden sm:flex p-3 rounded-2xl shrink-0 border ${
                selectedCategory === 'Digital Gold'
                  ? 'bg-amber-500/10 border-amber-500/25 text-amber-500'
                  : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500'
              }`}
            >
              <Layers className="w-5 h-5" />
            </div>
          </div>
        </div>
      </section>

      {/* 5. Shared Portfolio Category Tabs */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <PortfolioCategoryTabs
          value={selectedCategory}
          onChange={setSelectedCategory}
          counts={categoryCounts}
        />

        <button
          type="button"
          onClick={() => navigateTo('portfolio')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
        >
          <span>Open My Portfolio</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Dedicated Digital Gold / Digital Silver Overview when Tab Selected */}
      {selectedCategory === 'Digital Gold' && (
        <DigitalGoldSection
          metalType="Digital Gold"
          summary={digitalGoldSummary}
          holdings={categoryActiveHoldings}
          formatCurrency={formatCurrency}
        />
      )}
      {selectedCategory === 'Digital Silver' && (
        <DigitalGoldSection
          metalType="Digital Silver"
          summary={digitalSilverSummary}
          holdings={categoryActiveHoldings}
          formatCurrency={formatCurrency}
        />
      )}

      {/* 4. Amount Invested Chart + 5. Asset Allocation Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 4. Amount Invested Over Time (2/3 width on desktop) */}
        <section className="lg:col-span-2 rounded-2xl bg-white dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800/90 p-5 sm:p-6 shadow-sm flex flex-col justify-between space-y-4 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-3">
            <div>
              <h3 className="font-display text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-white m-0">
                Amount Invested Over Time
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 m-0 mt-0.5 font-medium">
                Cumulative active acquisition cost for {selectedCategory === 'All' ? 'all holdings' : selectedCategory}
              </p>
            </div>

            <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-[#10141e] border border-slate-200 dark:border-slate-800 p-1 self-start sm:self-auto">
              {CHART_RANGES.map((range) => {
                const active = chartRange === range;
                return (
                  <button
                    key={range}
                    type="button"
                    onClick={() => setChartRange(range)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border ${active
                      ? 'bg-emerald-500/15 dark:bg-[#0e1f17] text-slate-950 dark:text-white border-emerald-500/75 dark:border-emerald-400/65'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                  >
                    {range}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-[260px] sm:h-[300px] w-full">
            {chartSeries.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4">
                <Layers className="w-8 h-8 text-slate-400 dark:text-slate-600 mb-2" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300 m-0">
                  No invested capital history yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-500 mt-1 max-w-sm">
                  {categoryActiveHoldings.length === 0
                    ? `No active holdings in ${selectedCategory}.`
                    : 'Record purchases or holdings to visualize invested capital over time.'}
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%" debounce={50}>
                <AreaChart
                  data={chartSeries}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="investedAmountGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(148, 163, 184, 0.14)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: '#94a3b8' }}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={28}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#94a3b8' }}
                    tickLine={false}
                    axisLine={false}
                    width={72}
                    tickFormatter={(val: number) => formatCurrency(val)}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f131d',
                      borderColor: '#1e293b',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#f8fafc',
                    }}
                    formatter={(val) => [
                      formatCurrency(Number(val) || 0),
                      'Amount Invested',
                    ]}
                    labelStyle={{ color: '#94a3b8', fontWeight: 600, marginBottom: '4px' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="investedAmount"
                    stroke="#10b981"
                    strokeWidth={2.25}
                    fillOpacity={1}
                    fill="url(#investedAmountGrad)"
                    name="investedAmount"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* 5. Asset Allocation Based on Amount Invested (1/3 width on desktop) */}
        <section className="rounded-2xl bg-white dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800/90 p-5 sm:p-6 shadow-sm flex flex-col space-y-4 min-w-0">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-3">
            <div className="flex items-center gap-2">
              <PieChartIcon className="w-4 h-4 text-emerald-500 shrink-0" />
              <h3 className="font-display text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-white m-0">
                Asset Allocation
              </h3>
            </div>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {selectedCategory === 'Digital Gold' || selectedCategory === 'Digital Silver'
                ? 'By Provider'
                : 'By Amount Invested'}
            </span>
          </div>

          {allocationData.slices.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
              <PieChartIcon className="w-8 h-8 text-slate-400 dark:text-slate-600 mb-2" />
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                No active holdings to allocate in {selectedCategory}.
              </p>
            </div>
          ) : (
            <>
              <div className="h-[180px] w-full">
                <ResponsiveContainer width="100%" height="100%" debounce={50}>
                  <PieChart>
                    <Pie
                      data={allocationData.slices}
                      dataKey="investedAmount"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={76}
                      paddingAngle={3}
                      stroke="none"
                      isAnimationActive={false}
                    >
                      {allocationData.slices.map((slice) => (
                        <Cell key={slice.name} fill={slice.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f131d',
                        borderColor: '#1e293b',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: '#f8fafc',
                      }}
                      formatter={(val, name) => [formatCurrency(Number(val) || 0), String(name)]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2.5 max-h-[210px] overflow-y-auto pr-1">
                {allocationData.slices.map((slice) => (
                  <div
                    key={slice.name}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50/80 dark:bg-[#10141e] border border-slate-200/70 dark:border-slate-800/80 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: slice.color }}
                      />
                      <div className="min-w-0">
                        <span className="block font-bold text-slate-900 dark:text-white truncate">
                          {slice.name}
                        </span>
                        <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                          {slice.holdingCount} holding{slice.holdingCount !== 1 ? 's' : ''}
                        </span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="block font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatCurrency(slice.investedAmount)}
                      </span>
                      <span className="block text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold tabular-nums">
                        {slice.sharePercent.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      {/* 6. Investment Application Breakdown */}
      <ApplicationBreakdownSection
        summary={applicationBreakdown}
        selectedCategory={selectedCategory}
        formatCurrency={formatCurrency}
      />

      {/* 7. Top Holdings Section */}
      <section className="rounded-2xl bg-white dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800/90 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div>
            <h3 className="font-display text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-white m-0">
              Top Holdings
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-0 font-medium">
              Largest holdings by amount invested ({selectedCategory})
            </p>
          </div>
          {categoryActiveHoldings.length > 0 && (
            <button
              type="button"
              onClick={() => navigateTo('portfolio')}
              className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              View All ({categoryActiveHoldings.length})
            </button>
          )}
        </div>

        {topHoldings.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 font-medium">
            No active holdings found in {selectedCategory}.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto w-full">
              <table className="w-full text-left border-collapse text-xs font-table">
                <thead className="bg-slate-50/70 dark:bg-[#10141e] text-slate-500 dark:text-slate-400 text-[10px] font-semibold uppercase tracking-wider border-b border-slate-200/80 dark:border-slate-800/80">
                  <tr>
                    <th className="px-4 py-3">Asset</th>
                    <th className="px-3 py-3">Symbol</th>
                    <th className="px-3 py-3">Type</th>
                    <th className="px-3 py-3 text-right">Qty</th>
                    <th className="px-3 py-3 text-right">Avg Buy Price</th>
                    <th className="px-4 py-3 text-right">Amount Invested</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-150 dark:divide-slate-800/70 font-medium">
                  {topHoldings.map((h) => {
                    const isUS = isUSStockHolding(h);

                    return (
                      <tr
                        key={h.holdingKey}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-900/50 transition-colors"
                      >
                        <td className="px-4 py-3 font-display font-semibold text-slate-900 dark:text-white max-w-[240px]">
                          <div className="flex items-center gap-3 min-w-0">
                            <AssetLogo asset={h} size="md" />
                            <span className="truncate">{h.assetName}</span>
                          </div>
                        </td>
                        <td className="px-3 py-3 font-table text-[11px] text-slate-500 dark:text-slate-400">
                          {h.symbol || '—'}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-semibold ${getAssetTypeBadgeStyle(h.displayType)}`}
                          >
                            {isUS ? 'US Stock' : h.displayType}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right font-semibold text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
                          {formatQuantityWithUnit(
                            h.currentQuantity,
                            h.category,
                            h.primaryInvestment?.weightUnit
                          )}
                        </td>
                        <td className="px-3 py-3 text-right text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                          {isDigitalGoldOrSilverType(h.category) && !(h.averageBuyPrice > 0)
                            ? '—'
                            : formatCurrency(h.averageBuyPrice || 0)}
                        </td>
                        <td className="px-4 py-3 text-right font-display font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                          {formatCurrency(h.investedAmount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Top Holdings Cards */}
            <div className="md:hidden space-y-3">
              {topHoldings.map((h) => {
                const isUS = isUSStockHolding(h);

                return (
                  <div
                    key={h.holdingKey}
                    className="rounded-xl bg-slate-50/70 dark:bg-[#10141e] border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <AssetLogo asset={h} size="md" />
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white m-0 truncate">
                            {h.assetName}
                          </h4>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                            {h.symbol || h.displayType}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${getAssetTypeBadgeStyle(h.displayType)}`}
                      >
                        {isUS ? 'US Stock' : h.displayType}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/80 text-[11px]">
                      <div>
                        <span className="block text-[9px] uppercase text-slate-400 font-bold">
                          Amount Invested
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                          {formatCurrency(h.investedAmount)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-[9px] uppercase text-slate-400 font-bold">
                          Quantity
                        </span>
                        <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                          {formatQuantityWithUnit(h.currentQuantity, h.category)}
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="block text-[9px] uppercase text-slate-400 font-bold">
                          Avg Purchase Price
                        </span>
                        <span className="text-slate-600 dark:text-slate-300 font-medium tabular-nums">
                          {isDigitalGoldOrSilverType(h.category) && !(h.averageBuyPrice > 0)
                            ? '—'
                            : formatCurrency(h.averageBuyPrice || 0)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Add Investment Modal */}
      <InvestmentModal
        isOpen={isAssetModalOpen}
        onClose={() => setIsAssetModalOpen(false)}
      />
    </div>
  );
};

import React, { useState, useMemo, useEffect, lazy, Suspense } from 'react';
import { useApp } from '../contexts/AppContext';
import { usePortfolio } from '../hooks/usePortfolio';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import type { Investment, Transaction } from '../types';
import {
  getConsolidatedHoldings,
  isHoldingActive,
  isHoldingSold,
  getHoldingStatusBadgeInfo,
  formatQuantityWithUnit,
} from '../utils/consolidation';
import type { ConsolidatedHolding } from '../utils/consolidation';
import {
  Wallet,
  History,
  PlusCircle,
  MinusCircle,
  Scissors,
  Edit2,
  Trash2,
  Building2,
  ArrowUpDown,
  Layers,
  PieChart as PieChartIcon,
  Plus,
  Pencil,
} from 'lucide-react';
import { isTransactionEditable } from '../services/transactionEditService';
import { getAssetTypeBadgeStyle } from '../utils/badgeStyles';
const TransactionModal = lazy(() =>
  import('../components/TransactionModal').then((m) => ({ default: m.TransactionModal }))
);
const InvestmentModal = lazy(() =>
  import('../components/InvestmentModal').then((m) => ({ default: m.InvestmentModal }))
);
const SplitModal = lazy(() =>
  import('../components/SplitModal').then((m) => ({ default: m.SplitModal }))
);
import { PlatformBadge } from '../components/PlatformBadge';
import { AssetLogo } from '../components/AssetLogo';
import { InlineDisclosureMenu } from '../components/ui/inline-disclosure-menu';
import { ContinuousPagination } from '../components/ui/continuous-pagination';
import { PortfolioCategoryTabs } from '../components/PortfolioCategoryTabs';
import { DigitalGoldSection } from '../components/DigitalGoldSection';
import {
  computeCategoryAllocation,
  computeCategoryOverviewSummary,
  computePreciousMetalSummary,
  getPortfolioCategoryCounts,
  isUSStockHolding,
  matchesPortfolioCategoryTab,
  type PortfolioCategoryTab,
} from '../utils/portfolioFilters';
import { formatCommodityWeight, isDigitalGoldOrSilverType } from '../utils/commodityForm';

export const Portfolio: React.FC = () => {
  const {
    formatCurrency,
    transactions: allTransactions,
    marketPrices,
    deleteInvestment,
    deleteTransaction,
    showToast,
  } = useApp();
  const { holdings } = usePortfolio();

  const [selectedCategory, setSelectedCategory] = useState<PortfolioCategoryTab>('All');

  // Transactions State
  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [selectedHoldingKey, setSelectedHoldingKey] = useState<string | null>(null);
  const [txModalMode, setTxModalMode] = useState<'BUY' | 'SELL'>('BUY');
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);

  // Filter & Sort States
  const [searchQuery, setSearchQuery] = useState<string>('');
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 180);
  const [assetTypeFilter, setAssetTypeFilter] = useState<string>('All');
  const [platformFilter, setPlatformFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'sold'>('all');
  const [sortOption, setSortOption] = useState<string>('highest-value');

  // Edit and Split modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingInvestment, setEditingInvestment] = useState<Investment | null>(null);
  const [isSplitModalOpen, setIsSplitModalOpen] = useState(false);
  const [selectedSplitInvestment, setSelectedSplitInvestment] = useState<Investment | null>(null);

  // Investment Details Pagination State (10 per page)
  const ITEMS_PER_PAGE = 10;
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Separate Transaction Log Pagination State (10 transactions per page)
  const TX_ITEMS_PER_PAGE = 10;
  const [txCurrentPage, setTxCurrentPage] = useState<number>(1);

  // Reset investment page to 1 whenever filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedCategory, assetTypeFilter, debouncedSearchQuery, platformFilter, statusFilter, sortOption]);

  // Reset transaction page to 1 whenever selected holding changes
  useEffect(() => {
    setTxCurrentPage(1);
  }, [selectedHoldingKey]);

  // Consolidated Holdings
  const consolidatedHoldings = useMemo(() => {
    return getConsolidatedHoldings(holdings, allTransactions, marketPrices);
  }, [holdings, allTransactions, marketPrices]);

  const selectedHolding = useMemo(() => {
    if (!selectedHoldingKey) return null;
    return consolidatedHoldings.find((h) => h.holdingKey === selectedHoldingKey) || null;
  }, [consolidatedHoldings, selectedHoldingKey]);

  // Extract unique platforms & asset types
  const availablePlatforms = useMemo(() => {
    const set = new Set<string>();
    consolidatedHoldings.forEach((h) => {
      if (h.broker) set.add(h.broker);
    });
    return Array.from(set).sort();
  }, [consolidatedHoldings]);

  const availableAssetTypes = useMemo(() => {
    const set = new Set<string>();
    consolidatedHoldings.forEach((h) => {
      const label = isUSStockHolding(h) ? 'US Stock' : h.displayType;
      if (label) set.add(label);
    });
    return Array.from(set).sort();
  }, [consolidatedHoldings]);

  // Active consolidated holdings
  const activeConsolidatedHoldings = useMemo(() => {
    return consolidatedHoldings.filter(isHoldingActive);
  }, [consolidatedHoldings]);

  // Base filtered holdings (status, platform, asset type, search — prior to category tab filter)
  const toolbarFilteredHoldings = useMemo(() => {
    return consolidatedHoldings.filter((h) => {
      if (statusFilter === 'active' && !isHoldingActive(h)) return false;
      if (statusFilter === 'sold' && !isHoldingSold(h)) return false;
      if (platformFilter !== 'All' && h.broker !== platformFilter) return false;
      if (assetTypeFilter !== 'All') {
        const label = isUSStockHolding(h) ? 'US Stock' : h.displayType;
        if (label !== assetTypeFilter && h.category !== assetTypeFilter) return false;
      }

      const query = debouncedSearchQuery.trim().toLowerCase();
      if (query) {
        const nameMatch = h.assetName.toLowerCase().includes(query);
        const symbolMatch = h.symbol ? h.symbol.toLowerCase().includes(query) : false;
        const brokerMatch = h.broker.toLowerCase().includes(query);
        if (!nameMatch && !symbolMatch && !brokerMatch) return false;
      }
      return true;
    });
  }, [consolidatedHoldings, statusFilter, platformFilter, assetTypeFilter, debouncedSearchQuery]);

  // Counts per Category Tab
  const categoryTabCounts = useMemo(() => {
    return getPortfolioCategoryCounts(toolbarFilteredHoldings);
  }, [toolbarFilteredHoldings]);

  // Holdings matching selected category tab
  const filteredHoldings = useMemo(() => {
    return toolbarFilteredHoldings.filter((h) =>
      matchesPortfolioCategoryTab(h, selectedCategory)
    );
  }, [toolbarFilteredHoldings, selectedCategory]);

  // Sort holdings (asset name, quantity, invested amount, transaction date)
  const sortedHoldings = useMemo(() => {
    return [...filteredHoldings].sort((a, b) => {
      switch (sortOption) {
        case 'highest-value':
          return (b.investedAmount ?? 0) - (a.investedAmount ?? 0);
        case 'lowest-value':
          return (a.investedAmount ?? 0) - (b.investedAmount ?? 0);
        case 'highest-quantity':
          return (
            (b.currentQuantity ?? b.totalBuyQuantity ?? 0) -
            (a.currentQuantity ?? a.totalBuyQuantity ?? 0)
          );
        case 'lowest-quantity':
          return (
            (a.currentQuantity ?? a.totalBuyQuantity ?? 0) -
            (b.currentQuantity ?? b.totalBuyQuantity ?? 0)
          );
        case 'alphabetical':
          return a.assetName.localeCompare(b.assetName);
        case 'alphabetical-reverse':
          return b.assetName.localeCompare(a.assetName);
        case 'oldest-investment':
          return new Date(a.startedDate || 0).getTime() - new Date(b.startedDate || 0).getTime();
        case 'latest-investment':
        default:
          return new Date(b.startedDate || 0).getTime() - new Date(a.startedDate || 0).getTime();
      }
    });
  }, [filteredHoldings, sortOption]);

  // Paginated Holdings (10 per page)
  const totalItems = sortedHoldings.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / ITEMS_PER_PAGE));

  const paginatedHoldings = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return sortedHoldings.slice(start, start + ITEMS_PER_PAGE);
  }, [sortedHoldings, currentPage]);

  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * ITEMS_PER_PAGE + 1;
  const endItem = Math.min(currentPage * ITEMS_PER_PAGE, totalItems);

  // Paginated Transactions (10 per page)
  const totalTxItems = selectedHolding ? selectedHolding.transactions.length : 0;
  const txTotalPages = Math.max(1, Math.ceil(totalTxItems / TX_ITEMS_PER_PAGE));

  const paginatedTransactions = useMemo(() => {
    if (!selectedHolding) return [];
    const start = (txCurrentPage - 1) * TX_ITEMS_PER_PAGE;
    return selectedHolding.transactions.slice(start, start + TX_ITEMS_PER_PAGE);
  }, [selectedHolding, txCurrentPage]);

  const txStartItem = totalTxItems === 0 ? 0 : (txCurrentPage - 1) * TX_ITEMS_PER_PAGE + 1;
  const txEndItem = Math.min(txCurrentPage * TX_ITEMS_PER_PAGE, totalTxItems);

  // Shared Overview Summary (Total Amount Invested ONLY)
  const overviewSummary = useMemo(() => {
    return computeCategoryOverviewSummary({
      activeHoldings: activeConsolidatedHoldings,
      selectedCategory,
    });
  }, [activeConsolidatedHoldings, selectedCategory]);

  // Asset Allocation derived strictly from Amount Invested
  const allocationData = useMemo(() => {
    return computeCategoryAllocation({
      activeHoldings: activeConsolidatedHoldings,
      selectedCategory,
    });
  }, [activeConsolidatedHoldings, selectedCategory]);

  // Digital Gold & Digital Silver dedicated metrics & active holdings
  const digitalGoldActiveHoldings = useMemo(() => {
    return activeConsolidatedHoldings.filter((h) =>
      matchesPortfolioCategoryTab(h, 'Digital Gold')
    );
  }, [activeConsolidatedHoldings]);

  const digitalGoldSummary = useMemo(() => {
    return computePreciousMetalSummary(
      consolidatedHoldings.filter((h) => matchesPortfolioCategoryTab(h, 'Digital Gold')),
      'Digital Gold'
    );
  }, [consolidatedHoldings]);

  const digitalSilverActiveHoldings = useMemo(() => {
    return activeConsolidatedHoldings.filter((h) =>
      matchesPortfolioCategoryTab(h, 'Digital Silver')
    );
  }, [activeConsolidatedHoldings]);

  const digitalSilverSummary = useMemo(() => {
    return computePreciousMetalSummary(
      consolidatedHoldings.filter((h) => matchesPortfolioCategoryTab(h, 'Digital Silver')),
      'Digital Silver'
    );
  }, [consolidatedHoldings]);

  const handleOpenBuy = (holding: ConsolidatedHolding) => {
    setSelectedHoldingKey(holding.holdingKey);
    setEditingTransaction(null);
    setTxModalMode('BUY');
    setIsTxModalOpen(true);
  };

  const handleOpenSell = (holding: ConsolidatedHolding) => {
    setSelectedHoldingKey(holding.holdingKey);
    setEditingTransaction(null);
    setTxModalMode('SELL');
    setIsTxModalOpen(true);
  };

  const handleOpenEditTransaction = (tx: Transaction) => {
    setEditingTransaction(tx);
    setTxModalMode(tx.type === 'SELL' ? 'SELL' : 'BUY');
    setIsTxModalOpen(true);
  };

  const handleOpenTransactions = (holding: ConsolidatedHolding) => {
    setSelectedHoldingKey(holding.holdingKey);
    setTxCurrentPage(1);
    const txElement = document.getElementById('transactions-section');
    if (txElement) {
      txElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleAddNew = () => {
    setEditingInvestment(null);
    setIsModalOpen(true);
  };

  const handleEdit = (inv: Investment) => {
    setEditingInvestment(inv);
    setIsModalOpen(true);
  };

  const handleSplit = (inv: Investment) => {
    setSelectedSplitInvestment(inv);
    setIsSplitModalOpen(true);
  };

  const handleDelete = (id: string) => {
    if (
      window.confirm(
        'Are you sure you want to delete this investment? This action cannot be undone.'
      )
    ) {
      deleteInvestment(id);
      showToast('Investment deleted successfully!', 'success');
    }
  };

  return (
    <div className="space-y-6 animate-slide-in pb-10 font-sans">
      {/* 1. Portfolio Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-500 flex items-center justify-center shrink-0">
            <Wallet className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white m-0 truncate">
              My Portfolio
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 m-0 font-medium truncate">
              Holdings, acquisition cost, and transaction history
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAddNew}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm shadow-sm transition-all cursor-pointer whitespace-nowrap active:scale-95 w-full sm:w-auto min-h-[44px]"
        >
          <Plus className="h-4 w-4" />
          <span>Add Investment</span>
        </button>
      </div>

      {/* 2. Single Financial Summary Card: TOTAL AMOUNT INVESTED */}
      <div
        className={`bg-white dark:bg-[#0b0e14] rounded-2xl p-5 sm:p-6 shadow-sm flex items-center justify-between gap-4 transition-colors ${selectedCategory === 'Digital Gold'
          ? 'border border-amber-500/35'
          : 'border border-slate-200 dark:border-slate-800/90'
          }`}
      >
        <div className="min-w-0">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
            Total Amount Invested
          </span>
          <div className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white tabular-nums mt-1.5 truncate">
            {formatCurrency(overviewSummary.totalInvested)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-1.5 mb-0 truncate">
            Across {overviewSummary.activeCount} active holding
            {overviewSummary.activeCount !== 1 ? 's' : ''}
            {selectedCategory !== 'All' ? ` (${selectedCategory})` : ''}
          </p>
        </div>
        <div
          className={`p-3 rounded-xl border shrink-0 ${selectedCategory === 'Digital Gold'
            ? 'bg-amber-500/10 border-amber-500/25 text-amber-500'
            : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500'
            }`}
        >
          <Layers className="w-5 h-5" />
        </div>
      </div>

      {/* 3. Shared Category Navigation */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <PortfolioCategoryTabs
          value={selectedCategory}
          onChange={setSelectedCategory}
          counts={categoryTabCounts}
        />
      </div>

      {/* Dedicated Digital Gold / Digital Silver Section when Category Selected */}
      {selectedCategory === 'Digital Gold' && (
        <DigitalGoldSection
          metalType="Digital Gold"
          summary={digitalGoldSummary}
          holdings={digitalGoldActiveHoldings}
          formatCurrency={formatCurrency}
          onBuyGold={handleOpenBuy}
          onSellGold={handleOpenSell}
          onViewTransactions={handleOpenTransactions}
        />
      )}
      {selectedCategory === 'Digital Silver' && (
        <DigitalGoldSection
          metalType="Digital Silver"
          summary={digitalSilverSummary}
          holdings={digitalSilverActiveHoldings}
          formatCurrency={formatCurrency}
          onBuyGold={handleOpenBuy}
          onSellGold={handleOpenSell}
          onViewTransactions={handleOpenTransactions}
        />
      )}

      {/* Asset Allocation Bar (Strictly by Amount Invested) */}
      {allocationData.slices.length > 0 && (
        <div className="bg-white dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800/90 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <PieChartIcon className="w-4 h-4 text-emerald-500 shrink-0" />
              <h3 className="font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-white m-0">
                Asset Allocation
              </h3>
            </div>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {selectedCategory === 'Digital Gold' || selectedCategory === 'Digital Silver'
                ? 'Share by Provider (Amount Invested)'
                : 'Share by Amount Invested'}
            </span>
          </div>

          <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-900 overflow-hidden flex gap-0.5">
            {allocationData.slices.map((slice) => (
              <div
                key={slice.name}
                title={`${slice.name}: ${slice.sharePercent.toFixed(1)}%`}
                style={{
                  width: `${Math.max(slice.sharePercent, 1)}%`,
                  backgroundColor: slice.color,
                }}
                className="h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full"
              />
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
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
        </div>
      )}

      {consolidatedHoldings.length === 0 ? (
        <div className="bg-white dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800/90 rounded-2xl p-8 sm:p-12 text-center shadow-sm space-y-3">
          <h3 className="text-base font-bold text-slate-900 dark:text-white m-0">
            No investments in your portfolio yet
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium max-w-sm mx-auto">
            Add your first investment to track invested capital and holding history.
          </p>
          <button
            type="button"
            onClick={handleAddNew}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition-all cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Investment</span>
          </button>
        </div>
      ) : (
        <>
          {/* 5. Search & Sorting Toolbar */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-white dark:bg-[#0b0e14] p-3.5 sm:p-4 border border-slate-200 dark:border-slate-800/90 rounded-2xl shadow-sm">
            {/* Search Input */}
            <div className="relative w-full xl:w-72 font-semibold">
              <input
                type="text"
                placeholder="Search by asset name, symbol, or broker..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent text-xs font-semibold outline-none focus:border-emerald-500/70 text-slate-950 dark:text-white dark:bg-[#10141e] placeholder-slate-400 dark:placeholder-slate-500 min-h-[44px]"
              />
              <span className="absolute left-3 top-3 text-slate-400 dark:text-slate-500 text-xs">
                🔍
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 w-full xl:w-auto">
              {/* Asset Type Filter */}
              <div className="flex items-center gap-2 font-semibold w-full sm:w-auto">
                <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 shrink-0">
                  Type
                </span>
                <select
                  value={assetTypeFilter}
                  onChange={(e) => setAssetTypeFilter(e.target.value)}
                  className="w-full sm:w-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10141e] py-2 px-3 text-xs font-semibold outline-none focus:border-emerald-500/70 text-slate-950 dark:text-white min-h-[44px]"
                >
                  <option value="All">All Types</option>
                  {availableAssetTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              {/* Platform Filter */}
              <div className="flex items-center gap-2 font-semibold w-full sm:w-auto">
                <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 flex items-center gap-1 shrink-0">
                  <Building2 className="h-3 w-3" /> Platform
                </span>
                <select
                  value={platformFilter}
                  onChange={(e) => setPlatformFilter(e.target.value)}
                  className="w-full sm:w-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10141e] py-2 px-3 text-xs font-semibold outline-none focus:border-emerald-500/70 text-slate-950 dark:text-white min-h-[44px]"
                >
                  <option value="All">All Platforms</option>
                  {availablePlatforms.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              {/* Status Filter */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#10141e] border border-slate-200/80 dark:border-slate-800 p-1 rounded-xl w-full sm:w-auto justify-between">
                {(['all', 'active', 'sold'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer text-center min-h-[40px] sm:min-h-[36px] capitalize border ${statusFilter === status
                      ? 'bg-emerald-500/15 dark:bg-[#0e1f17] text-slate-950 dark:text-white border-emerald-500/75 dark:border-emerald-400/65 shadow-sm'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                  >
                    {status === 'all' ? 'All' : status === 'active' ? 'Active' : 'Sold'}
                  </button>
                ))}
              </div>

              {/* Sorter */}
              <div className="flex items-center gap-2 font-semibold w-full sm:w-auto">
                <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 flex items-center gap-1 shrink-0">
                  <ArrowUpDown className="h-3 w-3" /> Sort
                </span>
                <select
                  value={sortOption}
                  onChange={(e) => setSortOption(e.target.value)}
                  className="w-full sm:w-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10141e] py-2 px-3 text-xs font-semibold outline-none focus:border-emerald-500/70 text-slate-950 dark:text-white min-h-[44px]"
                >
                  <option value="highest-value">Highest Invested</option>
                  <option value="lowest-value">Lowest Invested</option>
                  <option value="highest-quantity">Highest Quantity</option>
                  <option value="lowest-quantity">Lowest Quantity</option>
                  <option value="alphabetical">Asset Name A-Z</option>
                  <option value="alphabetical-reverse">Asset Name Z-A</option>
                  <option value="latest-investment">Latest Transaction</option>
                  <option value="oldest-investment">Oldest Transaction</option>
                </select>
              </div>
            </div>
          </div>

          {/* 6. Holdings Table / Mobile Cards */}
          <div className="bg-white dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800/90 rounded-2xl shadow-sm p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-3 flex-wrap gap-2">
              <h3 className="font-display text-base font-semibold tracking-tight text-slate-900 dark:text-white m-0">
                Holdings
              </h3>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {filteredHoldings.length} holding{filteredHoldings.length !== 1 ? 's' : ''}
              </span>
            </div>

            {filteredHoldings.length === 0 ? (
              <div className="py-10 text-center text-slate-500 dark:text-slate-400 font-semibold text-xs">
                No holdings match {selectedCategory === 'All' ? 'your active filters' : `category "${selectedCategory}"`}.
              </div>
            ) : (
              <>
                {/* Desktop & Tablet Holdings Table (5 Core Columns + Actions) */}
                <div className="hidden sm:block border border-slate-200 dark:border-slate-800/90 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto w-full">
                    <table className="w-full text-left border-collapse text-xs font-table font-medium">
                      <thead className="bg-slate-50/70 dark:bg-[#10141e] text-slate-500 dark:text-slate-400 text-[10px] font-semibold uppercase tracking-wider border-b border-slate-200/80 dark:border-slate-800/80">
                        <tr>
                          <th className="px-4 py-3.5">Asset Name</th>
                          <th className="px-3 py-3.5">Symbol</th>
                          <th className="px-3 py-3.5 text-right">Quantity</th>
                          <th className="px-4 py-3.5 text-right">Avg Purchase Price</th>
                          <th className="px-4 py-3.5 text-right">Amount Invested</th>
                          <th className="px-4 py-3.5 text-center">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-150 dark:divide-slate-800/70 font-medium">
                        {paginatedHoldings.map((holding) => {
                          const isActive = isHoldingActive(holding);
                          const isUS = isUSStockHolding(holding);
                          const badgeInfo = getHoldingStatusBadgeInfo(holding);

                          const menuItems = isActive
                            ? [
                              {
                                icon: <PlusCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />,
                                label: 'Buy',
                                onClick: () => handleOpenBuy(holding),
                              },
                              {
                                icon: <MinusCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />,
                                label: 'Sell',
                                onClick: () => handleOpenSell(holding),
                              },
                              {
                                icon: <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />,
                                label: 'View Transactions',
                                onClick: () => handleOpenTransactions(holding),
                              },
                              {
                                icon: <Scissors className="h-4 w-4 text-amber-600 dark:text-amber-400" />,
                                label: 'Split',
                                onClick: () => handleSplit(holding.primaryInvestment),
                              },
                              {
                                icon: <Edit2 className="h-4 w-4 text-slate-500 dark:text-slate-400" />,
                                label: 'Edit',
                                onClick: () => handleEdit(holding.primaryInvestment),
                              },
                            ]
                            : [
                              {
                                icon: <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />,
                                label: 'View Sale Details',
                                onClick: () => handleOpenTransactions(holding),
                              },
                              {
                                icon: <Edit2 className="h-4 w-4 text-slate-500 dark:text-slate-400" />,
                                label: 'Edit',
                                onClick: () => handleEdit(holding.primaryInvestment),
                              },
                            ];

                          return (
                            <tr
                              key={holding.holdingKey}
                              className="hover:bg-slate-50/70 dark:hover:bg-slate-900/50 transition-colors"
                            >
                              {/* 1. Asset Name */}
                              <td
                                className="px-4 py-3 font-display font-semibold text-slate-900 dark:text-white max-w-[240px]"
                                title={holding.assetName}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <AssetLogo asset={holding} size="md" />
                                  <div className="flex flex-col min-w-0">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className="truncate">{holding.assetName}</span>
                                      {badgeInfo.isStatusVisible && (
                                        <span
                                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${badgeInfo.colorClass}`}
                                        >
                                          {badgeInfo.label.toUpperCase()}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                      <span
                                        className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${getAssetTypeBadgeStyle(holding.displayType)}`}
                                      >
                                        {isUS ? 'US Stock' : holding.displayType}
                                      </span>
                                      <PlatformBadge name={holding.broker} />
                                    </div>
                                  </div>
                                </div>
                              </td>

                              {/* 2. Symbol */}
                              <td className="px-3 py-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                {holding.symbol || '—'}
                              </td>

                              {/* 3. Quantity */}
                              <td className="px-3 py-3 text-right font-bold text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
                                {formatQuantityWithUnit(
                                  holding.currentQuantity,
                                  holding.category,
                                  holding.primaryInvestment?.weightUnit
                                )}
                              </td>

                              {/* 4. Average Purchase Price */}
                              <td className="px-4 py-3 text-right font-semibold text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                                {isDigitalGoldOrSilverType(holding.category) && !(holding.averageBuyPrice > 0)
                                  ? '—'
                                  : formatCurrency(holding.averageBuyPrice || 0)}
                              </td>

                              {/* 5. Amount Invested */}
                              <td className="px-4 py-3 text-right font-display font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                                {formatCurrency(holding.investedAmount)}
                              </td>

                              {/* Actions */}
                              <td className="px-4 py-3 text-center">
                                <InlineDisclosureMenu
                                  title="Investment Actions"
                                  ariaLabel={`Investment actions for ${holding.assetName}`}
                                  menuItems={menuItems}
                                  showDelete={true}
                                  onDelete={() => handleDelete(holding.primaryInvestment.id)}
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Mobile Cards View (< 640px) */}
                <div className="grid grid-cols-1 gap-3.5 sm:hidden">
                  {paginatedHoldings.map((holding) => {
                    const isActive = isHoldingActive(holding);
                    const isUS = isUSStockHolding(holding);
                    const badgeInfo = getHoldingStatusBadgeInfo(holding);

                    const menuItems = isActive
                      ? [
                        {
                          icon: <PlusCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />,
                          label: 'Buy',
                          onClick: () => handleOpenBuy(holding),
                        },
                        {
                          icon: <MinusCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />,
                          label: 'Sell',
                          onClick: () => handleOpenSell(holding),
                        },
                        {
                          icon: <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />,
                          label: 'View Transactions',
                          onClick: () => handleOpenTransactions(holding),
                        },
                        {
                          icon: <Scissors className="h-4 w-4 text-amber-600 dark:text-amber-400" />,
                          label: 'Split',
                          onClick: () => handleSplit(holding.primaryInvestment),
                        },
                        {
                          icon: <Edit2 className="h-4 w-4 text-slate-500 dark:text-slate-400" />,
                          label: 'Edit',
                          onClick: () => handleEdit(holding.primaryInvestment),
                        },
                      ]
                      : [
                        {
                          icon: <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />,
                          label: 'View Sale Details',
                          onClick: () => handleOpenTransactions(holding),
                        },
                        {
                          icon: <Edit2 className="h-4 w-4 text-slate-500 dark:text-slate-400" />,
                          label: 'Edit',
                          onClick: () => handleEdit(holding.primaryInvestment),
                        },
                      ];

                    const quantityStr = formatQuantityWithUnit(
                      holding.currentQuantity ?? holding.totalBuyQuantity,
                      holding.category,
                      holding.primaryInvestment?.weightUnit
                    );

                    return (
                      <div
                        key={holding.holdingKey}
                        className="bg-slate-50/70 dark:bg-[#10141e] border border-slate-200 dark:border-slate-800/90 rounded-2xl p-4 space-y-3 shadow-sm"
                      >
                        {/* Card Header */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <AssetLogo asset={holding} size="md" />
                            <div className="min-w-0 flex-1">
                              <h4
                                className="font-display font-semibold text-slate-900 dark:text-white text-sm m-0 truncate"
                                title={holding.assetName}
                              >
                                {holding.assetName}
                              </h4>
                              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${getAssetTypeBadgeStyle(holding.displayType)}`}
                                >
                                  {isUS ? 'US Stock' : holding.displayType}
                                </span>
                                {holding.symbol && (
                                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono font-normal truncate">
                                    {holding.symbol}
                                  </span>
                                )}
                                {badgeInfo.isStatusVisible && (
                                  <span
                                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${badgeInfo.colorClass}`}
                                  >
                                    {badgeInfo.label.toUpperCase()}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="shrink-0 flex items-center min-h-[44px] min-w-[44px] justify-end">
                            <InlineDisclosureMenu
                              title="Investment Actions"
                              ariaLabel={`Investment actions for ${holding.assetName}`}
                              menuItems={menuItems}
                              showDelete={true}
                              onDelete={() => handleDelete(holding.primaryInvestment.id)}
                            />
                          </div>
                        </div>

                        {/* Key-Value Details Grid (Invested Amount Focus Only) */}
                        <div className="grid grid-cols-2 gap-y-2.5 gap-x-4 border-t border-slate-200/70 dark:border-slate-800/80 pt-3 text-xs font-semibold">
                          <div>
                            <span className="block text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider font-bold">
                              Amount Invested
                            </span>
                            <span className="font-extrabold text-slate-900 dark:text-white mt-0.5 block tabular-nums">
                              {formatCurrency(holding.investedAmount)}
                            </span>
                          </div>

                          <div>
                            <span className="block text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider font-bold">
                              Quantity
                            </span>
                            <span className="font-bold text-slate-800 dark:text-slate-200 mt-0.5 block tabular-nums">
                              {quantityStr}
                            </span>
                          </div>

                          <div>
                            <span className="block text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider font-bold">
                              Avg Purchase Price
                            </span>
                            <span className="font-semibold text-slate-700 dark:text-slate-300 mt-0.5 block tabular-nums">
                              {isDigitalGoldOrSilverType(holding.category) && !(holding.averageBuyPrice > 0)
                                ? '—'
                                : formatCurrency(holding.averageBuyPrice || 0)}
                            </span>
                          </div>

                          <div>
                            <span className="block text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider font-bold">
                              Platform
                            </span>
                            <div className="mt-0.5">
                              <PlatformBadge name={holding.broker} />
                            </div>
                          </div>
                        </div>

                        {/* Quick Actions Footer */}
                        <div className="flex items-center justify-between border-t border-slate-200/70 dark:border-slate-800/80 pt-2.5">
                          <button
                            type="button"
                            onClick={() => handleOpenTransactions(holding)}
                            className="text-xs text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1.5 hover:underline cursor-pointer min-h-[44px] py-1"
                          >
                            <History className="h-3.5 w-3.5" />
                            <span>
                              {holding.txCount} Transaction{holding.txCount !== 1 ? 's' : ''}
                            </span>
                          </button>

                          {isActive && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleOpenBuy(holding)}
                                className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white font-bold text-[11px] cursor-pointer hover:bg-emerald-700 transition-colors min-h-[44px]"
                              >
                                + BUY
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenSell(holding)}
                                className="px-3.5 py-2 rounded-lg bg-rose-600 text-white font-bold text-[11px] cursor-pointer hover:bg-rose-700 transition-colors min-h-[44px]"
                              >
                                SELL
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Pagination Controls */}
                {totalItems > 0 && (
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-50/50 dark:bg-[#10141e] p-4 border border-slate-200 dark:border-slate-800/90 rounded-2xl">
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Showing{' '}
                      <strong className="text-slate-900 dark:text-white font-extrabold">
                        {startItem}–{endItem}
                      </strong>{' '}
                      of{' '}
                      <strong className="text-slate-900 dark:text-white font-extrabold">
                        {totalItems}
                      </strong>
                    </div>

                    {totalPages > 1 && (
                      <ContinuousPagination
                        totalPages={totalPages}
                        value={currentPage}
                        onChange={(page) => setCurrentPage(page)}
                      />
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Transaction Activity Log Section */}
          <div
            id="transactions-section"
            className="bg-white dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800/90 rounded-2xl shadow-sm p-4 sm:p-6 space-y-4"
          >
            {!selectedHolding ? (
              <div className="py-5 px-4 text-center text-slate-400 dark:text-slate-500 font-semibold text-xs">
                <p className="font-bold text-slate-700 dark:text-slate-300 text-sm mb-1">
                  No investment selected
                </p>
                <p className="m-0 text-slate-400 dark:text-slate-500">
                  Select an investment from the actions menu to inspect its transaction history.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-150 dark:border-slate-800/80 pb-4">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white m-0 flex items-center gap-2.5 flex-wrap">
                      <AssetLogo asset={selectedHolding} size="md" />
                      <span>Transaction Activity Log</span>
                      <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                        — {selectedHolding.assetName}
                      </span>
                    </h3>
                    <p className="text-xs text-slate-400 dark:text-slate-500 m-0 mt-1 font-semibold">
                      {`${selectedHolding.displayType} · ${selectedHolding.broker} (${selectedHolding.txCount} transaction${selectedHolding.txCount !== 1 ? 's' : ''})`}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleOpenBuy(selectedHolding)}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-all cursor-pointer shadow-sm min-h-[44px]"
                    >
                      + BUY
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenSell(selectedHolding)}
                      className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs transition-all cursor-pointer shadow-sm min-h-[44px]"
                    >
                      SELL
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedHoldingKey(null)}
                      className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white font-bold text-xs transition-all cursor-pointer min-h-[44px]"
                    >
                      Clear Selection
                    </button>
                  </div>
                </div>

                {selectedHolding.transactions.length === 0 ? (
                  <div className="py-6 text-center text-slate-400 dark:text-slate-500 font-semibold text-xs">
                    No transactions recorded for {selectedHolding.assetName}.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* Desktop Transactions Table */}
                    <div className="hidden sm:block border border-slate-200 dark:border-slate-800/90 rounded-xl overflow-hidden">
                      <div className="overflow-x-auto w-full">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="bg-slate-50/70 dark:bg-[#10141e] text-slate-400 dark:text-slate-500 text-[9px] font-bold uppercase tracking-wider border-b border-slate-150 dark:border-slate-800/80">
                            <tr>
                              <th className="px-4 py-3">Date</th>
                              <th className="px-3 py-3">Type</th>
                              <th className="px-3 py-3 text-right">Quantity / Units</th>
                              <th className="px-3 py-3 text-right">Price / NAV</th>
                              <th className="px-4 py-3 text-right">Amount</th>
                              <th className="px-3 py-3 text-right">Charges</th>
                              <th className="px-3 py-3">Reference</th>
                              <th className="px-4 py-3 text-center">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-150 dark:divide-slate-800/70 font-medium">
                            {paginatedTransactions.map((tx) => (
                              <tr
                                key={tx.id}
                                className="hover:bg-slate-50/50 dark:hover:bg-slate-900/40 transition-colors"
                              >
                                <td className="px-4 py-3 font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                  {tx.date || '—'}
                                </td>
                                <td className="px-3 py-3 whitespace-nowrap">
                                  <span
                                    className={`px-2 py-0.5 rounded font-extrabold text-[9px] ${tx.type === 'BUY'
                                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                                      : tx.type === 'SELL'
                                        ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                                        : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                                      }`}
                                  >
                                    {tx.type}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap tabular-nums">
                                  {isDigitalGoldOrSilverType(selectedHolding.category)
                                    ? formatCommodityWeight(tx.quantity || 0, 'auto')
                                    : (tx.quantity?.toLocaleString('en-IN', { maximumFractionDigits: 4 }) || 0)}
                                </td>
                                <td className="px-3 py-3 text-right font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap tabular-nums">
                                  {isDigitalGoldOrSilverType(selectedHolding.category) && !(tx.price > 0)
                                    ? '—'
                                    : formatCurrency(tx.price || 0)}
                                </td>
                                <td className="px-4 py-3 text-right font-extrabold whitespace-nowrap tabular-nums">
                                  <span className="text-slate-900 dark:text-white">
                                    {formatCurrency(tx.amount || tx.quantity * tx.price)}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap font-semibold tabular-nums">
                                  {tx.charges ? formatCurrency(tx.charges) : '₹0'}
                                </td>
                                <td className="px-3 py-3 text-slate-500 dark:text-slate-400 font-mono text-[11px] whitespace-nowrap">
                                  {tx.reference || tx.notes || '—'}
                                </td>
                                <td className="px-4 py-3 text-center whitespace-nowrap">
                                  <div className="inline-flex items-center justify-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={!isTransactionEditable(tx)}
                                      onClick={() => handleOpenEditTransaction(tx)}
                                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/20 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer min-h-[32px] min-w-[32px] flex items-center justify-center"
                                      title={isTransactionEditable(tx) ? 'Edit Transaction' : 'Only BUY and SELL transactions can be edited'}
                                      aria-label="Edit transaction"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        if (
                                          window.confirm(
                                            'Are you sure you want to delete this transaction record?'
                                          )
                                        ) {
                                          await deleteTransaction(tx.id);
                                        }
                                      }}
                                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50/50 dark:hover:bg-rose-950/20 transition-all cursor-pointer min-h-[32px] min-w-[32px] flex items-center justify-center"
                                      title="Delete Transaction"
                                      aria-label="Delete transaction"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Mobile Transactions Cards */}
                    <div className="sm:hidden space-y-2.5">
                      {paginatedTransactions.map((tx) => (
                        <div
                          key={tx.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800/90 bg-slate-50/50 dark:bg-[#10141e] p-3.5 space-y-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`px-2 py-0.5 rounded font-extrabold text-[10px] shrink-0 ${tx.type === 'BUY'
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                                  : tx.type === 'SELL'
                                    ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                                    : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                                  }`}
                              >
                                {tx.type}
                              </span>
                              <span className="font-bold text-slate-700 dark:text-slate-300 truncate">
                                {tx.date || '—'}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={!isTransactionEditable(tx)}
                                onClick={() => handleOpenEditTransaction(tx)}
                                className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/20 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
                                title={isTransactionEditable(tx) ? 'Edit Transaction' : 'Only BUY and SELL transactions can be edited'}
                                aria-label="Edit transaction"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (
                                    window.confirm(
                                      'Are you sure you want to delete this transaction record?'
                                    )
                                  ) {
                                    await deleteTransaction(tx.id);
                                  }
                                }}
                                className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50/50 dark:hover:bg-rose-950/20 transition-all cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
                                title="Delete Transaction"
                                aria-label="Delete transaction"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-slate-200/70 dark:border-slate-800/70">
                            <div>
                              <span className="block text-[10px] uppercase tracking-wider font-bold text-slate-400 dark:text-slate-500">
                                Quantity
                              </span>
                              <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                                {isDigitalGoldOrSilverType(selectedHolding.category)
                                  ? formatCommodityWeight(tx.quantity || 0, 'auto')
                                  : (tx.quantity?.toLocaleString('en-IN', { maximumFractionDigits: 4 }) || 0)}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="block text-[10px] uppercase tracking-wider font-bold text-slate-400 dark:text-slate-500">
                                Amount
                              </span>
                              <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                                {formatCurrency(tx.amount || tx.quantity * tx.price)}
                              </span>
                            </div>
                            <div>
                              <span className="block text-[10px] uppercase tracking-wider font-bold text-slate-400 dark:text-slate-500">
                                Price / NAV
                              </span>
                              <span className="font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                                {isDigitalGoldOrSilverType(selectedHolding.category) && !(tx.price > 0)
                                  ? '—'
                                  : formatCurrency(tx.price || 0)}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="block text-[10px] uppercase tracking-wider font-bold text-slate-400 dark:text-slate-500">
                                Charges
                              </span>
                              <span className="font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                                {tx.charges ? formatCurrency(tx.charges) : '₹0'}
                              </span>
                            </div>
                          </div>

                          {(tx.reference || tx.notes) && (
                            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 m-0 break-all">
                              Ref: {tx.reference || tx.notes}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Transaction Activity Log Pagination Bar */}
                    {totalTxItems > 0 && (
                      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-50/50 dark:bg-[#10141e] p-4 border border-slate-200 dark:border-slate-800/80 rounded-xl">
                        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Showing{' '}
                          <strong className="text-slate-900 dark:text-white font-extrabold">
                            {txStartItem}–{txEndItem}
                          </strong>{' '}
                          of{' '}
                          <strong className="text-slate-900 dark:text-white font-extrabold">
                            {totalTxItems}
                          </strong>
                        </div>

                        {txTotalPages > 1 && (
                          <ContinuousPagination
                            totalPages={txTotalPages}
                            value={txCurrentPage}
                            onChange={(page) => setTxCurrentPage(page)}
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}

      {/* Modals (lazy-loaded on open) */}
      <Suspense fallback={null}>
        {isModalOpen && (
          <InvestmentModal
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
            investmentToEdit={editingInvestment}
          />
        )}

        {isSplitModalOpen && (
          <SplitModal
            isOpen={isSplitModalOpen}
            onClose={() => setIsSplitModalOpen(false)}
            investment={selectedSplitInvestment}
          />
        )}

        {isTxModalOpen && (
          <TransactionModal
            isOpen={isTxModalOpen}
            onClose={() => {
              setIsTxModalOpen(false);
              setEditingTransaction(null);
            }}
            holding={selectedHolding}
            initialMode={txModalMode}
            transactionToEdit={editingTransaction}
          />
        )}
      </Suspense>
    </div>
  );
};

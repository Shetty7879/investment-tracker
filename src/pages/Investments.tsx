import React, { useState, useMemo, useEffect, lazy, Suspense } from 'react';
import { useApp } from '../contexts/AppContext';
import { usePortfolio } from '../hooks/usePortfolio';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import type { Investment, Transaction } from '../types';

const InvestmentModal = lazy(() =>
  import('../components/InvestmentModal').then((m) => ({ default: m.InvestmentModal }))
);
const SplitModal = lazy(() =>
  import('../components/SplitModal').then((m) => ({ default: m.SplitModal }))
);
const TransactionModal = lazy(() =>
  import('../components/TransactionModal').then((m) => ({ default: m.TransactionModal }))
);
import { getConsolidatedHoldings, isHoldingActive, isHoldingSold, getHoldingStatusBadgeInfo, formatQuantityWithUnit } from '../utils/consolidation';
import type { ConsolidatedHolding } from '../utils/consolidation';
import {
  Briefcase,
  Plus,
  Edit2,
  ArrowUpDown,
  History,
  Building2,
  PlusCircle,
  MinusCircle,
  Scissors,
  Trash2,
  Pencil
} from 'lucide-react';
import { isTransactionEditable } from '../services/transactionEditService';
import { PlatformBadge } from '../components/PlatformBadge';
import { AssetLogo } from '../components/AssetLogo';
import { getAssetTypeBadgeStyle } from '../utils/badgeStyles';
import { InlineDisclosureMenu } from '../components/ui/inline-disclosure-menu';
import { ContinuousPagination } from '../components/ui/continuous-pagination';
import { PortfolioCategoryTabs } from '../components/PortfolioCategoryTabs';
import {
  getPortfolioCategoryCounts,
  matchesPortfolioCategoryTab,
  type PortfolioCategoryTab,
} from '../utils/portfolioFilters';
import { formatCommodityWeight, isDigitalGoldOrSilverType } from '../utils/commodityForm';

type SortOptionType =
  | 'latest-investment'
  | 'oldest-investment'
  | 'highest-value'
  | 'lowest-value'
  | 'highest-quantity'
  | 'lowest-quantity'
  | 'alphabetical'
  | 'alphabetical-reverse';

export const Investments: React.FC = () => {
  const {
    formatCurrency,
    deleteInvestment,
    deleteTransaction,
    showToast,
    transactions: allTransactions,
    marketPrices
  } = useApp();

  // Shared portfolio calculations
  const { holdings } = usePortfolio();

  // State Management
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingInvestment, setEditingInvestment] = useState<Investment | null>(null);
  const [isSplitModalOpen, setIsSplitModalOpen] = useState(false);
  const [selectedSplitInvestment, setSelectedSplitInvestment] = useState<Investment | null>(null);

  // Transactions State
  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [selectedHoldingKey, setSelectedHoldingKey] = useState<string | null>(null);
  const [txModalMode, setTxModalMode] = useState<'BUY' | 'SELL'>('BUY');
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);

  // Filter & Sort States
  const [typeFilter, setTypeFilter] = useState<PortfolioCategoryTab>('All');
  const [platformFilter, setPlatformFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'sold'>('all');
  const [sortOption, setSortOption] = useState<SortOptionType>('latest-investment');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 180);

  // Investment Details Pagination State (10 records per page)
  const ITEMS_PER_PAGE = 10;
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Separate Transaction Log Pagination State (10 transactions per page)
  const TX_ITEMS_PER_PAGE = 10;
  const [txCurrentPage, setTxCurrentPage] = useState<number>(1);

  // Reset investment page to 1 whenever any filter/sort/search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearchQuery, platformFilter, statusFilter, typeFilter, sortOption]);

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

  // Extract unique platforms for dropdown filter
  const availablePlatforms = useMemo(() => {
    const set = new Set<string>();
    consolidatedHoldings.forEach(h => {
      if (h.broker) set.add(h.broker);
    });
    return Array.from(set).sort();
  }, [consolidatedHoldings]);

  const handleEdit = (inv: Investment) => {
    setEditingInvestment(inv);
    setIsModalOpen(true);
  };

  const handleDelete = (id: string) => {
    if (window.confirm('Are you sure you want to delete this investment? This action cannot be undone.')) {
      deleteInvestment(id);
      showToast('Investment deleted successfully!', 'success');
    }
  };

  const handleAddNew = () => {
    setEditingInvestment(null);
    setIsModalOpen(true);
  };

  const handleSplit = (inv: Investment) => {
    setSelectedSplitInvestment(inv);
    setIsSplitModalOpen(true);
  };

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

  // Base filtered holdings (status, platform, search)
  const toolbarFilteredHoldings = useMemo(() => {
    return consolidatedHoldings.filter(h => {
      if (statusFilter === 'active' && !isHoldingActive(h)) return false;
      if (statusFilter === 'sold' && !isHoldingSold(h)) return false;
      if (platformFilter !== 'All' && h.broker !== platformFilter) return false;

      const query = debouncedSearchQuery.trim().toLowerCase();
      if (query) {
        const nameMatch = h.assetName.toLowerCase().includes(query);
        const symbolMatch = h.symbol ? h.symbol.toLowerCase().includes(query) : false;
        const brokerMatch = h.broker.toLowerCase().includes(query);
        if (!nameMatch && !symbolMatch && !brokerMatch) return false;
      }
      return true;
    });
  }, [consolidatedHoldings, statusFilter, platformFilter, debouncedSearchQuery]);

  const categoryTabCounts = useMemo(() => {
    return getPortfolioCategoryCounts(toolbarFilteredHoldings);
  }, [toolbarFilteredHoldings]);

  // Filter consolidated holdings by category tab
  const filteredHoldings = useMemo(() => {
    return toolbarFilteredHoldings.filter(h =>
      matchesPortfolioCategoryTab(h, typeFilter)
    );
  }, [toolbarFilteredHoldings, typeFilter]);

  // Sort holdings
  const sortedHoldings = useMemo(() => {
    return [...filteredHoldings].sort((a, b) => {
      switch (sortOption) {
        case 'highest-value': return (b.investedAmount ?? 0) - (a.investedAmount ?? 0);
        case 'lowest-value': return (a.investedAmount ?? 0) - (b.investedAmount ?? 0);
        case 'highest-quantity': return (b.currentQuantity ?? b.totalBuyQuantity ?? 0) - (a.currentQuantity ?? a.totalBuyQuantity ?? 0);
        case 'lowest-quantity': return (a.currentQuantity ?? a.totalBuyQuantity ?? 0) - (b.currentQuantity ?? b.totalBuyQuantity ?? 0);
        case 'alphabetical': return a.assetName.localeCompare(b.assetName);
        case 'alphabetical-reverse': return b.assetName.localeCompare(a.assetName);
        case 'oldest-investment': return new Date(a.startedDate || 0).getTime() - new Date(b.startedDate || 0).getTime();
        case 'latest-investment':
        default: return new Date(b.startedDate || 0).getTime() - new Date(a.startedDate || 0).getTime();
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

  return (
    <div className="space-y-6 animate-slide-in pb-8">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center shrink-0">
            <Briefcase className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white m-0 truncate">📈 Investments Portfolio</h2>
            <p className="text-xs sm:text-sm text-slate-405 dark:text-slate-500 m-0 font-medium truncate">Consolidated assets and transaction history.</p>
          </div>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleAddNew}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-650 hover:bg-indigo-700 text-white font-semibold text-sm shadow-sm hover:shadow transition-all cursor-pointer w-full sm:w-auto min-h-[44px]"
          >
            <Plus className="h-4 w-4" /> <span>Add Investment</span>
          </button>
        </div>
      </div>

      {consolidatedHoldings.length === 0 ? (
        <div className="bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-855 rounded-2xl p-8 sm:p-12 text-center shadow-sm flex flex-col items-center justify-center min-h-[300px] sm:min-h-[350px]">
          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mb-2">No investments tracked yet</h3>
          <p className="text-xs sm:text-sm text-slate-405 dark:text-slate-555 max-w-sm mx-auto mb-6 sm:mb-8 font-semibold">Start tracking your portfolio by adding your first investment.</p>
          <button
            onClick={handleAddNew}
            className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-650 hover:bg-indigo-700 text-white font-bold text-sm cursor-pointer min-h-[44px] w-full sm:w-auto"
          >
            <Plus className="h-4 w-4" /> <span>Add Investment</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4 sm:space-y-6">
          {/* Search & Sorter Toolbar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 bg-white dark:bg-[#0d0f17] p-3.5 sm:p-4 border border-slate-200 dark:border-slate-855 rounded-2xl shadow-sm">
            {/* Search Input */}
            <div className="relative w-full md:w-80 font-semibold">
              <input
                type="text"
                placeholder="Search by asset name, symbol, or platform..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent text-xs font-bold outline-none focus:border-indigo-500 text-slate-950 dark:text-white dark:bg-[#0d0f17] placeholder-slate-400 dark:placeholder-slate-550 min-h-[44px]"
              />
              <span className="absolute left-3 top-3 text-slate-400 dark:text-slate-555 text-xs">🔍</span>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 w-full md:w-auto">
              {/* Platform Filter Dropdown */}
              <div className="flex items-center gap-2 font-semibold w-full sm:w-auto">
                <span className="text-[10px] uppercase font-bold text-slate-405 dark:text-slate-555 flex items-center gap-1 shrink-0">
                  <Building2 className="h-3 w-3" /> Platform
                </span>
                <select
                  value={platformFilter}
                  onChange={e => setPlatformFilter(e.target.value)}
                  className="w-full sm:w-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent py-2 px-3 text-xs font-bold outline-none focus:border-indigo-500 text-slate-950 dark:text-white dark:bg-[#0d0f17] min-h-[44px]"
                >
                  <option value="All">All Platforms</option>
                  {availablePlatforms.map(p => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>

              {/* Status Filter (Strict order: All -> Active -> Sold) */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl w-full sm:w-auto justify-between">
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer text-center min-h-[40px] sm:min-h-[36px] ${
                    statusFilter === 'all'
                      ? 'bg-indigo-650 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('active')}
                  className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer text-center min-h-[40px] sm:min-h-[36px] ${
                    statusFilter === 'active'
                      ? 'bg-indigo-650 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Active
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('sold')}
                  className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer text-center min-h-[40px] sm:min-h-[36px] ${
                    statusFilter === 'sold'
                      ? 'bg-indigo-650 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Sold
                </button>
              </div>

              {/* Sorter */}
              <div className="flex items-center gap-2 font-semibold w-full sm:w-auto">
                <span className="text-[10px] uppercase font-bold text-slate-405 dark:text-slate-555 flex items-center gap-1 shrink-0">
                  <ArrowUpDown className="h-3 w-3" /> Sort
                </span>
                <select
                  value={sortOption}
                  onChange={e => setSortOption(e.target.value as SortOptionType)}
                  className="w-full sm:w-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent py-2 px-3 text-xs font-bold outline-none focus:border-indigo-500 text-slate-950 dark:text-white dark:bg-[#0d0f17] min-h-[44px]"
                >
                  <option value="latest-investment">Latest Transaction</option>
                  <option value="oldest-investment">Oldest Transaction</option>
                  <option value="highest-value">Highest Invested</option>
                  <option value="lowest-value">Lowest Invested</option>
                  <option value="highest-quantity">Highest Quantity</option>
                  <option value="lowest-quantity">Lowest Quantity</option>
                  <option value="alphabetical">Asset Name A-Z</option>
                  <option value="alphabetical-reverse">Asset Name Z-A</option>
                </select>
              </div>
            </div>
          </div>

          {/* Category Tabs (Consistent Portfolio Design Language) */}
          <div className="flex items-center justify-between gap-3 min-w-0 max-w-full">
            <PortfolioCategoryTabs
              value={typeFilter}
              onChange={setTypeFilter}
              counts={categoryTabCounts}
            />
          </div>

          {/* Desktop & Tablet Table View (>= 640px) */}
          <div className="hidden sm:block bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-850 rounded-2xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto w-full">
              <table className="w-full border-collapse text-left text-xs font-table font-medium">
                <colgroup>
                  <col style={{ width: '220px' }} />
                  <col style={{ width: '130px' }} />
                  <col style={{ width: '120px' }} />
                  <col style={{ width: '140px' }} />
                  <col style={{ width: '150px' }} />
                  <col style={{ width: '150px' }} />
                  <col style={{ width: '100px' }} />
                  <col style={{ width: '90px' }} />
                </colgroup>
                <thead className="bg-slate-50/50 dark:bg-slate-900/40 text-slate-405 dark:text-slate-500 text-[10px] font-bold uppercase tracking-wider border-b border-slate-150 dark:border-slate-855">
                  <tr>
                    <th className="px-6 py-4">Asset</th>
                    <th className="px-4 py-4">Category</th>
                    <th className="px-4 py-4">Type</th>
                    <th className="px-4 py-4">App / Platform</th>
                    <th className="px-4 py-4 text-right">Invested Amount</th>
                    <th className="px-4 py-4 text-right">Quantity / Units</th>
                    <th className="px-4 py-4 text-center">Age</th>
                    <th className="px-4 py-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-150 dark:divide-slate-850 font-medium">
                  {totalItems === 0 ? (
                    <tr><td colSpan={8} className="px-6 py-8 text-center text-slate-450 dark:text-slate-555">No consolidated holdings match the active filters.</td></tr>
                  ) : (
                    paginatedHoldings.map(holding => {
                      const isActive = isHoldingActive(holding);
                      const badgeInfo = getHoldingStatusBadgeInfo(holding);
                      const menuItems = isActive ? [
                        { icon: <PlusCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />, label: "Buy", onClick: () => handleOpenBuy(holding) },
                        { icon: <MinusCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />, label: "Sell", onClick: () => handleOpenSell(holding) },
                        { icon: <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />, label: "View Transactions", onClick: () => handleOpenTransactions(holding) },
                        { icon: <Scissors className="h-4 w-4 text-amber-600 dark:text-amber-400" />, label: "Split", onClick: () => handleSplit(holding.primaryInvestment) },
                        { icon: <Edit2 className="h-4 w-4 text-slate-500 dark:text-slate-400" />, label: "Edit", onClick: () => handleEdit(holding.primaryInvestment) }
                      ] : [
                        { icon: <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />, label: "View Sale Details", onClick: () => handleOpenTransactions(holding) },
                        { icon: <Edit2 className="h-4 w-4 text-slate-500 dark:text-slate-400" />, label: "Edit", onClick: () => handleEdit(holding.primaryInvestment) }
                      ];
                      return (
                        <tr key={holding.holdingKey} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/15 transition-colors">
                          <td className="px-6 py-3.5 font-display font-semibold text-slate-900 dark:text-white max-w-[220px] overflow-hidden text-ellipsis" title={holding.assetName}>
                            <div className="flex items-center gap-3">
                              <AssetLogo
                                asset={holding}
                                size="md"
                              />
                              <div className="flex flex-col min-w-0">
                                <div className="flex items-center gap-1.5 truncate">
                                  <span className="truncate">{holding.assetName}</span>
                                  {badgeInfo.isStatusVisible && (
                                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${badgeInfo.colorClass}`}>
                                      {badgeInfo.label.toUpperCase()}
                                    </span>
                                  )}
                                </div>
                                {holding.symbol && (
                                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono font-normal">
                                    {holding.symbol}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-slate-600 dark:text-slate-400">{holding.category}</td>
                          <td className="px-4 py-3.5"><span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${getAssetTypeBadgeStyle(holding.displayType)}`}>{holding.displayType}</span></td>
                          <td className="px-4 py-3.5"><PlatformBadge name={holding.broker} /></td>
                          <td className="px-4 py-3.5 text-right font-display font-bold tabular-nums text-indigo-600 dark:text-indigo-400">{formatCurrency(holding.investedAmount)}</td>
                          <td className="px-4 py-3.5 text-right font-bold text-slate-850 dark:text-slate-200">
                            {formatQuantityWithUnit(holding.currentQuantity, holding.category, holding.primaryInvestment?.weightUnit)}
                          </td>
                          <td className="px-4 py-3.5 text-center font-semibold text-slate-600 dark:text-slate-400">{holding.age}</td>
                          <td className="px-4 py-3.5 text-center">
                            <InlineDisclosureMenu title="Investment Actions" ariaLabel={`Investment actions for ${holding.assetName}`} menuItems={menuItems} showDelete={true} onDelete={() => handleDelete(holding.primaryInvestment.id)} />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card Layout (< 640px) */}
          <div className="grid grid-cols-1 gap-3.5 sm:hidden">
            {totalItems === 0 ? (
              <div className="bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-855 p-6 text-center text-slate-500 font-semibold rounded-2xl text-xs">
                No consolidated holdings match the active filters.
              </div>
            ) : (
              paginatedHoldings.map(holding => {
                const isActive = isHoldingActive(holding);
                const badgeInfo = getHoldingStatusBadgeInfo(holding);
                const menuItems = isActive ? [
                  { icon: <PlusCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />, label: "Buy", onClick: () => handleOpenBuy(holding) },
                  { icon: <MinusCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />, label: "Sell", onClick: () => handleOpenSell(holding) },
                  { icon: <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />, label: "View Transactions", onClick: () => handleOpenTransactions(holding) },
                  { icon: <Scissors className="h-4 w-4 text-amber-600 dark:text-amber-400" />, label: "Split", onClick: () => handleSplit(holding.primaryInvestment) },
                  { icon: <Edit2 className="h-4 w-4 text-slate-500 dark:text-slate-400" />, label: "Edit", onClick: () => handleEdit(holding.primaryInvestment) }
                ] : [
                  { icon: <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />, label: "View Sale Details", onClick: () => handleOpenTransactions(holding) },
                  { icon: <Edit2 className="h-4 w-4 text-slate-500 dark:text-slate-400" />, label: "Edit", onClick: () => handleEdit(holding.primaryInvestment) }
                ];

                const quantityStr = formatQuantityWithUnit(
                  holding.currentQuantity ?? holding.totalBuyQuantity,
                  holding.category,
                  holding.primaryInvestment?.weightUnit
                );

                return (
                  <div
                    key={holding.holdingKey}
                    className="bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-855 rounded-2xl p-4 space-y-3 shadow-sm hover:border-indigo-500/30 transition-all"
                  >
                    {/* Card Header: Asset Logo, Name, Type, and Action Menu */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <AssetLogo
                          asset={holding}
                          size="md"
                        />
                        <div className="min-w-0 flex-1">
                          <h4 className="font-bold text-slate-900 dark:text-white text-sm m-0 truncate" title={holding.assetName}>
                            {holding.assetName}
                          </h4>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${getAssetTypeBadgeStyle(holding.displayType)}`}>
                              {holding.displayType}
                            </span>
                            {holding.symbol && (
                              <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono font-normal truncate">
                                {holding.symbol}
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

                    {/* Key-Value Details Grid */}
                    <div className="grid grid-cols-2 gap-y-2.5 gap-x-4 border-t border-slate-100 dark:border-slate-850 pt-3 text-xs font-semibold">
                      <div>
                        <span className="block text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider font-bold">Category</span>
                        <span className="text-slate-700 dark:text-slate-300 font-semibold mt-0.5 block truncate">{holding.category}</span>
                      </div>

                      <div>
                        <span className="block text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider font-bold">Platform</span>
                        <div className="mt-0.5">
                          <PlatformBadge name={holding.broker} />
                        </div>
                      </div>

                      <div>
                        <span className="block text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider font-bold">Invested</span>
                        <span className="font-extrabold text-indigo-600 dark:text-indigo-400 mt-0.5 block">{formatCurrency(holding.investedAmount)}</span>
                      </div>

                      <div>
                        <span className="block text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider font-bold">Quantity</span>
                        <span className="font-bold text-slate-900 dark:text-white mt-0.5 block">{quantityStr}</span>
                      </div>

                      <div>
                        <span className="block text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider font-bold">Age</span>
                        <span className="font-medium text-slate-600 dark:text-slate-400 mt-0.5 block">{holding.age}</span>
                      </div>

                      <div>
                        <span className="block text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider font-bold">Status</span>
                        <div className="mt-0.5">
                          {badgeInfo.isStatusVisible ? (
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border inline-block ${badgeInfo.colorClass}`}>
                              {badgeInfo.label.toUpperCase()}
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 text-emerald-500 inline-block">
                              ACTIVE
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Quick Actions Footer */}
                    <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-850 pt-2.5">
                      <button
                        type="button"
                        onClick={() => handleOpenTransactions(holding)}
                        className="text-xs text-indigo-600 dark:text-indigo-400 font-bold flex items-center gap-1.5 hover:underline cursor-pointer min-h-[44px] py-1"
                      >
                        <History className="h-3.5 w-3.5" />
                        <span>{holding.txCount} Transaction{holding.txCount !== 1 ? 's' : ''}</span>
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
              })
            )}
          </div>

          {/* Pagination Controls BELOW Table & Cards */}
          {totalItems > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white dark:bg-[#0d0f17] p-4 border border-slate-200 dark:border-slate-855 rounded-2xl shadow-sm">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Showing <strong className="text-slate-900 dark:text-white font-extrabold">{startItem}–{endItem}</strong> of <strong className="text-slate-900 dark:text-white font-extrabold">{totalItems}</strong>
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

          {/* Transaction Activity Log Section at the VERY END of the page */}
          <div id="transactions-section" className="bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-855 rounded-2xl shadow-sm p-4 sm:p-6 space-y-4">
            {!selectedHolding ? (
              <div className="py-5 px-4 text-center text-slate-400 dark:text-slate-500 font-semibold text-xs">
                <p className="font-bold text-slate-700 dark:text-slate-300 text-sm mb-1">No investment selected</p>
                <p className="m-0 text-slate-400 dark:text-slate-500">Select an investment to view its transaction history.</p>
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-150 dark:border-slate-855 pb-4">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white m-0 flex items-center gap-2">
                      <History className="h-5 w-5 text-indigo-500" />
                      <span>Transaction Activity Log</span>
                      <span className="text-sm font-bold text-indigo-600 dark:text-indigo-400">
                        — {selectedHolding.assetName}
                      </span>
                    </h3>
                    <p className="text-xs text-slate-400 dark:text-slate-500 m-0 mt-1 font-semibold">
                      {`${selectedHolding.displayType} · ${selectedHolding.broker} (${selectedHolding.txCount} transaction${selectedHolding.txCount !== 1 ? 's' : ''})`}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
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
                  <div className="py-6 text-center text-slate-400 dark:text-slate-555 font-semibold text-xs">
                    No transactions recorded for {selectedHolding.assetName}.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* Desktop Transactions Table */}
                    <div className="hidden sm:block border border-slate-200 dark:border-slate-855 rounded-xl overflow-hidden">
                      <div className="overflow-x-auto w-full">
                        <table className="w-full text-left border-collapse text-xs">
                          <colgroup>
                            <col style={{ width: '130px' }} />
                            <col style={{ width: '100px' }} />
                            <col style={{ width: '140px' }} />
                            <col style={{ width: '140px' }} />
                            <col style={{ width: '150px' }} />
                            <col style={{ width: '110px' }} />
                            <col style={{ width: '108px' }} />
                          </colgroup>
                          <thead className="bg-slate-50/50 dark:bg-slate-900/40 text-slate-405 dark:text-slate-500 text-[9px] font-bold uppercase tracking-wider border-b border-slate-150 dark:border-slate-855">
                            <tr>
                              <th className="px-4 py-3">Date</th>
                              <th className="px-3 py-3">Type</th>
                              <th className="px-3 py-3 text-right">Quantity / Units</th>
                              <th className="px-3 py-3 text-right">Price / NAV</th>
                              <th className="px-4 py-3 text-right">Amount</th>
                              <th className="px-3 py-3 text-right">Charges</th>
                              <th className="px-4 py-3 text-center">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-150 dark:divide-slate-850 font-medium">
                            {paginatedTransactions.map((tx) => (
                              <tr key={tx.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors">
                                <td className="px-4 py-3 font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">{tx.date || '—'}</td>
                                <td className="px-3 py-3 whitespace-nowrap">
                                  <span className={`px-2 py-0.5 rounded font-extrabold text-[9px] ${
                                    tx.type === 'BUY'
                                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                                      : tx.type === 'SELL'
                                      ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                                      : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                                  }`}>
                                    {tx.type}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                  {isDigitalGoldOrSilverType(selectedHolding.category)
                                    ? formatCommodityWeight(tx.quantity || 0, 'auto')
                                    : (tx.quantity?.toLocaleString(undefined, { maximumFractionDigits: 4 }) || 0)}
                                </td>
                                <td className="px-3 py-3 text-right font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                  {isDigitalGoldOrSilverType(selectedHolding.category) && !(tx.price > 0)
                                    ? '—'
                                    : formatCurrency(tx.price || 0)}
                                </td>
                                <td className="px-4 py-3 text-right font-extrabold whitespace-nowrap">
                                  <span className={tx.type === 'BUY' ? 'text-indigo-600 dark:text-indigo-400' : 'text-emerald-600 dark:text-emerald-400'}>
                                    {formatCurrency(tx.amount || (tx.quantity * tx.price))}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap font-semibold">
                                  {tx.charges ? formatCurrency(tx.charges) : '₹0'}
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
                                        if (window.confirm('Are you sure you want to delete this transaction record?')) {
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
                          className="rounded-xl border border-slate-200 dark:border-slate-855 bg-slate-50/50 dark:bg-slate-900/40 p-3.5 space-y-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className={`px-2 py-0.5 rounded font-extrabold text-[10px] shrink-0 ${
                                tx.type === 'BUY'
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                                  : tx.type === 'SELL'
                                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                                  : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                              }`}>
                                {tx.type}
                              </span>
                              <span className="font-bold text-slate-700 dark:text-slate-300 truncate">{tx.date || '—'}</span>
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
                                  if (window.confirm('Are you sure you want to delete this transaction record?')) {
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
                              <span className="block text-[10px] uppercase tracking-wider font-bold text-slate-405 dark:text-slate-500">Quantity</span>
                              <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                                {isDigitalGoldOrSilverType(selectedHolding.category)
                                  ? formatCommodityWeight(tx.quantity || 0, 'auto')
                                  : (tx.quantity?.toLocaleString(undefined, { maximumFractionDigits: 4 }) || 0)}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="block text-[10px] uppercase tracking-wider font-bold text-slate-405 dark:text-slate-500">Amount</span>
                              <span className={`font-extrabold tabular-nums ${tx.type === 'BUY' ? 'text-indigo-600 dark:text-indigo-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                                {formatCurrency(tx.amount || (tx.quantity * tx.price))}
                              </span>
                            </div>
                            <div>
                              <span className="block text-[10px] uppercase tracking-wider font-bold text-slate-405 dark:text-slate-500">Price / NAV</span>
                              <span className="font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                                {isDigitalGoldOrSilverType(selectedHolding.category) && !(tx.price > 0)
                                  ? '—'
                                  : formatCurrency(tx.price || 0)}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="block text-[10px] uppercase tracking-wider font-bold text-slate-405 dark:text-slate-500">Charges</span>
                              <span className="font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                                {tx.charges ? formatCurrency(tx.charges) : '₹0'}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Transaction Activity Log Pagination Bar */}
                    {totalTxItems > 0 && (
                      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-50/50 dark:bg-slate-900/40 p-4 border border-slate-200 dark:border-slate-855 rounded-xl">
                        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Showing <strong className="text-slate-900 dark:text-white font-extrabold">{txStartItem}–{txEndItem}</strong> of <strong className="text-slate-900 dark:text-white font-extrabold">{totalTxItems}</strong>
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
        </div>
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

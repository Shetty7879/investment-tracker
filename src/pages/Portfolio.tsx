import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../contexts/AppContext';
import { usePortfolio } from '../hooks/usePortfolio';
import type { Investment } from '../types';
import { calculateTotalInvested, calculateMonthlyInvested, isDemoInvestment, isDemoTransaction } from '../services/portfolioCalculationService';
import { getConsolidatedHoldings, isHoldingActive, isHoldingSold, getHoldingStatusBadgeInfo, formatQuantityWithUnit } from '../utils/consolidation';
import type { ConsolidatedHolding } from '../utils/consolidation';
import { Wallet, History, PlusCircle, MinusCircle, Scissors, Edit2, Trash2, DollarSign, Building2, ArrowUpDown, Filter } from 'lucide-react';
import { getAssetTypeBadgeStyle } from '../utils/badgeStyles';
import { TransactionModal } from '../components/TransactionModal';
import { InvestmentModal } from '../components/InvestmentModal';
import { SplitModal } from '../components/SplitModal';
import { DividendModal } from '../components/DividendModal';
import { PlatformBadge } from '../components/PlatformBadge';
import { AssetLogo } from '../components/AssetLogo';
import { InlineDisclosureMenu } from '../components/ui/inline-disclosure-menu';
import { ContinuousPagination } from '../components/ui/continuous-pagination';
import { calculateHoldingDividends } from '../utils/calculations';



import { getPortfolioValuation } from '../services/portfolioValuationService';

export const Portfolio: React.FC = () => {
  const { formatCurrency, investments, transactions: allTransactions, marketPrices, dataTypeFilter, ownerFilter, deleteInvestment, deleteTransaction, showToast, dividends } = useApp();
  const { holdings } = usePortfolio();
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  // Transactions State
  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [selectedHolding, setSelectedHolding] = useState<ConsolidatedHolding | null>(null);
  const [txModalMode, setTxModalMode] = useState<'BUY' | 'SELL'>('BUY');

  // Dividend Modal state
  const [isDivModalOpen, setIsDivModalOpen] = useState(false);
  const [divModalInvestmentId, setDivModalInvestmentId] = useState<string | undefined>(undefined);

  const handleRecordDividend = (holding: ConsolidatedHolding) => {
    setDivModalInvestmentId(holding.primaryInvestment.id);
    setIsDivModalOpen(true);
  };

  // Filter & Sort States
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [platformFilter, setPlatformFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'sold'>('all');
  const [sortOption, setSortOption] = useState<string>('latest-investment');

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
  }, [selectedCategory, searchQuery, platformFilter, statusFilter, sortOption]);

  // Reset transaction page to 1 whenever selected holding changes
  useEffect(() => {
    setTxCurrentPage(1);
  }, [selectedHolding?.holdingKey]);

  // Consolidated Holdings
  const consolidatedHoldings = useMemo(() => {
    return getConsolidatedHoldings(holdings, allTransactions, marketPrices);
  }, [holdings, allTransactions, marketPrices]);

  // Extract unique platforms
  const availablePlatforms = useMemo(() => {
    const set = new Set<string>();
    consolidatedHoldings.forEach(h => {
      if (h.broker) set.add(h.broker);
    });
    return Array.from(set).sort();
  }, [consolidatedHoldings]);

  // Active consolidated holdings
  const activeConsolidatedHoldings = useMemo(() => {
    return consolidatedHoldings.filter(isHoldingActive);
  }, [consolidatedHoldings]);

  // Available categories
  const availableCategories = useMemo(() => {
    return Array.from(new Set(consolidatedHoldings.map(h => h.category))).sort();
  }, [consolidatedHoldings]);

  const categoriesList = ['All', ...availableCategories];

  // Filtered by search, platform, status, category
  const filteredHoldings = useMemo(() => {
    return consolidatedHoldings.filter(h => {
      if (statusFilter === 'active' && !isHoldingActive(h)) return false;
      if (statusFilter === 'sold' && !isHoldingSold(h)) return false;
      if (selectedCategory !== 'All' && h.category !== selectedCategory) return false;
      if (platformFilter !== 'All' && h.broker !== platformFilter) return false;

      const query = searchQuery.trim().toLowerCase();
      if (query) {
        const nameMatch = h.assetName.toLowerCase().includes(query);
        const symbolMatch = h.symbol ? h.symbol.toLowerCase().includes(query) : false;
        const brokerMatch = h.broker.toLowerCase().includes(query);
        if (!nameMatch && !symbolMatch && !brokerMatch) return false;
      }
      return true;
    });
  }, [consolidatedHoldings, statusFilter, selectedCategory, platformFilter, searchQuery]);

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

  // Calculate summary values using the AUTHORITATIVE engine
  const filteredInvs = useMemo(() => {
    return investments.filter(inv => {
      const isDemo = isDemoInvestment(inv);
      if (dataTypeFilter === 'Real' && isDemo) return false;
      if (dataTypeFilter === 'Demo' && !isDemo) return false;
      if (ownerFilter !== 'All' && inv.owner !== ownerFilter) return false;
      return true;
    });
  }, [investments, dataTypeFilter, ownerFilter]);

  const filteredTxs = useMemo(() => {
    return allTransactions.filter(tx => {
      const isDemo = isDemoTransaction(tx, investments);
      if (dataTypeFilter === 'Real' && isDemo) return false;
      if (dataTypeFilter === 'Demo' && !isDemo) return false;
      const parent = investments.find(inv => inv.id === tx.investmentId);
      if (parent && ownerFilter !== 'All' && parent.owner !== ownerFilter) return false;
      return true;
    });
  }, [allTransactions, investments, dataTypeFilter, ownerFilter]);

  const totalInvested = calculateTotalInvested(filteredInvs, filteredTxs);
  const holdingsCount = activeConsolidatedHoldings.length;

  const currentYear = new Date().getFullYear();
  const currentMonthIdx = new Date().getMonth();
  const monthlyInvestedAmount = calculateMonthlyInvested(filteredTxs, filteredInvs, currentYear, currentMonthIdx);

  // Single Source of Truth Portfolio Valuation Summary
  const portfolioValSummary = useMemo(() => {
    return getPortfolioValuation(filteredInvs, filteredTxs, marketPrices, ownerFilter);
  }, [filteredInvs, filteredTxs, marketPrices, ownerFilter]);

  // Top category allocation derived directly from the canonical allocation dataset
  const topAllocation = useMemo(() => {
    const sorted = [...portfolioValSummary.allocations]
      .filter(item => item.value > 0)
      .sort((a, b) => b.value - a.value);
    return sorted.length > 0 ? sorted[0] : null;
  }, [portfolioValSummary.allocations]);

  const topCategoryName = topAllocation ? topAllocation.name : 'N/A';
  const topCategoryPercent = topAllocation ? topAllocation.percentage : 0;

  const handleOpenBuy = (holding: ConsolidatedHolding) => {
    setSelectedHolding(holding);
    setTxModalMode('BUY');
    setIsTxModalOpen(true);
  };

  const handleOpenSell = (holding: ConsolidatedHolding) => {
    setSelectedHolding(holding);
    setTxModalMode('SELL');
    setIsTxModalOpen(true);
  };

  const handleOpenTransactions = (holding: ConsolidatedHolding) => {
    setSelectedHolding(holding);
    setTxCurrentPage(1);
    const txElement = document.getElementById('transactions-section');
    if (txElement) {
      txElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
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
    if (window.confirm('Are you sure you want to delete this investment? This action cannot be undone.')) {
      deleteInvestment(id);
      showToast('Investment deleted successfully!', 'success');
    }
  };

  return (
    <div className="space-y-6 animate-slide-in pb-8 font-sans">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center shrink-0">
            <Wallet className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white m-0 truncate">💼 Portfolio Summary</h2>
            <p className="text-xs sm:text-sm text-slate-405 dark:text-slate-500 m-0 font-semibold truncate">Active investments and asset breakdown.</p>
          </div>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-855 rounded-2xl p-4 sm:p-5 shadow-sm space-y-1 hover:border-indigo-500/30 transition-all">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Invested</span>
          <div className="text-xl sm:text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 truncate">{formatCurrency(totalInvested)}</div>
          <p className="text-[11px] sm:text-xs text-slate-400 font-semibold m-0 truncate">Across all active investments</p>
        </div>

        <div className="bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-855 rounded-2xl p-4 sm:p-5 shadow-sm space-y-1 hover:border-indigo-500/30 transition-all">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Active Holdings</span>
          <div className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white truncate">{holdingsCount}</div>
          <p className="text-[11px] sm:text-xs text-slate-400 font-semibold m-0 truncate">Consolidated assets</p>
        </div>

        <div className="bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-855 rounded-2xl p-4 sm:p-5 shadow-sm space-y-1 hover:border-indigo-500/30 transition-all">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Invested This Month</span>
          <div className="text-xl sm:text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 truncate">{formatCurrency(monthlyInvestedAmount)}</div>
          <p className="text-[11px] sm:text-xs text-slate-400 font-semibold m-0 truncate">Current calendar month</p>
        </div>

        <div className="bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-855 rounded-2xl p-4 sm:p-5 shadow-sm space-y-1 hover:border-indigo-500/30 transition-all">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Top Allocation</span>
          <div className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white truncate" title={topCategoryName}>{topCategoryName}</div>
          <p className="text-[11px] sm:text-xs text-indigo-500 font-bold m-0 truncate">{topCategoryPercent.toFixed(1)}% of total portfolio</p>
        </div>
      </div>

      {activeConsolidatedHoldings.length === 0 ? (
        <div className="bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-855 rounded-2xl p-8 sm:p-12 text-center shadow-sm">
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">No active portfolio holdings</h3>
          <p className="text-xs text-slate-400 font-semibold">Active investment holdings will appear here.</p>
        </div>
      ) : (
        <>
          {/* Search & Sorter Toolbar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 bg-white dark:bg-[#0d0f17] p-3.5 sm:p-4 border border-slate-200 dark:border-slate-855 rounded-2xl shadow-sm">
            {/* Search Input */}
            <div className="relative w-full md:w-80 font-semibold">
              <input
                type="text"
                placeholder="Search by asset name, symbol, or platform..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent text-xs font-bold outline-none focus:border-indigo-500 text-slate-950 dark:text-white dark:bg-[#0d0f17] placeholder-slate-400 dark:placeholder-slate-550 min-h-[40px]"
              />
              <span className="absolute left-3 top-2.5 text-slate-400 dark:text-slate-555 text-xs">🔍</span>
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
                  className="w-full sm:w-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent py-2 px-3 text-xs font-bold outline-none focus:border-indigo-500 text-slate-950 dark:text-white dark:bg-[#0d0f17] min-h-[40px]"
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
                  onClick={() => setStatusFilter('all')}
                  className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer text-center min-h-[36px] ${
                    statusFilter === 'all'
                      ? 'bg-indigo-650 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  All
                </button>
                <button
                  onClick={() => setStatusFilter('active')}
                  className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer text-center min-h-[36px] ${
                    statusFilter === 'active'
                      ? 'bg-indigo-650 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Active
                </button>
                <button
                  onClick={() => setStatusFilter('sold')}
                  className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer text-center min-h-[36px] ${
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
                  onChange={e => setSortOption(e.target.value)}
                  className="w-full sm:w-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent py-2 px-3 text-xs font-bold outline-none focus:border-indigo-500 text-slate-950 dark:text-white dark:bg-[#0d0f17] min-h-[40px]"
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

          {/* Category Tabs (Horizontally Scrollable Container) */}
          <div className="bg-white dark:bg-[#0d0f17] p-3 sm:p-4 border border-slate-200 dark:border-slate-855 rounded-2xl shadow-sm flex items-center gap-2 min-w-0 max-w-full overflow-hidden">
            <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-555 shrink-0 flex items-center gap-1">
              <Filter className="h-3 w-3" /> Categories
            </span>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth min-w-0 flex-1 py-0.5">
              {categoriesList.map(cat => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer border whitespace-nowrap shrink-0 min-h-[32px] ${
                    selectedCategory === cat
                      ? 'bg-indigo-650 border-indigo-650 text-white shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Holdings Section */}
          <div className="bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-855 rounded-2xl shadow-sm p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-855 pb-3 flex-wrap gap-2">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white m-0">Investment Holdings</h3>
              <span className="text-xs font-bold text-slate-400">
                {filteredHoldings.length} holding{filteredHoldings.length !== 1 ? 's' : ''}
              </span>
            </div>

            {filteredHoldings.length === 0 ? (
              <div className="py-8 text-center text-slate-400 font-semibold text-xs">
                No holdings found for category: {selectedCategory}
              </div>
            ) : (
              <>
                {/* Desktop & Tablet Holdings Table (>= 640px) */}
                <div className="hidden sm:block border border-slate-200 dark:border-slate-855 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto w-full">
                    <table className="w-full text-left border-collapse text-xs font-semibold">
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
                          <th className="px-4 py-3.5">Asset</th>
                          <th className="px-3 py-3.5">Category</th>
                          <th className="px-3 py-3.5">Type</th>
                          <th className="px-3 py-3.5">App / Platform</th>
                          <th className="px-4 py-3.5 text-right">Invested Amount</th>
                          <th className="px-4 py-3.5 text-right">Quantity / Units</th>
                          <th className="px-3 py-3.5 text-center">Age</th>
                          <th className="px-4 py-3.5 text-center">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-150 dark:divide-slate-850 font-medium">
                        {paginatedHoldings.map(holding => {
                          const isActive = isHoldingActive(holding);
                          const badgeInfo = getHoldingStatusBadgeInfo(holding);
                          const menuItems = isActive ? [
                            { icon: <PlusCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />, label: "Buy", onClick: () => handleOpenBuy(holding) },
                            { icon: <MinusCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />, label: "Sell", onClick: () => handleOpenSell(holding) },
                            { icon: <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />, label: "View Transactions", onClick: () => handleOpenTransactions(holding) },
                            { icon: <DollarSign className="h-4 w-4 text-emerald-500" />, label: "Record Dividend", onClick: () => handleRecordDividend(holding) },
                            { icon: <Scissors className="h-4 w-4 text-amber-600 dark:text-amber-400" />, label: "Split", onClick: () => handleSplit(holding.primaryInvestment) },
                            { icon: <Edit2 className="h-4 w-4 text-slate-500 dark:text-slate-400" />, label: "Edit", onClick: () => handleEdit(holding.primaryInvestment) }
                          ] : [
                            { icon: <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />, label: "View Sale Details", onClick: () => handleOpenTransactions(holding) },
                            { icon: <Edit2 className="h-4 w-4 text-slate-500 dark:text-slate-400" />, label: "Edit", onClick: () => handleEdit(holding.primaryInvestment) }
                          ];
                          return (
                            <tr key={holding.holdingKey} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/15 transition-colors">
                              <td className="px-4 py-3 font-bold text-slate-900 dark:text-white max-w-[220px] truncate" title={holding.assetName}>
                                <div className="flex items-center gap-2.5">
                                  <AssetLogo
                                    asset={holding}
                                    size="sm"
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
                              <td className="px-3 py-3 text-slate-600 dark:text-slate-400">{holding.category}</td>
                              <td className="px-3 py-3">
                                <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${getAssetTypeBadgeStyle(holding.displayType)}`}>
                                  {holding.displayType}
                                </span>
                              </td>
                              <td className="px-3 py-3">
                                <PlatformBadge name={holding.broker} />
                              </td>
                              <td className="px-4 py-3 text-right font-extrabold text-indigo-600 dark:text-indigo-400">
                                {formatCurrency(holding.investedAmount)}
                              </td>
                              <td className="px-4 py-3 text-right font-bold text-slate-850 dark:text-slate-200">
                                {formatQuantityWithUnit(holding.currentQuantity, holding.category, holding.primaryInvestment?.weightUnit)}
                              </td>
                              <td className="px-3 py-3 text-center font-semibold text-slate-600 dark:text-slate-400">{holding.age}</td>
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
                  {paginatedHoldings.map(holding => {
                    const isActive = isHoldingActive(holding);
                    const badgeInfo = getHoldingStatusBadgeInfo(holding);
                    const menuItems = isActive ? [
                      { icon: <PlusCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />, label: "Buy", onClick: () => handleOpenBuy(holding) },
                      { icon: <MinusCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />, label: "Sell", onClick: () => handleOpenSell(holding) },
                      { icon: <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />, label: "View Transactions", onClick: () => handleOpenTransactions(holding) },
                      { icon: <DollarSign className="h-4 w-4 text-emerald-500" />, label: "Record Dividend", onClick: () => handleRecordDividend(holding) },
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
                            <div className="shrink-0 h-10 w-10 flex items-center justify-center rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-1">
                              <AssetLogo
                                asset={holding}
                                size="md"
                              />
                            </div>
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
                        <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-855 pt-2.5">
                          <button
                            onClick={() => handleOpenTransactions(holding)}
                            className="text-xs text-indigo-600 dark:text-indigo-400 font-bold flex items-center gap-1.5 hover:underline cursor-pointer min-h-[36px]"
                          >
                            <History className="h-3.5 w-3.5" />
                            <span>{holding.txCount} Transaction{holding.txCount !== 1 ? 's' : ''}</span>
                          </button>

                          {isActive && (
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => handleOpenBuy(holding)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[10px] cursor-pointer hover:bg-emerald-700 transition-colors min-h-[32px]"
                              >
                                + BUY
                              </button>
                              <button
                                onClick={() => handleOpenSell(holding)}
                                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold text-[10px] cursor-pointer hover:bg-rose-700 transition-colors min-h-[32px]"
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
              </>
            )}
          </div>

          {/* Transaction Activity Log Section at the VERY END of Portfolio page */}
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
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white m-0 flex items-center gap-2 flex-wrap">
                      <AssetLogo
                        asset={selectedHolding}
                        size="sm"
                      />
                      <span>Transaction Activity Log</span>
                      <span className="text-sm font-bold text-indigo-600 dark:text-indigo-400">
                        — {selectedHolding.assetName}
                      </span>
                    </h3>
                    <p className="text-xs text-slate-400 dark:text-slate-500 m-0 mt-1 font-semibold">
                      {`${selectedHolding.displayType} · ${selectedHolding.broker} (${selectedHolding.txCount} transaction${selectedHolding.txCount !== 1 ? 's' : ''})`}
                    </p>
                    {(() => {
                      const divInfo = calculateHoldingDividends(dividends, selectedHolding.primaryInvestment.id, selectedHolding.symbol);
                      if (divInfo.count > 0) {
                        return (
                          <div className="mt-1.5 inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold">
                            <DollarSign className="w-3.5 h-3.5" />
                            <span>Dividends Received: {formatCurrency(divInfo.totalNet)} ({divInfo.count} payout{divInfo.count !== 1 ? 's' : ''})</span>
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleRecordDividend(selectedHolding)}
                      className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs transition-all cursor-pointer shadow-sm flex items-center space-x-1 min-h-[36px]"
                    >
                      <DollarSign className="w-3.5 h-3.5" />
                      <span>+ DIVIDEND</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenBuy(selectedHolding)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-all cursor-pointer shadow-sm min-h-[36px]"
                    >
                      + BUY
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenSell(selectedHolding)}
                      className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs transition-all cursor-pointer shadow-sm min-h-[36px]"
                    >
                      SELL
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedHolding(null)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white font-bold text-xs transition-all cursor-pointer min-h-[36px]"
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
                  <div className="border border-slate-200 dark:border-slate-855 rounded-xl overflow-hidden">
                    <div className="overflow-x-auto w-full">
                      <table className="w-full text-left border-collapse text-xs">
                        <colgroup>
                          <col style={{ width: '130px' }} />
                          <col style={{ width: '100px' }} />
                          <col style={{ width: '140px' }} />
                          <col style={{ width: '140px' }} />
                          <col style={{ width: '150px' }} />
                          <col style={{ width: '110px' }} />
                          <col style={{ width: '90px' }} />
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
                                {tx.quantity?.toLocaleString(undefined, { maximumFractionDigits: 4 }) || 0}
                              </td>
                              <td className="px-3 py-3 text-right font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {formatCurrency(tx.price || 0)}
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
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (window.confirm('Are you sure you want to delete this transaction record?')) {
                                      deleteTransaction(tx.id);
                                      showToast('Transaction deleted successfully.', 'info');
                                    }
                                  }}
                                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50/50 dark:hover:bg-rose-950/20 transition-all cursor-pointer min-h-[32px] min-w-[32px]"
                                  title="Delete Transaction"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Transaction Activity Log Pagination Bar */}
                    {totalTxItems > 0 && (
                      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-50/50 dark:bg-slate-900/40 p-4 border-t border-slate-150 dark:border-slate-855">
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
        </>
      )}

      {/* Edit/Add Investment Modal */}
      <InvestmentModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        investmentToEdit={editingInvestment}
      />

      {/* Split Modal */}
      <SplitModal
        isOpen={isSplitModalOpen}
        onClose={() => setIsSplitModalOpen(false)}
        investment={selectedSplitInvestment}
      />

      {/* BUY / SELL Transaction Modal */}
      <TransactionModal
        isOpen={isTxModalOpen}
        onClose={() => setIsTxModalOpen(false)}
        holding={selectedHolding}
        initialMode={txModalMode}
      />

      {/* Dividend Modal */}
      <DividendModal
        isOpen={isDivModalOpen}
        onClose={() => setIsDivModalOpen(false)}
        defaultInvestmentId={divModalInvestmentId}
      />
    </div>
  );
};

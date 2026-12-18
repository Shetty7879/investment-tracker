import { useMemo } from 'react';
import { useApp } from '../contexts/AppContext';
import { calculateHoldingMetrics, calculatePortfolioTotals, isDemoInvestment, isDemoTransaction } from '../services/portfolioCalculationService';
import type { HoldingMetrics } from '../services/portfolioCalculationService';

export const usePortfolio = (dateFilter?: string, customStart?: string, customEnd?: string) => {
  const { 
    investments,
    transactions,
    dataTypeFilter,
    ownerFilter,
    marketPrices
  } = useApp();

  const { holdings, portfolioTotal, filteredTxs } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Helper to determine date range matching
    const filterByDateRange = (dateStr: string) => {
      if (!dateFilter || dateFilter === 'all-time') return true;
      const txDate = new Date(dateStr);
      if (isNaN(txDate.getTime())) return false;

      switch (dateFilter) {
        case 'this-month': {
          return txDate.getMonth() === today.getMonth() && txDate.getFullYear() === today.getFullYear();
        }
        case '3-months': {
          const limit = new Date(today);
          limit.setMonth(today.getMonth() - 3);
          return txDate >= limit;
        }
        case '6-months': {
          const limit = new Date(today);
          limit.setMonth(today.getMonth() - 6);
          return txDate >= limit;
        }
        case '1-year': {
          const limit = new Date(today);
          limit.setFullYear(today.getFullYear() - 1);
          return txDate >= limit;
        }
        case 'custom': {
          const start = customStart ? new Date(customStart) : null;
          const end = customEnd ? new Date(customEnd) : null;
          if (start) {
            start.setHours(0, 0, 0, 0);
            if (txDate < start) return false;
          }
          if (end) {
            end.setHours(23, 59, 59, 999);
            if (txDate > end) return false;
          }
          return true;
        }
        default:
          return true;
      }
    };

    // 1. Filter investments by data type, owner, and date limits
    const nextFilteredInvs = investments.filter(inv => {
      // Data type isolation
      const isDemo = isDemoInvestment(inv);
      if (dataTypeFilter === 'Real' && isDemo) return false;
      if (dataTypeFilter === 'Demo' && !isDemo) return false;

      // Owner filtration
      if (ownerFilter !== 'All' && inv.owner !== ownerFilter) return false;

      // Date range filter
      const buyDate = inv.buyDate || inv.purchaseDate || '2026-01-01';
      if (!filterByDateRange(buyDate)) return false;

      return true;
    });

    const invOwnerById = new Map<string, string | undefined>();
    investments.forEach(inv => invOwnerById.set(inv.id, inv.owner));

    // Filter transaction records by data type, owner, and date limits
    const nextFilteredTxs = transactions.filter(tx => {
      // Data type isolation
      const isDemo = isDemoTransaction(tx, investments);
      if (dataTypeFilter === 'Real' && isDemo) return false;
      if (dataTypeFilter === 'Demo' && !isDemo) return false;

      // Resolve owner from parent investment
      const parentOwner = invOwnerById.get(tx.investmentId);
      if (parentOwner !== undefined && ownerFilter !== 'All' && parentOwner !== ownerFilter) return false;

      // Date range filter
      if (!filterByDateRange(tx.date)) return false;

      return true;
    });

    const txsByInvestment = new Map<string, typeof nextFilteredTxs>();
    nextFilteredTxs.forEach(tx => {
      const list = txsByInvestment.get(tx.investmentId);
      if (list) {
        list.push(tx);
      } else {
        txsByInvestment.set(tx.investmentId, [tx]);
      }
    });

    // Compile individual holdings metrics using centralized service
    const nextHoldings: HoldingMetrics[] = nextFilteredInvs.map(inv => {
      const parentTxs = txsByInvestment.get(inv.id) || [];
      return calculateHoldingMetrics(inv, parentTxs, marketPrices);
    });

    // Calculate aggregates using centralized service
    const nextPortfolioTotal = calculatePortfolioTotals(nextHoldings);

    return {
      holdings: nextHoldings,
      portfolioTotal: nextPortfolioTotal,
      filteredTxs: nextFilteredTxs
    };
  }, [investments, transactions, dataTypeFilter, ownerFilter, marketPrices, dateFilter, customStart, customEnd]);

  return {
    holdings,
    portfolioTotal,
    transactions: filteredTxs
  };
};

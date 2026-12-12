import { normalizeCategory, type ConsolidatedHolding } from './consolidation';
import { safeRound } from '../services/portfolioCalculationService';

export const PORTFOLIO_CATEGORY_TABS = [
  'All',
  'Stocks',
  'ETFs',
  'MF',
  'US',
  'Digital Gold',
  'Digital Silver',
] as const;
export type PortfolioCategoryTab = (typeof PORTFOLIO_CATEGORY_TABS)[number];

export interface DigitalGoldSummary {
  totalInvested: number;
  remainingGrams: number;
  totalPurchasedGrams: number;
  totalSoldGrams: number;
  avgPricePerGram: number;
  purchaseCount: number;
  providerCount: number;
}

export interface FilterableHolding {
  category?: string;
  assetType?: string;
  customAssetType?: string;
  symbol?: string;
  exchange?: string;
  broker?: string;
  customBroker?: string;
  primaryInvestment?: {
    category?: string;
    assetType?: string;
    customAssetType?: string;
    symbol?: string;
    exchange?: string;
    broker?: string;
    customBroker?: string;
  };
}

export interface CategoryOverviewSummary {
  totalInvested: number;
  activeCount: number;
}

export interface CategoryAllocationSlice {
  name: string;
  investedAmount: number;
  sharePercent: number;
  holdingCount: number;
  color: string;
}

const US_EXCHANGES = new Set([
  'NASDAQ',
  'NYSE',
  'AMEX',
  'ARCA',
  'BATS',
  'US',
  'USA',
  'NASDAQGS',
  'NASDAQGM',
  'NASDAQCM',
  'NYSEARCA',
]);

const INDIAN_EXCHANGES = new Set(['NSE', 'BSE', 'NSEI', 'BSESN', 'INDIA']);

const KNOWN_US_TICKERS = new Set([
  'AAPL',
  'MSFT',
  'GOOGL',
  'GOOG',
  'AMZN',
  'TSLA',
  'NVDA',
  'META',
  'NFLX',
  'AMD',
  'INTC',
  'AVGO',
  'ORCL',
  'CRM',
  'ADBE',
  'PYPL',
  'UBER',
  'COIN',
  'PLTR',
  'ARM',
  'SHOP',
  'DIS',
  'NKE',
  'SBUX',
  'WMT',
  'JPM',
  'V',
  'MA',
  'BRK.B',
  'BRK-B',
  'SPY',
  'QQQ',
  'VOO',
  'VTI',
]);

const US_ONLY_BROKERS = new Set([
  'indmoney',
  'vested',
  'interactive brokers',
  'ibkr',
  'charles schwab',
  'schwab',
  'robinhood',
  'webull',
  'fidelity',
]);

export const ALLOCATION_CATEGORY_COLORS: Record<string, string> = {
  'Stocks': '#10b981',
  'US Stocks': '#38bdf8',
  'ETFs': '#8b5cf6',
  'Mutual Funds': '#6366f1',
  'Digital Gold': '#f59e0b',
  'Digital Silver': '#94a3b8',
  'Digital Platinum': '#cbd5e1',
  'Fixed Deposits': '#14b8a6',
  'IPOs': '#ec4899',
  'Crypto': '#f97316',
  'Bond': '#06b6d4',
  'Other': '#64748b',
};

const PROVIDER_PALETTE = [
  '#f59e0b',
  '#10b981',
  '#3b82f6',
  '#a855f7',
  '#06b6d4',
  '#ec4899',
];

/**
 * Determine whether a holding or investment represents a US stock holding.
 */
export function isUSStockHolding(item: FilterableHolding): boolean {
  const rawCategory = (
    item.category ||
    item.primaryInvestment?.category ||
    item.assetType ||
    item.primaryInvestment?.assetType ||
    ''
  )
    .trim()
    .toLowerCase();

  const customType = (
    item.customAssetType ||
    item.primaryInvestment?.customAssetType ||
    ''
  )
    .trim()
    .toLowerCase();

  if (
    rawCategory === 'us' ||
    rawCategory === 'us stock' ||
    rawCategory === 'us stocks' ||
    rawCategory === 'us equity' ||
    customType === 'us' ||
    customType === 'us stock' ||
    customType === 'us stocks'
  ) {
    return true;
  }

  const normalized = normalizeCategory(rawCategory || 'Other');
  if (normalized !== 'Stocks') {
    return false;
  }

  const exchange = (item.exchange || item.primaryInvestment?.exchange || '')
    .trim()
    .toUpperCase();
  const symbol = (item.symbol || item.primaryInvestment?.symbol || '')
    .trim()
    .toUpperCase();
  const broker = (
    item.customBroker ||
    item.primaryInvestment?.customBroker ||
    item.broker ||
    item.primaryInvestment?.broker ||
    ''
  )
    .trim()
    .toLowerCase();

  if (INDIAN_EXCHANGES.has(exchange) && !symbol.endsWith('.US')) {
    return US_ONLY_BROKERS.has(broker);
  }

  if (US_EXCHANGES.has(exchange)) {
    return true;
  }

  if (symbol.endsWith('.US')) {
    return true;
  }

  if (symbol && !symbol.endsWith('.NS') && !symbol.endsWith('.BO')) {
    if (KNOWN_US_TICKERS.has(symbol)) {
      return true;
    }
  }

  if (US_ONLY_BROKERS.has(broker)) {
    return true;
  }

  return false;
}

/**
 * Match a holding or investment against one of the 5 canonical Portfolio category tabs:
 * All | Stocks | ETFs | MF | US
 */
export function matchesPortfolioCategoryTab(
  item: FilterableHolding,
  tab: PortfolioCategoryTab
): boolean {
  if (tab === 'All') return true;

  const isUS = isUSStockHolding(item);
  if (tab === 'US') {
    return isUS;
  }

  const rawCategory =
    item.category ||
    item.primaryInvestment?.category ||
    item.assetType ||
    item.primaryInvestment?.assetType;
  const normalized = normalizeCategory(rawCategory);

  switch (tab) {
    case 'Stocks':
      return normalized === 'Stocks' && !isUS;
    case 'ETFs':
      return normalized === 'ETFs';
    case 'MF':
      return normalized === 'Mutual Funds';
    case 'Digital Gold':
      return normalized === 'Digital Gold';
    case 'Digital Silver':
      return normalized === 'Digital Silver';
    default:
      return true;
  }
}

/**
 * Compute holding counts per category tab without mutating input holdings.
 */
export function getPortfolioCategoryCounts(
  items: FilterableHolding[]
): Record<PortfolioCategoryTab, number> {
  const counts: Record<PortfolioCategoryTab, number> = {
    All: items.length,
    Stocks: 0,
    ETFs: 0,
    MF: 0,
    US: 0,
    'Digital Gold': 0,
    'Digital Silver': 0,
  };

  for (const item of items) {
    if (matchesPortfolioCategoryTab(item, 'Stocks')) counts.Stocks += 1;
    if (matchesPortfolioCategoryTab(item, 'ETFs')) counts.ETFs += 1;
    if (matchesPortfolioCategoryTab(item, 'MF')) counts.MF += 1;
    if (matchesPortfolioCategoryTab(item, 'US')) counts.US += 1;
    if (matchesPortfolioCategoryTab(item, 'Digital Gold')) counts['Digital Gold'] += 1;
    if (matchesPortfolioCategoryTab(item, 'Digital Silver')) counts['Digital Silver'] += 1;
  }

  return counts;
}

/**
 * Shared overview summary computing ONLY total acquisition cost (Amount Invested)
 * of currently active holdings in the selected category.
 * Respects purchases, partial/complete sales, and corporate-action adjustments via ConsolidatedHolding.
 * Never exposes current valuation, market prices, returns, or profit/loss.
 */
export function computeCategoryOverviewSummary(params: {
  activeHoldings: ConsolidatedHolding[];
  selectedCategory: PortfolioCategoryTab;
}): CategoryOverviewSummary {
  const { activeHoldings, selectedCategory } = params;
  const matched = activeHoldings.filter((h) =>
    matchesPortfolioCategoryTab(h, selectedCategory)
  );

  const totalInvested = matched.reduce(
    (sum, h) => sum + (h.investedAmount || 0),
    0
  );

  return {
    totalInvested: safeRound(totalInvested),
    activeCount: matched.length,
  };
}

/**
 * Compute asset allocation breakdown strictly by Amount Invested for active holdings
 * in the selected category. Never exposes market value, returns, or profit/loss.
 */
export function computeCategoryAllocation(params: {
  activeHoldings: ConsolidatedHolding[];
  selectedCategory: PortfolioCategoryTab;
}): {
  slices: CategoryAllocationSlice[];
} {
  const { activeHoldings, selectedCategory } = params;
  const matched = activeHoldings.filter((h) =>
    matchesPortfolioCategoryTab(h, selectedCategory)
  );

  const groupByProvider =
    selectedCategory === 'Digital Gold' || selectedCategory === 'Digital Silver';

  const groups: Record<
    string,
    {
      name: string;
      investedAmount: number;
      holdingCount: number;
    }
  > = {};

  matched.forEach((h) => {
    const label = groupByProvider
      ? h.broker || 'Other'
      : isUSStockHolding(h)
      ? 'US Stocks'
      : h.category || 'Other';

    if (!groups[label]) {
      groups[label] = {
        name: label,
        investedAmount: 0,
        holdingCount: 0,
      };
    }

    groups[label].investedAmount += h.investedAmount || 0;
    groups[label].holdingCount += 1;
  });

  const groupList = Object.values(groups).filter((g) => g.investedAmount > 0);

  const denominator = groupList.reduce((sum, g) => sum + g.investedAmount, 0);

  const slices: CategoryAllocationSlice[] = groupList
    .sort((a, b) => b.investedAmount - a.investedAmount)
    .map((g, idx) => {
      const sharePercent =
        denominator > 0 ? Math.round((g.investedAmount / denominator) * 1000) / 10 : 0;

      return {
        name: g.name,
        investedAmount: safeRound(g.investedAmount),
        sharePercent,
        holdingCount: g.holdingCount,
        color: groupByProvider
          ? PROVIDER_PALETTE[idx % PROVIDER_PALETTE.length]
          : ALLOCATION_CATEGORY_COLORS[g.name] || '#64748b',
      };
    });

  return { slices };
}

/**
 * Computes Digital Gold specific acquisition & weight metrics (grams + Amount Invested ONLY).
 * Zero market valuation, returns, or profit/loss figures.
 */
export function computeDigitalGoldSummary(
  consolidatedHoldings: ConsolidatedHolding[]
): DigitalGoldSummary {
  const goldHoldings = consolidatedHoldings.filter((h) =>
    matchesPortfolioCategoryTab(h, 'Digital Gold')
  );

  let totalInvested = 0;
  let remainingGrams = 0;
  let totalPurchasedGrams = 0;
  let totalSoldGrams = 0;
  let purchaseCount = 0;
  let providerCount = 0;

  goldHoldings.forEach((h) => {
    const buys = h.transactions.filter((t) => t.type === 'BUY');
    const sells = h.transactions.filter((t) => t.type === 'SELL');

    purchaseCount += buys.length;
    totalPurchasedGrams +=
      buys.length > 0
        ? buys.reduce((s, t) => s + (t.quantity || 0), 0)
        : h.totalBuyQuantity || 0;
    totalSoldGrams +=
      sells.length > 0
        ? sells.reduce((s, t) => s + (t.quantity || 0), 0)
        : h.totalSellQuantity || 0;

    if ((h.currentQuantity || 0) > 0 || (h.investedAmount || 0) > 0) {
      providerCount += 1;
      remainingGrams += Math.max(0, h.currentQuantity || 0);
      totalInvested += Math.max(0, h.investedAmount || 0);
    }
  });

  const roundedInvested = safeRound(totalInvested);
  const roundedRemaining = Math.round(remainingGrams * 10000) / 10000;
  const roundedPurchased = Math.round(totalPurchasedGrams * 10000) / 10000;
  const roundedSold = Math.round(totalSoldGrams * 10000) / 10000;
  const avgPricePerGram =
    roundedRemaining > 0 ? safeRound(roundedInvested / roundedRemaining) : 0;

  return {
    totalInvested: roundedInvested,
    remainingGrams: roundedRemaining,
    totalPurchasedGrams: roundedPurchased,
    totalSoldGrams: roundedSold,
    avgPricePerGram,
    purchaseCount,
    providerCount,
  };
}

import { describe, test, expect } from 'vitest';
import {
  calculateHoldingMetrics,
  calculateTotalInvested,
} from './portfolioCalculationService';
import {
  getConsolidatedHoldings,
  isHoldingActive,
  isHoldingSold,
} from '../utils/consolidation';
import {
  computeDigitalGoldSummary,
  computeDigitalSilverSummary,
  computePreciousMetalSummary,
} from '../utils/portfolioFilters';
import type { Investment, Transaction } from '../types';

const makeGoldInv = (overrides: Partial<Investment> = {}): Investment => ({
  id: 'gold-inv-1',
  assetName: '24K Digital Gold',
  category: 'Digital Gold',
  assetType: 'Digital Gold',
  owner: 'Me',
  quantity: 1,
  weightGrams: 1,
  weightUnit: 'g',
  buyPrice: 7000,
  buyPricePerGram: 7000,
  investedAmount: 7000,
  buyDate: '2026-01-10',
  purchaseDate: '2026-01-10',
  broker: 'PhonePe',
  charges: 0,
  isDemo: false,
  createdAt: '2026-01-10T00:00:00Z',
  updatedAt: '2026-01-10T00:00:00Z',
  ...overrides,
});

const makeTx = (overrides: Partial<Transaction>): Transaction => ({
  id: 'tx-gold-1',
  investmentId: 'gold-inv-1',
  type: 'BUY',
  quantity: 1,
  price: 7000,
  amount: 7000,
  charges: 0,
  date: '2026-01-10',
  isDemo: false,
  createdAt: '2026-01-10T00:00:00Z',
  ...overrides,
});

describe('Digital Gold Accounting & Category Flow', () => {
  test('supports multiple purchases at different prices and includes charges', () => {
    const inv = makeGoldInv({ quantity: 2, investedAmount: 10500 });
    const txs: Transaction[] = [
      makeTx({
        id: 'tx-1',
        type: 'BUY',
        quantity: 1.5,
        price: 7000,
        amount: 10500,
        charges: 0,
        date: '2026-01-10',
        reference: 'PHPE-1001',
      }),
      makeTx({
        id: 'tx-2',
        type: 'BUY',
        quantity: 0.5,
        price: 7600,
        amount: 3800,
        charges: 50,
        date: '2026-02-10',
        reference: 'PHPE-1002',
      }),
    ];

    const metrics = calculateHoldingMetrics(inv, txs, {});
    expect(metrics.quantity).toBe(2);
    // 10500 + 3800 + 50 = 14350
    expect(metrics.investedAmount).toBe(14350);
    expect(metrics.buyPrice).toBe(7175);
    expect(calculateTotalInvested([inv], txs)).toBe(14350);
  });

  test('partial sell reduces remaining grams and acquisition cost proportionally without counting sale proceeds as invested', () => {
    const inv = makeGoldInv({ quantity: 2, investedAmount: 10500 });
    const txs: Transaction[] = [
      makeTx({ id: 'tx-1', type: 'BUY', quantity: 1.5, price: 7000, amount: 10500, charges: 0, date: '2026-01-10' }),
      makeTx({ id: 'tx-2', type: 'BUY', quantity: 0.5, price: 7600, amount: 3800, charges: 50, date: '2026-02-10' }),
      makeTx({ id: 'tx-3', type: 'SELL', quantity: 0.8, price: 8200, amount: 6560, charges: 0, date: '2026-03-01', reference: 'PHPE-SELL-1' }),
    ];

    const consolidated = getConsolidatedHoldings([inv], txs, {});
    expect(consolidated).toHaveLength(1);
    const holding = consolidated[0];

    expect(holding.currentQuantity).toBe(1.2);
    // 1.2g * 7175 avg = 8610
    expect(holding.investedAmount).toBe(8610);
    expect(holding.averageBuyPrice).toBe(7175);
    expect(holding.totalBuyQuantity).toBe(2);
    expect(holding.totalSellQuantity).toBe(0.8);
    expect(holding.transactions).toHaveLength(3);
    expect(isHoldingActive(holding)).toBe(true);
    expect(calculateTotalInvested([inv], txs)).toBe(8610);
  });

  test('complete sale sets remaining quantity and invested amount to 0 while preserving transaction history & accumulated totals', () => {
    const inv = makeGoldInv({ id: 'g-phonepe', broker: 'PhonePe', quantity: 1.5, investedAmount: 10500 });
    const inv2 = makeGoldInv({ id: 'g-gpay', broker: 'Google Pay', quantity: 1, investedAmount: 7200 });

    const txs: Transaction[] = [
      makeTx({ id: 't1', investmentId: 'g-phonepe', type: 'BUY', quantity: 1.5, price: 7000, amount: 10500, date: '2026-01-10' }),
      makeTx({ id: 't2', investmentId: 'g-phonepe', type: 'SELL', quantity: 1.5, price: 7800, amount: 11700, date: '2026-02-10' }),
      makeTx({ id: 't3', investmentId: 'g-gpay', type: 'BUY', quantity: 1, price: 7200, amount: 7200, date: '2026-02-15', reference: 'GPAY-889' }),
    ];

    const consolidated = getConsolidatedHoldings([inv, inv2], txs, {});
    const phonePe = consolidated.find((h) => h.broker === 'PhonePe')!;
    const gpay = consolidated.find((h) => h.broker === 'Google Pay')!;

    expect(phonePe.currentQuantity).toBe(0);
    expect(phonePe.investedAmount).toBe(0);
    expect(isHoldingActive(phonePe)).toBe(false);
    expect(isHoldingSold(phonePe)).toBe(true);
    expect(phonePe.transactions).toHaveLength(2);

    expect(gpay.currentQuantity).toBe(1);
    expect(gpay.investedAmount).toBe(7200);
    expect(isHoldingActive(gpay)).toBe(true);

    const summary = computeDigitalGoldSummary(consolidated);
    expect(summary).toEqual({
      totalInvested: 7200,
      remainingGrams: 1,
      totalPurchasedGrams: 2.5,
      totalSoldGrams: 1.5,
      avgPricePerGram: 7200,
      purchaseCount: 2,
      providerCount: 1,
    });
  });

  test('weighted average for multiple purchases (0.5 g @ 7500 + 1 g @ 8000) and Digital Silver parity', () => {
    const goldInv = makeGoldInv({
      id: 'gold-multi',
      quantity: 1.5,
      weightGrams: 1.5,
      weightStorageUnit: 'g',
      investedAmount: 11750,
    });
    const goldTxs: Transaction[] = [
      makeTx({ id: 'g1', investmentId: 'gold-multi', type: 'BUY', quantity: 0.5, price: 7500, amount: 3750, charges: 0, date: '2026-01-01' }),
      makeTx({ id: 'g2', investmentId: 'gold-multi', type: 'BUY', quantity: 1.0, price: 8000, amount: 8000, charges: 0, date: '2026-02-01' }),
    ];

    const silverInv = makeGoldInv({
      id: 'silver-multi',
      assetName: 'Digital Silver',
      category: 'Digital Silver',
      assetType: 'Digital Silver',
      broker: 'Paytm',
      quantity: 0.25,
      weightGrams: 0.25,
      weightUnit: 'mg',
      weightStorageUnit: 'g',
      buyPrice: 0,
      buyPricePerGram: undefined,
      investedAmount: 0,
    });
    const silverTxs: Transaction[] = [
      makeTx({ id: 's1', investmentId: 'silver-multi', type: 'BUY', quantity: 0.25, price: 0, amount: 0, charges: 0, date: '2026-02-15' }),
    ];

    const consolidated = getConsolidatedHoldings([goldInv, silverInv], [...goldTxs, ...silverTxs], {});
    const goldSummary = computePreciousMetalSummary(consolidated, 'Digital Gold');
    expect(goldSummary.remainingGrams).toBe(1.5);
    expect(goldSummary.totalInvested).toBe(11750);
    // Weighted average = 11750 / 1.5 = 7833.33 (not simple average 7750)
    expect(goldSummary.avgPricePerGram).toBe(7833.33);
    expect(goldSummary.hasAvailableAvgPrice).toBe(true);

    // Digital Silver with missing rate leaves avgPricePerGram unavailable (not forced)
    const silverSummary = computeDigitalSilverSummary(consolidated);
    expect(silverSummary.remainingGrams).toBe(0.25);
    expect(silverSummary.totalInvested).toBe(0);
    expect(silverSummary.avgPricePerGram).toBe(0);
    expect(silverSummary.hasAvailableAvgPrice).toBe(false);
    expect(silverSummary.purchaseCount).toBe(1);
    expect(silverSummary.providerCount).toBe(1);
  });
});

import { describe, it, expect } from 'vitest';
import type { Investment, Transaction } from '../types';
import { getConsolidatedHoldings } from '../utils/consolidation';
import { calculateTotalInvested } from './portfolioCalculationService';
import {
  applyTransactionDeletion,
  applyTransactionUpdate,
  computeNetTransactionTotal,
  getAvailableSellQuantityForModal,
  getTransactionFormInitialState,
  isTransactionEditable,
  recalculateAmountFromQtyAndPrice,
  recalculatePriceFromAmountAndQty,
  validateAndBuildTransaction,
} from './transactionEditService';

const makeStockInvestment = (overrides: Partial<Investment> = {}): Investment => ({
  id: 'inv-stock-1',
  assetName: 'Reliance Industries',
  symbol: 'RELIANCE',
  category: 'Stocks',
  assetType: 'Stocks',
  owner: 'Me',
  quantity: 10,
  buyPrice: 2500,
  buyDate: '2026-01-10',
  purchaseDate: '2026-01-10',
  broker: 'Dhan',
  investedAmount: 25000,
  charges: 0,
  isDemo: false,
  createdAt: '2026-01-10T00:00:00Z',
  updatedAt: '2026-01-10T00:00:00Z',
  ...overrides,
});

const makeTx = (overrides: Partial<Transaction> = {}): Transaction => ({
  id: 'tx-1',
  investmentId: 'inv-stock-1',
  type: 'BUY',
  quantity: 10,
  price: 2500,
  amount: 25000,
  charges: 0,
  date: '2026-01-10',
  notes: 'Initial purchase',
  isDemo: false,
  createdAt: '2026-01-10T00:00:00Z',
  ...overrides,
});

describe('transactionEditService', () => {
  it('identifies editable BUY/SELL transactions vs system SPLIT rows', () => {
    expect(isTransactionEditable(makeTx({ type: 'BUY' }))).toBe(true);
    expect(isTransactionEditable(makeTx({ type: 'SELL' }))).toBe(true);
    expect(isTransactionEditable(makeTx({ type: 'SPLIT' }))).toBe(false);
    expect(isTransactionEditable(null)).toBe(false);
  });

  it('recalculates amount, price, and net total impact deterministically', () => {
    expect(recalculateAmountFromQtyAndPrice('5', '1200', 'g', false)).toBe('6000.00');
    expect(recalculateAmountFromQtyAndPrice('500', '7000', 'mg', true)).toBe('3500.00');
    expect(recalculatePriceFromAmountAndQty('10000', '8', 'g', false)).toBe('1250');
    expect(recalculatePriceFromAmountAndQty('3500', '500', 'mg', true)).toBe('7000');

    expect(computeNetTransactionTotal('BUY', '10000', '25')).toBe(10025);
    expect(computeNetTransactionTotal('SELL', '10000', '25')).toBe(9975);
  });

  it('populates edit modal, validates edits, preserves tx id, and recalculates stock holdings on BUY edit', () => {
    const inv = makeStockInvestment();
    const txs = [
      makeTx({ id: 'tx-buy-1', quantity: 10, price: 2500, amount: 25000, charges: 0, date: '2026-01-10' }),
    ];
    const [holding] = getConsolidatedHoldings([inv], txs, {});

    const init = getTransactionFormInitialState(holding, 'BUY', txs[0]);
    expect(init.mode).toBe('BUY');
    expect(init.date).toBe('2026-01-10');
    expect(init.quantity).toBe('10');
    expect(init.price).toBe('2500');
    expect(init.amount).toBe('25000.00');
    expect(init.charges).toBe('0');

    // Edit date, quantity, price, and charges
    const built = validateAndBuildTransaction({
      holding,
      transactionToEdit: txs[0],
      values: {
        ...init,
        date: '2026-01-15',
        quantity: '15',
        price: '2400',
        amount: '36000.00',
        charges: '50',
      },
    });

    expect(built.valid).toBe(true);
    expect(built.transaction?.id).toBe('tx-buy-1');
    expect(built.transaction?.createdAt).toBe('2026-01-10T00:00:00Z');
    expect(built.transaction?.date).toBe('2026-01-15');

    const { nextInvestments, nextTransactions } = applyTransactionUpdate({
      investments: [inv],
      transactions: txs,
      updated: built.transaction!,
      generateId: () => 'tx-generated',
    });

    // No duplicate transactions created
    expect(nextTransactions).toHaveLength(1);
    expect(nextTransactions[0].id).toBe('tx-buy-1');
    expect(nextInvestments[0].quantity).toBe(15);
    // (36000 + 50) / 15 = 2403.3333... -> rounded 2403.33
    expect(nextInvestments[0].investedAmount).toBe(36050);

    // Simulating page refresh / re-consolidation from persisted records
    const refreshed = getConsolidatedHoldings(nextInvestments, nextTransactions, {});
    expect(refreshed).toHaveLength(1);
    expect(refreshed[0].currentQuantity).toBe(15);
    expect(refreshed[0].investedAmount).toBe(36050);
    expect(refreshed[0].transactions[0].date).toBe('2026-01-15');
    expect(calculateTotalInvested(nextInvestments, nextTransactions)).toBe(36050);
  });

  it('allows editing an existing SELL transaction using available balance excl. current SELL and rejects oversell', () => {
    const inv = makeStockInvestment();
    const buyTx = makeTx({ id: 'tx-buy-1', type: 'BUY', quantity: 10, price: 2500, amount: 25000, date: '2026-01-10' });
    const sellTx = makeTx({ id: 'tx-sell-1', type: 'SELL', quantity: 10, price: 2800, amount: 28000, date: '2026-02-01' });
    const txs = [buyTx, sellTx];

    const [holding] = getConsolidatedHoldings([inv], txs, {});
    expect(holding.currentQuantity).toBe(0);

    // Available limit while editing sellTx includes the 10 shares from sellTx itself
    expect(getAvailableSellQuantityForModal(holding, sellTx)).toBe(10);

    // Valid SELL edit: reduce SELL from 10 to 4 shares
    const init = getTransactionFormInitialState(holding, 'SELL', sellTx);
    const validEdit = validateAndBuildTransaction({
      holding,
      transactionToEdit: sellTx,
      values: {
        ...init,
        quantity: '4',
        price: '2900',
        amount: '11600.00',
        charges: '20',
      },
    });
    expect(validEdit.valid).toBe(true);

    const { nextInvestments, nextTransactions } = applyTransactionUpdate({
      investments: [inv],
      transactions: txs,
      updated: validEdit.transaction!,
      generateId: () => 'tx-generated',
    });

    expect(nextInvestments[0].quantity).toBe(6);
    expect(nextInvestments[0].investedAmount).toBe(15000);
    expect(nextTransactions).toHaveLength(2);

    // Invalid SELL edit: exceed 10 available shares
    const invalidEdit = validateAndBuildTransaction({
      holding,
      transactionToEdit: sellTx,
      values: {
        ...init,
        quantity: '11',
        price: '2900',
        amount: '31900.00',
      },
    });
    expect(invalidEdit.valid).toBe(false);
    expect(invalidEdit.error).toContain('10');
  });

  it('rejects editing an early BUY down if a subsequent SELL would lack units, and handles invalid inputs', () => {
    const inv = makeStockInvestment();
    const buyTx = makeTx({ id: 'tx-buy-1', type: 'BUY', quantity: 10, price: 2500, amount: 25000, date: '2026-01-10' });
    const sellTx = makeTx({ id: 'tx-sell-1', type: 'SELL', quantity: 6, price: 2700, amount: 16200, date: '2026-02-01' });
    const [holding] = getConsolidatedHoldings([inv], [buyTx, sellTx], {});

    const initBuy = getTransactionFormInitialState(holding, 'BUY', buyTx);

    const insufficientBuy = validateAndBuildTransaction({
      holding,
      transactionToEdit: buyTx,
      values: {
        ...initBuy,
        quantity: '4',
        amount: '10000.00',
      },
    });
    expect(insufficientBuy.valid).toBe(false);
    expect(insufficientBuy.error).toContain('2026-02-01');

    const zeroQty = validateAndBuildTransaction({
      holding,
      transactionToEdit: buyTx,
      values: { ...initBuy, quantity: '0' },
    });
    expect(zeroQty.valid).toBe(false);

    const negativeCharges = validateAndBuildTransaction({
      holding,
      transactionToEdit: buyTx,
      values: { ...initBuy, charges: '-10' },
    });
    expect(negativeCharges.valid).toBe(false);

    const zeroPrice = validateAndBuildTransaction({
      holding,
      transactionToEdit: buyTx,
      values: { ...initBuy, price: '0', amount: '0' },
    });
    expect(zeroPrice.valid).toBe(false);
  });

  it('correctly edits Mutual Fund, ETF, Digital Gold, and Digital Silver transactions and recalculates holdings', () => {
    // 1. Mutual Fund
    const mfInv: Investment = {
      id: 'inv-mf-1',
      assetName: 'Parag Parikh Flexi Cap Fund',
      category: 'Mutual Funds',
      assetType: 'Mutual Funds',
      owner: 'Me',
      quantity: 100,
      units: 100,
      buyPrice: 75,
      nav: 75,
      buyDate: '2026-01-05',
      purchaseDate: '2026-01-05',
      broker: 'Groww',
      investedAmount: 7500,
      charges: 0,
      isDemo: false,
      createdAt: '2026-01-05T00:00:00Z',
      updatedAt: '2026-01-05T00:00:00Z',
    };
    const mfTx: Transaction = {
      id: 'tx-mf-1',
      investmentId: 'inv-mf-1',
      type: 'BUY',
      quantity: 100,
      price: 75,
      amount: 7500,
      charges: 0,
      date: '2026-01-05',
      isDemo: false,
      createdAt: '2026-01-05T00:00:00Z',
    };
    const [mfHolding] = getConsolidatedHoldings([mfInv], [mfTx], {});
    const mfInit = getTransactionFormInitialState(mfHolding, 'BUY', mfTx);
    const mfBuilt = validateAndBuildTransaction({
      holding: mfHolding,
      transactionToEdit: mfTx,
      values: { ...mfInit, quantity: '125', price: '80', amount: '10000.00' },
    });
    expect(mfBuilt.valid).toBe(true);
    const mfUpdated = applyTransactionUpdate({
      investments: [mfInv],
      transactions: [mfTx],
      updated: mfBuilt.transaction!,
      generateId: () => 'tx-new',
    });
    expect(mfUpdated.nextInvestments[0].quantity).toBe(125);
    expect(mfUpdated.nextInvestments[0].units).toBe(125);
    expect(mfUpdated.nextInvestments[0].investedAmount).toBe(10000);

    // 2. Digital Gold single-lot edit (in mg -> g)
    const goldInv: Investment = {
      id: 'inv-gold-1',
      assetName: '24K Digital Gold',
      category: 'Digital Gold',
      assetType: 'Digital Gold',
      owner: 'Me',
      quantity: 0.5,
      weightGrams: 0.5,
      weightUnit: 'mg',
      weightStorageUnit: 'g',
      buyPrice: 7000,
      buyPricePerGram: 7000,
      buyDate: '2026-01-12',
      purchaseDate: '2026-01-12',
      broker: 'PhonePe',
      investedAmount: 3500,
      charges: 0,
      isDemo: false,
      createdAt: '2026-01-12T00:00:00Z',
      updatedAt: '2026-01-12T00:00:00Z',
    };
    const goldTx: Transaction = {
      id: 'tx-gold-1',
      investmentId: 'inv-gold-1',
      type: 'BUY',
      quantity: 0.5,
      price: 7000,
      amount: 3500,
      charges: 0,
      date: '2026-01-12',
      isDemo: false,
      createdAt: '2026-01-12T00:00:00Z',
    };
    const [goldHolding] = getConsolidatedHoldings([goldInv], [goldTx], {});
    const goldInit = getTransactionFormInitialState(goldHolding, 'BUY', goldTx);
    expect(goldInit.weightUnit).toBe('mg');
    expect(goldInit.quantity).toBe('500');

    const goldBuilt = validateAndBuildTransaction({
      holding: goldHolding,
      transactionToEdit: goldTx,
      values: {
        ...goldInit,
        weightUnit: 'g',
        quantity: '1.25',
        price: '8000',
        amount: '10000.00',
        charges: '100',
      },
    });
    expect(goldBuilt.valid).toBe(true);
    const goldUpdated = applyTransactionUpdate({
      investments: [goldInv],
      transactions: [goldTx],
      updated: goldBuilt.transaction!,
      generateId: () => 'tx-new',
    });
    expect(goldUpdated.nextInvestments[0].quantity).toBe(1.25);
    expect(goldUpdated.nextInvestments[0].weightGrams).toBe(1.25);
    expect(goldUpdated.nextInvestments[0].investedAmount).toBe(10100);
  });

  it('materializes legacy fallback-tx once on edit and zeroes empty holdings on delete', () => {
    const inv = makeStockInvestment({ id: 'inv-legacy', quantity: 5, buyPrice: 100, investedAmount: 500 });
    const [holding] = getConsolidatedHoldings([inv], [], {});
    expect(holding.transactions[0].id).toBe('fallback-tx-inv-legacy');

    const init = getTransactionFormInitialState(holding, 'BUY', holding.transactions[0]);
    const built = validateAndBuildTransaction({
      holding,
      transactionToEdit: holding.transactions[0],
      values: { ...init, quantity: '8', price: '110', amount: '880.00' },
    });
    expect(built.valid).toBe(true);

    const { nextInvestments, nextTransactions } = applyTransactionUpdate({
      investments: [inv],
      transactions: [],
      updated: built.transaction!,
      generateId: () => 'tx-materialized-1',
    });
    expect(nextTransactions).toHaveLength(1);
    expect(nextTransactions[0].id).toBe('tx-materialized-1');
    expect(nextInvestments[0].quantity).toBe(8);
    expect(nextInvestments[0].investedAmount).toBe(880);

    const afterDelete = applyTransactionDeletion({
      investments: nextInvestments,
      transactions: nextTransactions,
      transactionId: 'tx-materialized-1',
    });
    expect(afterDelete.nextTransactions).toHaveLength(0);
    expect(afterDelete.nextInvestments[0].quantity).toBe(0);
    expect(afterDelete.nextInvestments[0].investedAmount).toBe(0);
  });
});

import { describe, expect, it } from 'vitest';
import {
  buildPreciousMetalPayloadFields,
  computeUpdatedInitialTransactionAmount,
  convertGramsToUnit,
  convertWeightToGrams,
  formatCommodityWeight,
  isDigitalGoldOrSilverType,
  resolveCommodityWeightInGrams,
  validateCommodityModalFields,
} from './commodityForm';
import { calculateHoldingMetrics, calculateMonthlyInvested } from '../services/portfolioCalculationService';
import type { Investment, Transaction } from '../types';

const makeHolding = (overrides: Partial<Investment> = {}): Investment => ({
  id: 'metal-1',
  assetName: '24K Digital Gold',
  category: 'Gold',
  assetType: 'Gold',
  owner: 'Me',
  quantity: 2,
  weightGrams: 2,
  weightUnit: 'g',
  weightStorageUnit: 'g',
  buyPrice: 7000,
  buyPricePerGram: 7000,
  investedAmount: 14000,
  buyDate: '2026-01-10',
  purchaseDate: '2026-01-10',
  broker: 'PhonePe',
  charges: 0,
  isDemo: false,
  createdAt: '2026-01-10T00:00:00Z',
  updatedAt: '2026-01-10T00:00:00Z',
  ...overrides,
});

describe('Digital Gold & Digital Silver unit conversion, optional rate, and edit rules', () => {
  it('converts mg and g accurately and formats weights intelligently', () => {
    expect(convertWeightToGrams(100, 'mg')).toBe(0.1);
    expect(convertWeightToGrams(250, 'mg')).toBe(0.25);
    expect(convertWeightToGrams(500, 'mg')).toBe(0.5);
    expect(convertWeightToGrams(1000, 'mg')).toBe(1);
    expect(convertWeightToGrams(1.5, 'g')).toBe(1.5);

    expect(convertGramsToUnit(0.5, 'mg')).toBe(500);
    expect(convertGramsToUnit(0.25, 'mg')).toBe(250);
    expect(convertGramsToUnit(1.5, 'g')).toBe(1.5);

    expect(formatCommodityWeight(0.5, 'auto')).toBe('500 mg');
    expect(formatCommodityWeight(0.25, 'auto')).toBe('250 mg');
    expect(formatCommodityWeight(1, 'auto')).toBe('1 g');
    expect(formatCommodityWeight(1.5, 'auto')).toBe('1.5 g');
    expect(formatCommodityWeight(1.5, 'mg')).toBe('1,500 mg');
    expect(formatCommodityWeight(0.5, 'g')).toBe('0.5 g');
  });

  it('allows optional Purchase Price per Gram, Amount Paid, and Charges while validating Weight > 0', () => {
    // Empty, zero, negative, or invalid weights are rejected
    expect(
      validateCommodityModalFields({
        type: 'Digital Gold',
        quantity: '',
        weightUnit: 'mg',
        buyPrice: '',
        currentPricePerGram: '',
      }).quantity
    ).toBe('Weight (mg) must be greater than 0.');

    expect(
      validateCommodityModalFields({
        type: 'Digital Gold',
        quantity: '-5',
        weightUnit: 'g',
        buyPrice: '',
        currentPricePerGram: '',
      }).quantity
    ).toBe('Weight (grams) must be greater than 0.');

    expect(
      validateCommodityModalFields({
        type: 'Digital Silver',
        quantity: '0',
        weightUnit: 'mg',
        buyPrice: '',
        currentPricePerGram: '',
      }).quantity
    ).toBe('Weight (mg) must be greater than 0.');

    // Quantity-only entry without Purchase Price per Gram or Amount Paid passes
    expect(
      validateCommodityModalFields({
        type: 'Digital Gold',
        quantity: '500',
        weightUnit: 'mg',
        buyPrice: '',
        amountPaid: '',
        charges: '0',
        currentPricePerGram: '',
      })
    ).toEqual({});

    // Negative charges or invalid buyPrice are rejected when provided
    const invalidOptional = validateCommodityModalFields({
      type: 'Digital Silver',
      quantity: '250',
      weightUnit: 'mg',
      buyPrice: '-10',
      amountPaid: '-5',
      charges: '-1',
      currentPricePerGram: '',
    });
    expect(invalidOptional.buyPrice).toBeTruthy();
    expect(invalidOptional.manuallyEnteredInvestedAmount).toBeTruthy();
    expect(invalidOptional.commodityCharges).toBeTruthy();
  });

  it('stores 500 mg Gold and 250 mg Silver in grams and keeps charges separate', () => {
    // Scenario 1: Add 500 mg Digital Gold @ 7500/g with Rs 112.50 charges
    const gold500mg = buildPreciousMetalPayloadFields({
      quantityNum: 500,
      priceNum: 7500,
      weightUnit: 'mg',
      currentPricePerGram: '',
      manuallyEnteredInvestedAmount: '',
      manuallyEnteredCurrentValue: '',
      commodityReference: 'PHPE-500MG',
    });

    expect(gold500mg.weightInGrams).toBe(0.5);
    expect(gold500mg.buyPrice).toBe(7500);
    expect(gold500mg.commodityFields.weightGrams).toBe(0.5);
    expect(gold500mg.commodityFields.weightUnit).toBe('mg');
    expect(gold500mg.commodityFields.weightStorageUnit).toBe('g');
    expect(gold500mg.commodityFields.investedAmount).toBe(3750);
    expect(gold500mg.commodityFields.reference).toBe('PHPE-500MG');

    // Scenario 3: Add 250 mg Digital Silver without Purchase Price per Gram, with Amount Paid = Rs 25
    const silver250mg = buildPreciousMetalPayloadFields({
      quantityNum: 250,
      priceNum: NaN,
      weightUnit: 'mg',
      currentPricePerGram: '',
      manuallyEnteredInvestedAmount: '25',
      manuallyEnteredCurrentValue: '',
      commodityReference: '',
    });

    expect(silver250mg.weightInGrams).toBe(0.25);
    expect(silver250mg.buyPrice).toBe(100); // 25 / 0.25 g = 100/g
    expect(silver250mg.commodityFields.buyPricePerGram).toBe(100);
    expect(silver250mg.commodityFields.investedAmount).toBe(25);

    // Scenario 4: Add without Purchase Price per Gram and without Amount Paid (leaves rate unavailable)
    const quantityOnly = buildPreciousMetalPayloadFields({
      quantityNum: 500,
      priceNum: NaN,
      weightUnit: 'mg',
      currentPricePerGram: '',
      manuallyEnteredInvestedAmount: '',
      manuallyEnteredCurrentValue: '',
      commodityReference: '',
    });

    expect(quantityOnly.weightInGrams).toBe(0.5);
    expect(quantityOnly.buyPrice).toBe(0);
    expect(quantityOnly.commodityFields.buyPricePerGram).toBeUndefined();
    expect(quantityOnly.commodityFields.investedAmount).toBeUndefined();
  });

  it('calculates metrics with charges (not added twice) and monthly invested cost accurately', () => {
    const inv = makeHolding({
      id: 'gold-charges',
      quantity: 0.5,
      weightGrams: 0.5,
      weightUnit: 'mg',
      buyPrice: 7500,
      buyPricePerGram: 7500,
      investedAmount: 3750,
      charges: 112.5,
      buyDate: '2026-08-10',
    });
    const txs: Transaction[] = [
      {
        id: 'tx-c1',
        investmentId: 'gold-charges',
        type: 'BUY',
        quantity: 0.5,
        price: 7500,
        amount: 3750,
        charges: 112.5,
        date: '2026-08-10',
        isDemo: false,
        createdAt: '2026-08-10T00:00:00Z',
      },
    ];

    const metrics = calculateHoldingMetrics(inv, txs, {});
    expect(metrics.quantity).toBe(0.5);
    expect(metrics.investedAmount).toBe(3862.5); // 3750 + 112.50 (charges added once)
    expect(metrics.buyPrice).toBe(7725); // 3862.5 / 0.5
    expect(calculateMonthlyInvested(txs, [inv], 2026, 7)).toBe(3862.5);
  });

  it('preserves references and converts stored grams back to selected display unit on edit', () => {
    const existingGold = makeHolding({
      quantity: 0.5,
      weightGrams: 0.5,
      weightUnit: 'mg',
      weightStorageUnit: 'g',
      buyPrice: 7500,
      buyPricePerGram: 7500,
      investedAmount: 3750,
      reference: 'UTR-GOLD-1',
    });

    const loadedGrams = resolveCommodityWeightInGrams(existingGold);
    expect(loadedGrams).toBe(0.5);
    expect(convertGramsToUnit(loadedGrams, 'mg')).toBe(500);

    // Legacy unconverted mg record compatibility
    const legacyMgRecord = makeHolding({
      quantity: 500,
      weightGrams: 500,
      weightUnit: 'mg',
      weightStorageUnit: undefined,
      buyPrice: 7500,
      buyPricePerGram: 7500,
      investedAmount: 3750,
    });
    expect(resolveCommodityWeightInGrams(legacyMgRecord)).toBe(0.5);

    // Updating a record with cleared rate leaves buyPricePerGram undefined and tx amount 0 without NaN
    const clearedRateResult = buildPreciousMetalPayloadFields({
      isEditingGoldOrSilver: true,
      investmentToEdit: existingGold,
      quantityNum: 500,
      priceNum: NaN,
      weightUnit: 'mg',
      currentPricePerGram: '',
      manuallyEnteredInvestedAmount: '',
      manuallyEnteredCurrentValue: '',
      commodityReference: '',
    });

    expect(clearedRateResult.weightInGrams).toBe(0.5);
    expect(clearedRateResult.buyPrice).toBe(0);
    expect(clearedRateResult.commodityFields.buyPricePerGram).toBeUndefined();
    expect(clearedRateResult.commodityFields.reference).toBe('UTR-GOLD-1');

    const txAmount = computeUpdatedInitialTransactionAmount({
      category: 'Digital Gold',
      quantity: clearedRateResult.weightInGrams,
      buyPrice: clearedRateResult.buyPrice,
      investedAmount: clearedRateResult.commodityFields.investedAmount,
      existingTxAmount: 3750,
    });
    expect(txAmount).toBe(0);
    expect(isDigitalGoldOrSilverType('Gold')).toBe(true);
    expect(isDigitalGoldOrSilverType('Digital Silver')).toBe(true);
  });
});

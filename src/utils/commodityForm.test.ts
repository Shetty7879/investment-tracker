import { describe, expect, it } from 'vitest';
import {
  buildPreciousMetalPayloadFields,
  computeUpdatedInitialTransactionAmount,
  isDigitalGoldOrSilverType,
  shouldHideCommodityBuyPriceOnEdit,
  validateCommodityModalFields,
} from './commodityForm';
import { calculateHoldingMetrics } from '../services/portfolioCalculationService';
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

describe('Digital Gold & Digital Silver form add/update rules', () => {
  it('shows and requires Purchase Price Per Gram when adding Digital Gold or Digital Silver', () => {
    expect(shouldHideCommodityBuyPriceOnEdit('Digital Gold', null)).toBe(false);
    expect(shouldHideCommodityBuyPriceOnEdit('Digital Silver', null)).toBe(false);

    const goldErrors = validateCommodityModalFields({
      type: 'Digital Gold',
      investmentToEdit: null,
      quantity: '1.5',
      buyPrice: '',
      currentPricePerGram: '',
    });
    expect(goldErrors.buyPrice).toBe('Buy Price per Gram must be greater than 0.');

    const silverErrors = validateCommodityModalFields({
      type: 'Digital Silver',
      investmentToEdit: null,
      quantity: '10',
      buyPrice: '0',
      currentPricePerGram: '',
    });
    expect(silverErrors.buyPrice).toBe('Buy Price per Gram must be greater than 0.');

    const validAdd = validateCommodityModalFields({
      type: 'Digital Gold',
      investmentToEdit: null,
      quantity: '1.5',
      buyPrice: '7500',
      currentPricePerGram: '',
    });
    expect(validAdd).toEqual({});
  });

  it('hides Purchase Price Per Gram and skips required validation when updating Digital Gold or Digital Silver', () => {
    const existingGold = makeHolding();
    const existingSilver = makeHolding({
      id: 'silver-1',
      assetName: 'Digital Silver',
      category: 'Silver',
      assetType: 'Silver',
      buyPrice: 85,
      buyPricePerGram: 85,
      investedAmount: 850,
      quantity: 10,
      weightGrams: 10,
    });

    expect(shouldHideCommodityBuyPriceOnEdit('Digital Gold', existingGold)).toBe(true);
    expect(shouldHideCommodityBuyPriceOnEdit('Digital Silver', existingSilver)).toBe(true);
    expect(shouldHideCommodityBuyPriceOnEdit('Digital Platinum', existingGold)).toBe(false);

    expect(
      validateCommodityModalFields({
        type: 'Digital Gold',
        investmentToEdit: existingGold,
        quantity: '2',
        buyPrice: '',
        currentPricePerGram: '',
      })
    ).toEqual({});

    expect(
      validateCommodityModalFields({
        type: 'Digital Silver',
        investmentToEdit: existingSilver,
        quantity: '10',
        buyPrice: '',
        currentPricePerGram: '',
      })
    ).toEqual({});
  });

  it('preserves historical buyPrice, buyPricePerGram, quantity, and investedAmount on update without NaN or overwriting ledger cost', () => {
    const existingGold = makeHolding({
      quantity: 1.5,
      weightGrams: 1.5,
      buyPrice: 7000,
      buyPricePerGram: 7000,
      investedAmount: 10815,
    });

    const result = buildPreciousMetalPayloadFields({
      isEditingGoldOrSilver: true,
      investmentToEdit: existingGold,
      quantityNum: 1.5,
      priceNum: NaN,
      weightUnit: 'g',
      currentPricePerGram: '',
      manuallyEnteredInvestedAmount: '10815',
      manuallyEnteredCurrentValue: '',
      commodityReference: '',
    });

    expect(result.buyPrice).toBe(7000);
    expect(result.commodityFields.buyPricePerGram).toBe(7000);
    expect(result.commodityFields.weightGrams).toBe(1.5);
    expect(result.commodityFields.investedAmount).toBe(10815);

    // Updating a legacy record without buyPrice does not produce NaN and keeps accounting intact
    const legacySilver = makeHolding({
      id: 'silver-legacy',
      category: 'Silver',
      assetType: 'Silver',
      quantity: 25,
      weightGrams: 25,
      buyPrice: 0,
      buyPricePerGram: undefined,
      investedAmount: 2250,
    });

    const legacyResult = buildPreciousMetalPayloadFields({
      isEditingGoldOrSilver: true,
      investmentToEdit: legacySilver,
      quantityNum: 25,
      priceNum: NaN,
      weightUnit: 'g',
      currentPricePerGram: '',
      manuallyEnteredInvestedAmount: '2250',
      manuallyEnteredCurrentValue: '',
      commodityReference: '',
    });

    expect(legacyResult.buyPrice).toBe(0);
    expect(legacyResult.commodityFields.buyPricePerGram).toBeUndefined();
    expect(legacyResult.commodityFields.investedAmount).toBe(2250);

    const updatedSilver: Investment = {
      ...legacySilver,
      buyPrice: legacyResult.buyPrice,
      ...legacyResult.commodityFields,
    };

    const txAmount = computeUpdatedInitialTransactionAmount({
      category: updatedSilver.category,
      quantity: updatedSilver.quantity,
      buyPrice: updatedSilver.buyPrice,
      investedAmount: updatedSilver.investedAmount,
      existingTxAmount: 2250,
    });
    expect(txAmount).toBe(2250);

    const txs: Transaction[] = [
      {
        id: 'tx-silver-1',
        investmentId: updatedSilver.id,
        type: 'BUY',
        quantity: 25,
        price: 90,
        amount: txAmount,
        charges: 0,
        date: '2026-01-10',
        isDemo: false,
        createdAt: '2026-01-10T00:00:00Z',
      },
    ];

    const metrics = calculateHoldingMetrics(updatedSilver, txs, {});
    expect(metrics.quantity).toBe(25);
    expect(metrics.investedAmount).toBe(2250);
    expect(isDigitalGoldOrSilverType('Gold')).toBe(true);
    expect(isDigitalGoldOrSilverType('Digital Silver')).toBe(true);
  });
});

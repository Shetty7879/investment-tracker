import type { Investment } from '../types';

export type CommodityWeightUnit = 'g' | 'mg';
export type CommodityDisplayUnit = 'auto' | 'g' | 'mg';

const roundToPrecision = (val: number, decimals: number): number => {
  if (!isFinite(val) || isNaN(val)) return 0;
  const factor = 10 ** decimals;
  const rounded = Math.round(val * factor) / factor;
  return rounded === 0 ? 0 : rounded;
};

/**
 * Checks whether an investment type or asset category refers to Digital Gold or Digital Silver.
 */
export function isDigitalGoldOrSilverType(typeOrCategory?: string | null): boolean {
  const clean = (typeOrCategory || '').trim().toLowerCase();
  return (
    clean === 'digital gold' ||
    clean === 'digital silver' ||
    clean === 'gold' ||
    clean === 'silver'
  );
}

/**
 * Converts a user-entered weight in mg or g into grams (the single internal storage standard).
 * 1 g = 1000 mg.
 */
export function convertWeightToGrams(value: number, unit: CommodityWeightUnit = 'g'): number {
  if (!isFinite(value) || isNaN(value) || value <= 0) return 0;
  return unit === 'mg' ? roundToPrecision(value / 1000, 6) : roundToPrecision(value, 6);
}

/**
 * Converts a stored gram weight into the requested display unit ('g' or 'mg').
 */
export function convertGramsToUnit(grams: number, unit: CommodityWeightUnit = 'g'): number {
  if (!isFinite(grams) || isNaN(grams) || grams <= 0) return 0;
  return unit === 'mg' ? roundToPrecision(grams * 1000, 4) : roundToPrecision(grams, 6);
}

/**
 * Intelligently formats a weight stored in grams:
 * - 'auto' (default): below 1 g (and > 0) displays in mg; 1 g or above displays in g.
 * - 'mg': always displays in mg.
 * - 'g': always displays in g.
 */
export function formatCommodityWeight(
  grams: number,
  displayUnit: CommodityDisplayUnit = 'auto'
): string {
  const safeGrams = !isFinite(grams) || isNaN(grams) || grams < 0 ? 0 : grams;

  if (displayUnit === 'mg' || (displayUnit === 'auto' && safeGrams > 0 && safeGrams < 1)) {
    const mg = roundToPrecision(safeGrams * 1000, 4);
    return `${mg.toLocaleString('en-IN', { maximumFractionDigits: 4 })} mg`;
  }

  const g = roundToPrecision(safeGrams, 4);
  return `${g.toLocaleString('en-IN', { maximumFractionDigits: 4 })} g`;
}

/**
 * Resolves the stored weight of a commodity investment in grams, safely handling both:
 * - standardized gram records (weightStorageUnit === 'g', weightUnit === 'g', or gram-scale decimals)
 * - legacy records that stored raw mg numbers before gram normalization
 */
export function resolveCommodityWeightInGrams(inv: Partial<Investment> & { unit?: string }): number {
  const rawQty = inv.weightGrams ?? inv.quantity ?? 0;
  if (!isFinite(rawQty) || isNaN(rawQty) || rawQty <= 0) return 0;

  if (inv.weightStorageUnit === 'g') {
    return rawQty;
  }

  const unitClean = (inv.weightUnit || inv.unit || '').trim().toLowerCase();
  if (unitClean !== 'mg') {
    return rawQty;
  }

  const rate =
    typeof inv.buyPricePerGram === 'number' && inv.buyPricePerGram > 0
      ? inv.buyPricePerGram
      : typeof inv.buyPrice === 'number' && inv.buyPrice > 0
        ? inv.buyPrice
        : 0;
  const invested =
    typeof inv.investedAmount === 'number'
      ? inv.investedAmount
      : parseFloat((inv.investedAmount as any) || '0');

  if (rate > 0 && !isNaN(invested) && invested > 0) {
    const diffAsGrams = Math.abs(rawQty * rate - invested);
    const diffAsMg = Math.abs((rawQty / 1000) * rate - invested);
    return diffAsMg < diffAsGrams ? roundToPrecision(rawQty / 1000, 6) : rawQty;
  }

  // Legacy unflagged mg records typically hold numbers >= 10 (e.g. 250 mg, 500 mg)
  if (rawQty >= 10) {
    return roundToPrecision(rawQty / 1000, 6);
  }

  return rawQty;
}

/**
 * Purchase Price Per Gram is optional for Digital Gold & Digital Silver on both add and edit.
 * Never hidden on edit so users can view, enter, or clear it freely.
 */
export function shouldHideCommodityBuyPriceOnEdit(
  _type: string,
  _investmentToEdit?: Investment | null
): boolean {
  return false;
}

/**
 * Validates Digital Gold, Digital Silver, and Digital Platinum modal fields.
 * - Weight is mandatory and must be > 0 (rejects negative, zero, and invalid numbers).
 * - Purchase Price Per Gram is OPTIONAL; if supplied, must be > 0.
 * - Amount Paid is OPTIONAL; if supplied, must be > 0 (or >= 0).
 * - Charges / GST is OPTIONAL; if supplied, must be >= 0.
 */
export function validateCommodityModalFields(params: {
  type: string;
  investmentToEdit?: Investment | null;
  quantity: string;
  weightUnit?: CommodityWeightUnit;
  buyPrice: string;
  amountPaid?: string;
  charges?: string;
  currentPricePerGram: string;
}): Record<string, string> {
  const errs: Record<string, string> = {};
  const unitLabel = params.weightUnit === 'mg' ? 'mg' : 'grams';
  const qtyTrimmed = (params.quantity || '').trim();
  const qtyNum = Number(qtyTrimmed);

  if (!qtyTrimmed || isNaN(qtyNum) || !isFinite(qtyNum) || qtyNum <= 0) {
    errs.quantity = `Weight (${unitLabel}) must be greater than 0.`;
  }

  const buyPriceTrimmed = (params.buyPrice || '').trim();
  if (buyPriceTrimmed !== '') {
    const priceNum = Number(buyPriceTrimmed);
    if (isNaN(priceNum) || !isFinite(priceNum) || priceNum <= 0) {
      errs.buyPrice = 'Purchase Price per Gram must be greater than 0.';
    }
  }

  const amountTrimmed = (params.amountPaid || '').trim();
  if (amountTrimmed !== '') {
    const amountNum = Number(amountTrimmed);
    if (isNaN(amountNum) || !isFinite(amountNum) || amountNum < 0) {
      errs.manuallyEnteredInvestedAmount = 'Amount Paid cannot be negative or invalid.';
    }
  }

  const chargesTrimmed = (params.charges || '').trim();
  if (chargesTrimmed !== '') {
    const chargesNum = Number(chargesTrimmed);
    if (isNaN(chargesNum) || !isFinite(chargesNum) || chargesNum < 0) {
      errs.commodityCharges = 'Charges / GST cannot be negative.';
    }
  }

  const curPriceTrimmed = (params.currentPricePerGram || '').trim();
  if (curPriceTrimmed !== '') {
    const curPricePGNum = Number(curPriceTrimmed);
    if (isNaN(curPricePGNum) || !isFinite(curPricePGNum) || curPricePGNum <= 0) {
      errs.currentPricePerGram = 'Current Price per Gram must be greater than 0.';
    }
  }

  return errs;
}

/**
 * Builds commodity-specific fields and buyPrice for InvestmentModal submission.
 * - Converts entered weight into grams (`weightGrams` and `quantity` are ALWAYS stored in grams).
 * - Keeps charges separate from purchase price & asset acquisition cost (Amount Paid).
 * - If Purchase Price per Gram is omitted and Amount Paid + Weight are available, derives:
 *   Purchase Price per Gram = Amount Paid / Weight in grams.
 * - If neither rate nor amount is supplied, leaves rate unavailable without forcing a value.
 */
type CommodityPayloadFields = Partial<Investment> & { reference?: string };

export function buildPreciousMetalPayloadFields(params: {
  isEditingGoldOrSilver?: boolean;
  investmentToEdit?: (Investment & { reference?: string }) | null;
  quantityNum: number;
  priceNum: number;
  weightUnit: CommodityWeightUnit;
  currentPricePerGram: string;
  manuallyEnteredInvestedAmount: string;
  manuallyEnteredCurrentValue: string;
  commodityReference: string;
}): {
  weightInGrams: number;
  buyPrice: number;
  commodityFields: CommodityPayloadFields;
} {
  const {
    investmentToEdit,
    quantityNum,
    priceNum,
    weightUnit,
    currentPricePerGram,
    manuallyEnteredInvestedAmount,
    manuallyEnteredCurrentValue,
    commodityReference,
  } = params;

  const weightInGrams = convertWeightToGrams(quantityNum, weightUnit);

  const parsedManualInvested = parseFloat(manuallyEnteredInvestedAmount);
  const hasManualInvested =
    manuallyEnteredInvestedAmount.trim() !== '' &&
    !isNaN(parsedManualInvested) &&
    isFinite(parsedManualInvested) &&
    parsedManualInvested > 0;

  const hasExplicitRate = !isNaN(priceNum) && isFinite(priceNum) && priceNum > 0;

  // Auto-derive per-gram rate when Purchase Price per Gram is omitted but Amount Paid & Weight exist
  const resolvedPricePerGram: number | undefined = hasExplicitRate
    ? roundToPrecision(priceNum, 4)
    : hasManualInvested && weightInGrams > 0
      ? roundToPrecision(parsedManualInvested / weightInGrams, 2)
      : undefined;

  const resolvedAssetCost: number | undefined = hasManualInvested
    ? roundToPrecision(parsedManualInvested, 2)
    : resolvedPricePerGram !== undefined && weightInGrams > 0
      ? roundToPrecision(weightInGrams * resolvedPricePerGram, 2)
      : undefined;

  const parsedCurPrice = parseFloat(currentPricePerGram);
  const validCurPrice =
    currentPricePerGram.trim() !== '' && !isNaN(parsedCurPrice) && isFinite(parsedCurPrice) && parsedCurPrice > 0
      ? parsedCurPrice
      : undefined;

  const parsedCurVal = parseFloat(manuallyEnteredCurrentValue);
  const validCurVal =
    manuallyEnteredCurrentValue.trim() !== '' && !isNaN(parsedCurVal) && isFinite(parsedCurVal) && parsedCurVal > 0
      ? parsedCurVal
      : undefined;

  const trimmedRef = commodityReference.trim();
  const effectiveReference = trimmedRef || (investmentToEdit?.reference ? investmentToEdit.reference : undefined);

  return {
    weightInGrams,
    buyPrice: resolvedPricePerGram ?? 0,
    commodityFields: {
      weightGrams: weightInGrams,
      weightUnit,
      weightStorageUnit: 'g',
      buyPricePerGram: resolvedPricePerGram,
      currentPricePerGram: validCurPrice,
      currentPrice: validCurPrice,
      investedAmount: resolvedAssetCost,
      currentValue: validCurVal,
      reference: effectiveReference,
    },
  };
}

/**
 * Computes the updated initial BUY transaction amount without forcing quantity * buyPrice
 * over explicit investedAmount for Mutual Funds, IPOs, Digital Gold, or Digital Silver.
 */
export function computeUpdatedInitialTransactionAmount(params: {
  category: string;
  quantity: number;
  buyPrice: number;
  investedAmount?: number;
  existingTxAmount?: number;
}): number {
  const { category, quantity, buyPrice, investedAmount, existingTxAmount } = params;
  if (
    category === 'Mutual Funds' ||
    category === 'IPOs' ||
    isDigitalGoldOrSilverType(category)
  ) {
    if (investedAmount !== undefined && investedAmount !== null && !isNaN(investedAmount)) {
      return investedAmount;
    }
    if (isDigitalGoldOrSilverType(category) && (!buyPrice || isNaN(buyPrice) || buyPrice <= 0)) {
      return 0;
    }
    if ((!buyPrice || isNaN(buyPrice) || buyPrice <= 0) && existingTxAmount !== undefined) {
      return existingTxAmount;
    }
    return roundToPrecision(quantity * (buyPrice || 0), 2);
  }
  return quantity * buyPrice;
}

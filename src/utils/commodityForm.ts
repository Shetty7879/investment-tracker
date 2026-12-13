import type { Investment } from '../types';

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
 * Returns true when editing an existing Digital Gold or Digital Silver holding,
 * where Purchase Price Per Gram should be hidden and not required.
 */
export function shouldHideCommodityBuyPriceOnEdit(
  type: string,
  investmentToEdit?: Investment | null
): boolean {
  return Boolean(investmentToEdit) && isDigitalGoldOrSilverType(type);
}

/**
 * Validates Digital Gold, Digital Silver, and Digital Platinum modal fields.
 * Purchase Price Per Gram is required when creating a new holding or editing Digital Platinum,
 * and skipped when updating an existing Digital Gold or Digital Silver holding.
 */
export function validateCommodityModalFields(params: {
  type: string;
  investmentToEdit?: Investment | null;
  quantity: string;
  buyPrice: string;
  currentPricePerGram: string;
}): Record<string, string> {
  const errs: Record<string, string> = {};
  const qtyNum = parseFloat(params.quantity);
  const priceNum = parseFloat(params.buyPrice);
  const curPricePGNum = parseFloat(params.currentPricePerGram);
  const hideBuyPrice = shouldHideCommodityBuyPriceOnEdit(params.type, params.investmentToEdit);

  if (!params.quantity || isNaN(qtyNum) || qtyNum <= 0) {
    errs.quantity = 'Weight (grams) must be greater than 0.';
  }

  if (!hideBuyPrice && (!params.buyPrice || isNaN(priceNum) || priceNum <= 0)) {
    errs.buyPrice = 'Buy Price per Gram must be greater than 0.';
  }

  if (params.currentPricePerGram && (isNaN(curPricePGNum) || curPricePGNum <= 0)) {
    errs.currentPricePerGram = 'Current Price per Gram must be greater than 0.';
  }

  return errs;
}

/**
 * Builds the commodity-specific fields and buyPrice for InvestmentModal submission.
 * Preserves historical purchase prices and investedAmount when updating Digital Gold or Digital Silver.
 */
type CommodityPayloadFields = Partial<Investment> & { reference?: string };

export function buildPreciousMetalPayloadFields(params: {
  isEditingGoldOrSilver: boolean;
  investmentToEdit?: (Investment & { reference?: string }) | null;
  quantityNum: number;
  priceNum: number;
  weightUnit: 'g' | 'mg';
  currentPricePerGram: string;
  manuallyEnteredInvestedAmount: string;
  manuallyEnteredCurrentValue: string;
  commodityReference: string;
}): {
  buyPrice: number;
  commodityFields: CommodityPayloadFields;
} {
  const {
    isEditingGoldOrSilver,
    investmentToEdit,
    quantityNum,
    priceNum,
    weightUnit,
    currentPricePerGram,
    manuallyEnteredInvestedAmount,
    manuallyEnteredCurrentValue,
    commodityReference,
  } = params;

  const parsedManualInvested = parseFloat(manuallyEnteredInvestedAmount);
  const hasManualInvested =
    manuallyEnteredInvestedAmount.trim() !== '' &&
    !isNaN(parsedManualInvested) &&
    isFinite(parsedManualInvested);

  if (isEditingGoldOrSilver && investmentToEdit) {
    const preservedBuyPrice =
      typeof investmentToEdit.buyPrice === 'number' && !isNaN(investmentToEdit.buyPrice)
        ? investmentToEdit.buyPrice
        : typeof investmentToEdit.buyPricePerGram === 'number' && !isNaN(investmentToEdit.buyPricePerGram)
          ? investmentToEdit.buyPricePerGram
          : 0;

    const preservedBuyPricePerGram =
      investmentToEdit.buyPricePerGram !== undefined && !isNaN(investmentToEdit.buyPricePerGram)
        ? investmentToEdit.buyPricePerGram
        : undefined;

    return {
      buyPrice: preservedBuyPrice,
      commodityFields: {
        weightGrams: quantityNum,
        weightUnit,
        ...(preservedBuyPricePerGram !== undefined ? { buyPricePerGram: preservedBuyPricePerGram } : {}),
        currentPricePerGram: currentPricePerGram ? parseFloat(currentPricePerGram) : undefined,
        currentPrice: currentPricePerGram ? parseFloat(currentPricePerGram) : undefined,
        investedAmount: hasManualInvested ? parsedManualInvested : investmentToEdit.investedAmount,
        currentValue: manuallyEnteredCurrentValue ? parseFloat(manuallyEnteredCurrentValue) : undefined,
        reference: commodityReference.trim() || investmentToEdit.reference || undefined,
      },
    };
  }

  return {
    buyPrice: priceNum,
    commodityFields: {
      weightGrams: quantityNum,
      weightUnit,
      buyPricePerGram: priceNum,
      currentPricePerGram: currentPricePerGram ? parseFloat(currentPricePerGram) : undefined,
      currentPrice: currentPricePerGram ? parseFloat(currentPricePerGram) : undefined,
      investedAmount: hasManualInvested
        ? parsedManualInvested
        : !isNaN(quantityNum) && !isNaN(priceNum)
          ? quantityNum * priceNum
          : undefined,
      currentValue: manuallyEnteredCurrentValue ? parseFloat(manuallyEnteredCurrentValue) : undefined,
      reference: commodityReference.trim() || undefined,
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
    if ((!buyPrice || isNaN(buyPrice) || buyPrice <= 0) && existingTxAmount !== undefined) {
      return existingTxAmount;
    }
    return quantity * (buyPrice || 0);
  }
  return quantity * buyPrice;
}

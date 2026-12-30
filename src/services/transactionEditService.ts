import type { Investment, Transaction } from '../types';
import type { ConsolidatedHolding } from '../utils/consolidation';
import {
  calculateHoldingMetrics,
  isCommodityCategory,
  isMutualFundCategory,
} from './portfolioCalculationService';
import type { MarketPriceData } from './marketDataService';
import { getMutualFundTransactionMetrics } from '../utils/calculations';
import { normalizeYMDString } from '../components/calendar-9';
import {
  convertGramsToUnit,
  convertWeightToGrams,
  formatCommodityWeight,
  isDigitalGoldOrSilverType,
  type CommodityWeightUnit,
} from '../utils/commodityForm';

export interface TransactionFormValues {
  mode: 'BUY' | 'SELL';
  date: string;
  quantity: string;
  weightUnit: CommodityWeightUnit;
  price: string;
  amount: string;
  charges: string;
  reference: string;
  notes: string;
}

export interface TransactionValidationResult {
  valid: boolean;
  error?: string;
  transaction?: Transaction;
}

const roundTo = (value: number, decimals: number): number => {
  if (!isFinite(value) || isNaN(value)) return 0;
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  return rounded === 0 ? 0 : rounded;
};

export const isTransactionEditable = (tx?: Pick<Transaction, 'type'> | null): boolean => {
  return !!tx && (tx.type === 'BUY' || tx.type === 'SELL');
};

/**
 * Formats numeric values cleanly for editable inputs without trailing unnecessary zeroes.
 */
const formatEditableNumber = (value: number, maxDecimals: number = 4): string => {
  if (!isFinite(value) || isNaN(value) || value <= 0) return '';
  return String(roundTo(value, maxDecimals));
};

/**
 * Computes initial form state for either adding a new BUY/SELL transaction
 * or editing an existing Transaction Activity Log row.
 */
export function getTransactionFormInitialState(
  holding: ConsolidatedHolding,
  initialMode: 'BUY' | 'SELL' = 'BUY',
  transactionToEdit?: Transaction | null
): TransactionFormValues {
  const category = holding.category || holding.primaryInvestment?.category || holding.primaryInvestment?.assetType || '';
  const holdingIsCommodity = isCommodityCategory(category);
  const holdingIsMF = isMutualFundCategory(category);

  if (transactionToEdit) {
    const mode: 'BUY' | 'SELL' = transactionToEdit.type === 'SELL' ? 'SELL' : 'BUY';
    const normalizedDate =
      normalizeYMDString(transactionToEdit.date) || new Date().toISOString().split('T')[0];

    const normalizedMF = holdingIsMF
      ? getMutualFundTransactionMetrics(transactionToEdit, holding.primaryInvestment)
      : null;

    const rawQtyGramsOrUnits = normalizedMF
      ? normalizedMF.quantity
      : Number(transactionToEdit.quantity ?? 0);

    const preferredUnit: CommodityWeightUnit = holdingIsCommodity
      ? rawQtyGramsOrUnits > 0 && rawQtyGramsOrUnits < 1
        ? 'mg'
        : 'g'
      : 'g';

    const displayQty = holdingIsCommodity
      ? convertGramsToUnit(rawQtyGramsOrUnits, preferredUnit)
      : rawQtyGramsOrUnits;

    const rawPrice = normalizedMF
      ? normalizedMF.price
      : Number(transactionToEdit.price ?? 0);

    const rawAmount = normalizedMF
      ? normalizedMF.amount
      : Number(transactionToEdit.amount ?? 0);

    const fallbackAmount =
      rawAmount > 0
        ? rawAmount
        : rawQtyGramsOrUnits > 0 && rawPrice > 0
          ? roundTo(rawQtyGramsOrUnits * rawPrice, 2)
          : 0;

    const derivedPrice =
      rawPrice > 0
        ? rawPrice
        : fallbackAmount > 0 && rawQtyGramsOrUnits > 0
          ? roundTo(fallbackAmount / rawQtyGramsOrUnits, 4)
          : 0;

    return {
      mode,
      date: normalizedDate,
      quantity: displayQty > 0 ? String(displayQty) : '',
      weightUnit: preferredUnit,
      price:
        holdingIsCommodity && rawPrice <= 0
          ? ''
          : formatEditableNumber(derivedPrice, holdingIsMF ? 4 : 4),
      amount: fallbackAmount > 0 ? roundTo(fallbackAmount, 2).toFixed(2) : '',
      charges: String(Math.max(0, Number(transactionToEdit.charges ?? 0) || 0)),
      reference: transactionToEdit.reference || '',
      notes: transactionToEdit.notes || '',
    };
  }

  const preferredUnit: CommodityWeightUnit =
    holdingIsCommodity && holding.primaryInvestment?.weightUnit === 'mg' ? 'mg' : 'g';
  const initialQty = holdingIsCommodity && preferredUnit === 'mg' ? '500' : '1';
  const targetPrice = holding.metrics.currentPrice
    ? String(holding.metrics.currentPrice)
    : holding.averageBuyPrice
      ? String(holding.averageBuyPrice)
      : holding.primaryInvestment.buyPrice
        ? String(holding.primaryInvestment.buyPrice)
        : '';

  const q = parseFloat(initialQty);
  const p = parseFloat(targetPrice);
  const effectiveQty = holdingIsCommodity ? convertWeightToGrams(q, preferredUnit) : q;
  const computedAmount =
    !isNaN(effectiveQty) && !isNaN(p) && effectiveQty > 0 && p > 0
      ? (effectiveQty * p).toFixed(2)
      : '';

  return {
    mode: initialMode,
    date: new Date().toISOString().split('T')[0],
    quantity: initialQty,
    weightUnit: preferredUnit,
    price: targetPrice,
    amount: computedAmount,
    charges: '0',
    reference: '',
    notes: '',
  };
}

/**
 * Recalculates gross transaction amount whenever quantity, weight unit, or unit price changes.
 */
export function recalculateAmountFromQtyAndPrice(
  qtyVal: string,
  priceVal: string,
  unitVal: CommodityWeightUnit,
  isCommodity: boolean
): string | null {
  if (priceVal.trim() === '') {
    return isCommodity ? null : '';
  }
  const q = parseFloat(qtyVal);
  const p = parseFloat(priceVal);
  const effectiveQty = isCommodity ? convertWeightToGrams(q, unitVal) : q;
  if (!isNaN(effectiveQty) && !isNaN(p) && effectiveQty > 0 && p > 0) {
    return (effectiveQty * p).toFixed(2);
  }
  return '';
}

/**
 * Recalculates price per share / NAV / price per gram when Amount is edited directly.
 */
export function recalculatePriceFromAmountAndQty(
  amountVal: string,
  qtyVal: string,
  unitVal: CommodityWeightUnit,
  isCommodity: boolean
): string | null {
  if (amountVal.trim() === '') {
    return isCommodity ? null : '';
  }
  const amt = parseFloat(amountVal);
  const q = parseFloat(qtyVal);
  const effectiveQty = isCommodity ? convertWeightToGrams(q, unitVal) : q;
  if (!isNaN(amt) && !isNaN(effectiveQty) && amt > 0 && effectiveQty > 0) {
    return formatEditableNumber(amt / effectiveQty, 4);
  }
  return null;
}

/**
 * Computes net cash impact including/excluding transaction charges without changing
 * the gross principal stored on `tx.amount`.
 */
export function computeNetTransactionTotal(
  mode: 'BUY' | 'SELL',
  amountVal: string,
  chargesVal: string
): number {
  const amt = parseFloat(amountVal);
  const chg = parseFloat(chargesVal);
  const safeAmt = !isNaN(amt) && isFinite(amt) && amt > 0 ? amt : 0;
  const safeChg = !isNaN(chg) && isFinite(chg) && chg > 0 ? chg : 0;
  if (safeAmt <= 0) return 0;
  return mode === 'BUY'
    ? roundTo(safeAmt + safeChg, 2)
    : roundTo(Math.max(0, safeAmt - safeChg), 2);
}

/**
 * Calculates how much quantity is available for SELL when adding or editing a transaction.
 * Accounts for the transaction being edited so modifying an existing SELL (or flipping BUY->SELL)
 * compares against the holding's balance without that transaction.
 */
export function getAvailableSellQuantityForModal(
  holding: ConsolidatedHolding,
  transactionToEdit?: Transaction | null
): number {
  const current = Math.max(0, holding.currentQuantity || 0);
  if (!transactionToEdit) return current;

  if (transactionToEdit.type === 'SELL') {
    return roundTo(current + (transactionToEdit.quantity || 0), 6);
  }
  if (transactionToEdit.type === 'BUY') {
    return roundTo(Math.max(0, current - (transactionToEdit.quantity || 0)), 6);
  }
  return current;
}

/**
 * Checks chronological transaction history to confirm no SELL exceeds held units
 * after adding or editing a transaction.
 */
function validateChronologicalLedger(
  holding: ConsolidatedHolding,
  candidateTx: Transaction,
  isEditing: boolean
): string | null {
  const baseTxs = holding.transactions || [];
  const nextTxs = isEditing
    ? baseTxs.map((tx) => (tx.id === candidateTx.id ? candidateTx : tx))
    : [...baseTxs, candidateTx];

  const sorted = [...nextTxs].sort((a, b) => {
    const timeDiff = new Date(a.date).getTime() - new Date(b.date).getTime();
    if (timeDiff !== 0) return timeDiff;
    if (a.type === b.type) return 0;
    if (a.type === 'BUY') return -1;
    if (b.type === 'BUY') return 1;
    return 0;
  });

  const isCommodity = isCommodityCategory(holding.category);
  let runningQty = 0;

  for (const tx of sorted) {
    if (tx.type === 'BUY') {
      runningQty += tx.quantity || 0;
    } else if (tx.type === 'SELL') {
      const sellQty = tx.quantity || 0;
      if (sellQty > runningQty + 0.00001) {
        const avail = Math.max(0, runningQty);
        const availDisplay = isCommodity
          ? formatCommodityWeight(avail, 'auto')
          : avail.toLocaleString(undefined, { maximumFractionDigits: 4 });
        if (candidateTx.type === 'BUY' && isEditing) {
          return `Reducing this BUY would leave only ${availDisplay} available for the SELL on ${tx.date}.`;
        }
        return `Only ${availDisplay} available to sell on ${tx.date}.`;
      }
      runningQty = Math.max(0, runningQty - sellQty);
    } else if (tx.type === 'SPLIT') {
      const ratioParts = (tx.ratio || '1:1').split(':');
      const oldRatio = parseFloat(ratioParts[0]) || 1;
      const newRatio = parseFloat(ratioParts[1]) || 1;
      if (oldRatio > 0 && newRatio > 0) {
        runningQty = runningQty * (newRatio / oldRatio);
      }
    }
  }

  return null;
}

/**
 * Validates all editable transaction fields and returns a ready-to-save Transaction record.
 * When `transactionToEdit` is provided, preserves `id`, `investmentId`, and `createdAt`.
 */
export function validateAndBuildTransaction(params: {
  holding: ConsolidatedHolding;
  values: TransactionFormValues;
  transactionToEdit?: Transaction | null;
}): TransactionValidationResult {
  const { holding, values, transactionToEdit } = params;
  const category = holding.category || holding.primaryInvestment?.category || holding.primaryInvestment?.assetType || '';
  const isCommodity = isCommodityCategory(category);
  const isMutualFund = isMutualFundCategory(category);
  const quantityLabel = isMutualFund
    ? 'Units'
    : isCommodity
      ? `Weight (${values.weightUnit})`
      : 'Quantity / Shares';
  const priceLabel = isMutualFund
    ? 'NAV (₹)'
    : isCommodity
      ? 'Price per Gram (₹)'
      : 'Price per Share / Unit (₹)';

  const normalizedDate = normalizeYMDString(values.date);
  if (!normalizedDate) {
    return { valid: false, error: 'Please enter a valid transaction date.' };
  }

  const parsedRawQty = parseFloat(values.quantity);
  if (isNaN(parsedRawQty) || !isFinite(parsedRawQty) || parsedRawQty <= 0) {
    return { valid: false, error: `${quantityLabel} must be greater than 0.` };
  }

  const parsedQty = isCommodity
    ? convertWeightToGrams(parsedRawQty, values.weightUnit)
    : parsedRawQty;

  if (parsedQty <= 0) {
    return { valid: false, error: `${quantityLabel} must be greater than 0.` };
  }

  const priceTrimmed = values.price.trim();
  const parsedPrice = priceTrimmed === '' ? 0 : parseFloat(priceTrimmed);
  const amountTrimmed = values.amount.trim();
  const parsedAmount = amountTrimmed === '' ? 0 : parseFloat(amountTrimmed);
  const chargesTrimmed = values.charges.trim();
  const parsedCharges = chargesTrimmed === '' ? 0 : parseFloat(chargesTrimmed);

  if (isNaN(parsedCharges) || !isFinite(parsedCharges) || parsedCharges < 0) {
    return { valid: false, error: 'Charges cannot be negative.' };
  }

  if (isCommodity) {
    if (priceTrimmed !== '' && (isNaN(parsedPrice) || !isFinite(parsedPrice) || parsedPrice <= 0)) {
      return { valid: false, error: `${priceLabel} must be greater than 0.` };
    }
    if (amountTrimmed !== '' && (isNaN(parsedAmount) || !isFinite(parsedAmount) || parsedAmount <= 0)) {
      return { valid: false, error: 'Amount must be greater than 0.' };
    }
    if (parsedPrice <= 0 && parsedAmount <= 0) {
      return {
        valid: false,
        error: 'Enter either Price per Gram or Amount greater than 0.',
      };
    }
  } else {
    if (priceTrimmed === '' || isNaN(parsedPrice) || !isFinite(parsedPrice) || parsedPrice <= 0) {
      return { valid: false, error: `${priceLabel} must be greater than 0.` };
    }
    if (amountTrimmed !== '' && (isNaN(parsedAmount) || !isFinite(parsedAmount) || parsedAmount <= 0)) {
      return { valid: false, error: 'Amount must be greater than 0.' };
    }
  }

  const effectiveAmount =
    !isNaN(parsedAmount) && parsedAmount > 0
      ? roundTo(parsedAmount, 2)
      : parsedPrice > 0
        ? roundTo(parsedQty * parsedPrice, 2)
        : 0;

  if (effectiveAmount <= 0) {
    return { valid: false, error: 'Transaction amount must be greater than 0.' };
  }

  const effectivePrice =
    parsedPrice > 0
      ? roundTo(parsedPrice, 4)
      : parsedQty > 0
        ? roundTo(effectiveAmount / parsedQty, 4)
        : 0;

  const isEditing = !!transactionToEdit;
  const candidateTx: Transaction = isEditing
    ? {
        ...transactionToEdit,
        type: values.mode,
        quantity: parsedQty,
        price: effectivePrice,
        amount: effectiveAmount,
        charges: roundTo(parsedCharges, 2),
        date: normalizedDate,
        reference: values.reference.trim() || undefined,
        provider: transactionToEdit.provider || holding.broker,
        notes: values.notes.trim() || (values.mode === 'BUY' ? 'Buy purchase' : 'Sell redemption'),
      }
    : {
        id: 'tx_' + Math.random().toString(36).substring(2, 11),
        investmentId: holding.primaryInvestment.id,
        type: values.mode,
        quantity: parsedQty,
        price: effectivePrice,
        amount: effectiveAmount,
        charges: roundTo(parsedCharges, 2),
        date: normalizedDate,
        reference: values.reference.trim() || undefined,
        provider: holding.broker,
        notes: values.notes.trim() || (values.mode === 'BUY' ? 'Buy purchase' : 'Sell redemption'),
        isDemo: !!holding.isDemo,
        createdAt: new Date().toISOString(),
      };

  const ledgerError = validateChronologicalLedger(holding, candidateTx, isEditing);
  if (ledgerError) {
    return { valid: false, error: ledgerError };
  }

  return { valid: true, transaction: candidateTx };
}

function recalculateParentInvestment(
  inv: Investment,
  nextTransactions: Transaction[],
  marketPrices: Record<string, MarketPriceData>
): Investment {
  const category = inv.category || inv.assetType || 'Stocks';
  const isCommodity = isDigitalGoldOrSilverType(category);
  const isMF = isMutualFundCategory(category);
  const parentTxs = nextTransactions.filter((t) => t.investmentId === inv.id);

  if (parentTxs.length === 0) {
    return {
      ...inv,
      quantity: 0,
      buyPrice: 0,
      investedAmount: 0,
      ...(isMF
        ? {
            units: 0,
          }
        : {}),
      ...(isCommodity
        ? {
            weightGrams: 0,
            weightStorageUnit: 'g' as const,
            buyPricePerGram: undefined,
          }
        : {}),
      updatedAt: new Date().toISOString(),
    };
  }

  // Ensure single-transaction commodity edits recompute instead of reading stale stored inv.investedAmount
  let calcInputInv = inv;
  if (isCommodity && parentTxs.length === 1 && parentTxs[0].type === 'BUY') {
    const onlyTx = parentTxs[0];
    const txGross = onlyTx.amount > 0 ? onlyTx.amount : (onlyTx.quantity || 0) * (onlyTx.price || 0);
    const txTotalCost = txGross + (onlyTx.charges ?? 0);
    calcInputInv = {
      ...inv,
      quantity: onlyTx.quantity,
      weightGrams: onlyTx.quantity,
      weightStorageUnit: 'g',
      buyPrice: onlyTx.price,
      buyPricePerGram: onlyTx.price > 0 ? onlyTx.price : undefined,
      investedAmount: roundTo(txTotalCost, 2),
    };
  }

  const metrics = calculateHoldingMetrics(calcInputInv, parentTxs, marketPrices);

  return {
    ...inv,
    quantity: metrics.quantity,
    buyPrice: metrics.buyPrice,
    investedAmount: metrics.investedAmount,
    ...(isMF
      ? {
          units: metrics.quantity,
          nav: metrics.buyPrice > 0 ? metrics.buyPrice : inv.nav,
        }
      : {}),
    ...(isCommodity
      ? {
          weightGrams: metrics.quantity,
          weightStorageUnit: 'g' as const,
          buyPricePerGram: metrics.buyPrice > 0 ? metrics.buyPrice : undefined,
        }
      : {}),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Updates or materializes an edited transaction in place (preventing duplicates)
 * and recalculates dependent investment holding fields (units/quantity, avg buy price,
 * invested amount, and commodity/MF mirrors).
 */
export function applyTransactionUpdate(params: {
  investments: Investment[];
  transactions: Transaction[];
  updated: Transaction;
  generateId: () => string;
  marketPrices?: Record<string, MarketPriceData>;
}): { nextInvestments: Investment[]; nextTransactions: Transaction[] } {
  const { investments, transactions, updated, generateId, marketPrices = {} } = params;

  const existsInStore = transactions.some((t) => t.id === updated.id);
  const isFallback = updated.id.startsWith('fallback-tx-');

  let nextTransactions: Transaction[];
  if (existsInStore) {
    nextTransactions = transactions.map((t) => (t.id === updated.id ? updated : t));
  } else {
    const materialized: Transaction = {
      ...updated,
      id: isFallback ? generateId() : updated.id,
    };
    nextTransactions = [...transactions, materialized];
  }

  const nextInvestments = investments.map((inv) =>
    inv.id === updated.investmentId
      ? recalculateParentInvestment(inv, nextTransactions, marketPrices)
      : inv
  );

  return {
    nextInvestments,
    nextTransactions,
  };
}

/**
 * Deletes a transaction and recalculates dependent investment holding fields.
 */
export function applyTransactionDeletion(params: {
  investments: Investment[];
  transactions: Transaction[];
  transactionId: string;
  marketPrices?: Record<string, MarketPriceData>;
}): { nextInvestments: Investment[]; nextTransactions: Transaction[] } {
  const { investments, transactions, transactionId, marketPrices = {} } = params;
  const txToDelete = transactions.find((t) => t.id === transactionId);
  const nextTransactions = transactions.filter((t) => t.id !== transactionId);

  const nextInvestments = txToDelete
    ? investments.map((inv) =>
        inv.id === txToDelete.investmentId
          ? recalculateParentInvestment(inv, nextTransactions, marketPrices)
          : inv
      )
    : [...investments];

  return {
    nextInvestments,
    nextTransactions,
  };
}

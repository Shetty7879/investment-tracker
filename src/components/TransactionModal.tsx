import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../contexts/AppContext';
import type { ConsolidatedHolding } from '../utils/consolidation';
import { X, Plus, Minus, AlertCircle, Pencil } from 'lucide-react';
import type { Transaction } from '../types';
import { DatePickerField } from './calendar-9';
import { AssetLogo } from './AssetLogo';
import {
  convertGramsToUnit,
  convertWeightToGrams,
  formatCommodityWeight,
  type CommodityWeightUnit,
} from '../utils/commodityForm';
import {
  computeNetTransactionTotal,
  getAvailableSellQuantityForModal,
  getTransactionFormInitialState,
  recalculateAmountFromQtyAndPrice,
  recalculatePriceFromAmountAndQty,
  validateAndBuildTransaction,
} from '../services/transactionEditService';

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  holding: ConsolidatedHolding | null;
  initialMode?: 'BUY' | 'SELL';
  transactionToEdit?: Transaction | null;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  isOpen,
  onClose,
  holding,
  initialMode = 'BUY',
  transactionToEdit = null,
}) => {
  const { addTransaction, updateTransaction, showToast, formatCurrency } = useApp();

  const [mode, setMode] = useState<'BUY' | 'SELL'>(initialMode);
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [quantity, setQuantity] = useState<string>('1');
  const [weightUnit, setWeightUnit] = useState<CommodityWeightUnit>('g');
  const [price, setPrice] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [charges, setCharges] = useState<string>('0');
  const [reference, setReference] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [validationError, setValidationError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const isEditing = !!transactionToEdit;
  const category = holding?.category || '';
  const isCommodity =
    category === 'Digital Gold' ||
    category === 'Digital Silver' ||
    category === 'Digital Platinum' ||
    category === 'Gold' ||
    category === 'Silver' ||
    category === 'Platinum';

  useEffect(() => {
    if (isOpen && holding) {
      const init = getTransactionFormInitialState(holding, initialMode, transactionToEdit);
      setMode(init.mode);
      setDate(init.date);
      setQuantity(init.quantity);
      setWeightUnit(init.weightUnit);
      setPrice(init.price);
      setAmount(init.amount);
      setCharges(init.charges);
      setReference(init.reference);
      setNotes(init.notes);
      setValidationError('');
      setIsSubmitting(false);
    }
  }, [isOpen, holding, initialMode, transactionToEdit]);

  useEffect(() => {
    if (!isOpen || !holding) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, holding, isSubmitting, onClose]);

  const netTotalImpact = useMemo(
    () => computeNetTransactionTotal(mode, amount, charges),
    [mode, amount, charges]
  );

  if (!isOpen || !holding) return null;

  const isMutualFund = category === 'Mutual Funds';
  const quantityLabel = isMutualFund
    ? 'Units'
    : isCommodity
    ? `Weight (${weightUnit})`
    : 'Quantity / Shares';
  const priceLabel = isMutualFund
    ? 'NAV (₹)'
    : isCommodity
    ? 'Price per Gram (₹)'
    : 'Price per Share / Unit (₹)';

  const availableQty = getAvailableSellQuantityForModal(holding, transactionToEdit);

  const handleQuantityChange = (val: string) => {
    setQuantity(val);
    setValidationError('');
    const nextAmount = recalculateAmountFromQtyAndPrice(val, price, weightUnit, isCommodity);
    if (nextAmount !== null) {
      setAmount(nextAmount);
    }
  };

  const handlePriceChange = (val: string) => {
    setPrice(val);
    setValidationError('');
    const nextAmount = recalculateAmountFromQtyAndPrice(quantity, val, weightUnit, isCommodity);
    if (nextAmount !== null) {
      setAmount(nextAmount);
    }
  };

  const handleAmountChange = (val: string) => {
    setAmount(val);
    setValidationError('');
    const nextPrice = recalculatePriceFromAmountAndQty(val, quantity, weightUnit, isCommodity);
    if (nextPrice !== null) {
      setPrice(nextPrice);
    }
  };

  const handleChargesChange = (val: string) => {
    setCharges(val);
    setValidationError('');
  };

  const handleWeightUnitChange = (nextUnit: CommodityWeightUnit) => {
    setWeightUnit(nextUnit);
    setValidationError('');
    const nextAmount = recalculateAmountFromQtyAndPrice(quantity, price, nextUnit, isCommodity);
    if (nextAmount !== null) {
      setAmount(nextAmount);
    }
  };

  const handleModeToggle = (newMode: 'BUY' | 'SELL') => {
    setMode(newMode);
    setValidationError('');
    if (newMode === 'SELL') {
      const currentQ = parseFloat(quantity);
      const currentGrams = isCommodity ? convertWeightToGrams(currentQ, weightUnit) : currentQ;
      if (!isNaN(currentGrams) && currentGrams > availableQty && availableQty > 0) {
        const resetQty = String(
          isCommodity ? convertGramsToUnit(availableQty, weightUnit) : availableQty
        );
        setQuantity(resetQty);
        const nextAmount = recalculateAmountFromQtyAndPrice(resetQty, price, weightUnit, isCommodity);
        if (nextAmount !== null) {
          setAmount(nextAmount);
        }
        return;
      }
    }
    const nextAmount = recalculateAmountFromQtyAndPrice(quantity, price, weightUnit, isCommodity);
    if (nextAmount !== null) {
      setAmount(nextAmount);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setValidationError('');
    const validation = validateAndBuildTransaction({
      holding,
      transactionToEdit,
      values: {
        mode,
        date,
        quantity,
        weightUnit,
        price,
        amount,
        charges,
        reference,
        notes,
      },
    });

    if (!validation.valid || !validation.transaction) {
      const errMsg = validation.error || 'Please verify all transaction fields.';
      setValidationError(errMsg);
      showToast(errMsg, 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = isEditing
        ? await updateTransaction(validation.transaction)
        : await addTransaction(validation.transaction);
      if (ok) {
        onClose();
      } else {
        setValidationError('Could not save transaction changes to cloud. Please try again.');
      }
    } catch (err: any) {
      const msg = err?.message || 'Unexpected error saving transaction.';
      setValidationError(msg);
      showToast(msg, 'warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/75 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={`${isEditing ? 'Edit' : 'Record'} ${holding.assetName} transaction`}
    >
      <div className="bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-850 rounded-none sm:rounded-2xl w-full sm:max-w-lg h-[100dvh] sm:h-auto sm:max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl text-slate-900 dark:text-white font-semibold text-xs animate-scale-up relative z-[10000]">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-150 dark:border-slate-855 px-4 sm:px-6 py-4 shrink-0">
          <div className="min-w-0 pr-2">
            <div className="flex items-center gap-3 min-w-0">
              <AssetLogo
                name={holding.assetName}
                symbol={holding.symbol}
                isin={holding.isin}
                exchange={holding.exchange}
                assetType={holding.displayType}
                provider={holding.broker}
                broker={holding.primaryInvestment?.broker}
                customBroker={holding.primaryInvestment?.customBroker}
                logoUrl={holding.logoUrl}
                size="md"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white m-0 truncate">
                    {holding.assetName}
                  </h3>
                  {isEditing && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/25 shrink-0">
                      <Pencil className="h-2.5 w-2.5" />
                      Edit Transaction
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 dark:text-slate-500 font-semibold m-0 mt-1 truncate">
                  {holding.displayType} · {holding.broker}
                </p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-white transition-all cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
          {/* BUY / SELL Mode Selector */}
          <div className="grid grid-cols-2 gap-2 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => handleModeToggle('BUY')}
              className={`py-2 min-h-[44px] sm:min-h-[38px] rounded-lg font-extrabold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                mode === 'BUY'
                  ? 'bg-emerald-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Plus className="h-3.5 w-3.5" /> BUY
            </button>

            <button
              type="button"
              onClick={() => handleModeToggle('SELL')}
              className={`py-2 min-h-[44px] sm:min-h-[38px] rounded-lg font-extrabold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                mode === 'SELL'
                  ? 'bg-rose-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              SELL
            </button>
          </div>

          {/* Current Available Info for SELL */}
          {mode === 'SELL' && (
            <div className="bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 p-3 rounded-xl flex items-center justify-between text-[11px]">
              <span>Available to Sell{isEditing ? ' (excl. this entry)' : ''}:</span>
              <span className="font-extrabold text-xs tabular-nums">
                {isCommodity
                  ? formatCommodityWeight(availableQty, 'auto')
                  : `${availableQty.toLocaleString(undefined, { maximumFractionDigits: 4 })} ${quantityLabel}`}
              </span>
            </div>
          )}

          {/* Error Banner */}
          {validationError && (
            <div className="bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 p-3 rounded-xl flex items-center gap-2 text-[11px] font-bold">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            {/* Date */}
            <div>
              <DatePickerField
                label={mode === 'SELL' ? 'Sell Date' : 'Buy Date'}
                required
                value={date}
                onChange={(nextDate) => {
                  setDate(nextDate);
                  setValidationError('');
                }}
              />
            </div>

            {/* Quantity / Units Stepper Control (with g / mg unit selector for commodities) */}
            <div>
              <label className="block text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 mb-1">
                {quantityLabel} <span className="text-rose-500">*</span>
              </label>
              <div className="flex items-center gap-2 w-full">
                {!isCommodity && (
                  <button
                    type="button"
                    onClick={() => {
                      const current = parseFloat(quantity) || 1;
                      const next = Math.max(0.0001, Math.round((current - 1) * 10000) / 10000);
                      if (current > 1 && next < current) {
                        handleQuantityChange(String(next));
                      }
                    }}
                    disabled={(parseFloat(quantity) || 0) <= 1}
                    aria-label={`Decrease ${quantityLabel.toLowerCase()}`}
                    className="h-11 w-11 shrink-0 flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-95 cursor-pointer shadow-xs"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                )}

                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0.0001"
                  max={
                    mode === 'SELL' && availableQty > 0
                      ? isCommodity
                        ? convertGramsToUnit(availableQty, weightUnit)
                        : availableQty
                      : undefined
                  }
                  required
                  placeholder={isCommodity ? (weightUnit === 'mg' ? '500' : '0.5') : '1'}
                  value={quantity}
                  onChange={(e) => handleQuantityChange(e.target.value)}
                  className={`w-full min-h-[44px] min-w-[75px] ${isCommodity ? 'text-left' : 'text-center'} px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60 text-sm font-extrabold outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 text-slate-900 dark:text-white [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none transition-all tabular-nums`}
                />

                {isCommodity ? (
                  <select
                    aria-label="Transaction weight unit"
                    value={weightUnit}
                    onChange={(e) => handleWeightUnitChange(e.target.value as CommodityWeightUnit)}
                    className="h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d0f17] text-xs font-extrabold text-slate-900 dark:text-white outline-none focus:border-indigo-500 cursor-pointer shrink-0"
                  >
                    <option value="g">g</option>
                    <option value="mg">mg</option>
                  </select>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const current = parseFloat(quantity) || 0;
                      const max = mode === 'SELL' ? availableQty : 9999999;
                      if (current < max) {
                        const next = Math.round((current + 1) * 10000) / 10000;
                        handleQuantityChange(String(mode === 'SELL' ? Math.min(next, availableQty) : next));
                      }
                    }}
                    disabled={
                      mode === 'SELL' &&
                      (parseFloat(quantity) || 0) >= availableQty
                    }
                    aria-label={`Increase ${quantityLabel.toLowerCase()}`}
                    className="h-11 w-11 shrink-0 flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-95 cursor-pointer shadow-xs"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            {/* Price / NAV */}
            <div>
              <label className="block text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 mb-1">
                {priceLabel} {isCommodity ? '(Optional)' : <span className="text-rose-500">*</span>}
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                required={!isCommodity}
                placeholder="0.00"
                value={price}
                onChange={(e) => handlePriceChange(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent text-xs font-bold outline-none focus:border-indigo-500 text-slate-900 dark:text-white dark:bg-[#0d0f17] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none tabular-nums"
              />
            </div>

            {/* Amount Paid / Calculated Amount */}
            <div>
              <label className="block text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 mb-1">
                {isCommodity ? 'Amount Paid (₹)' : 'Amount (₹)'}
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                placeholder="0.00"
                value={amount}
                onChange={(e) => handleAmountChange(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent text-xs font-extrabold outline-none focus:border-indigo-500 text-indigo-650 dark:text-indigo-400 dark:bg-[#0d0f17] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            {/* Charges */}
            <div>
              <label className="block text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 mb-1">
                Charges / GST (₹)
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={charges}
                onChange={(e) => handleChargesChange(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent text-xs font-bold outline-none focus:border-indigo-500 text-slate-900 dark:text-white dark:bg-[#0d0f17] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none tabular-nums"
              />
            </div>

            {/* Transaction Reference */}
            <div>
              <label className="block text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 mb-1">
                Reference (Optional)
              </label>
              <input
                type="text"
                placeholder="UTR / Order ID"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent text-xs font-semibold outline-none focus:border-indigo-500 text-slate-900 dark:text-white dark:bg-[#0d0f17]"
              />
            </div>

            {/* Notes */}
            <div>
              <label className="block text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 mb-1">
                Notes (Optional)
              </label>
              <input
                type="text"
                placeholder="Purchase or sale note"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent text-xs font-semibold outline-none focus:border-indigo-500 text-slate-900 dark:text-white dark:bg-[#0d0f17]"
              />
            </div>
          </div>

          {/* Live Net Impact Preview */}
          {netTotalImpact > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-500 dark:text-slate-400 font-semibold">
                {mode === 'BUY' ? 'Total Cost (Amount + Charges)' : 'Net Proceeds (Amount − Charges)'}
              </span>
              <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                {formatCurrency(netTotalImpact)}
              </span>
            </div>
          )}

          {/* Form Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-150 dark:border-slate-855 pb-[env(safe-area-inset-bottom)]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 font-bold transition-all cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className={`min-h-[44px] px-5 py-2 rounded-xl text-white font-extrabold shadow-md transition-all cursor-pointer active:scale-95 disabled:opacity-60 ${
                mode === 'BUY'
                  ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                  : 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/20'
              }`}
            >
              {isSubmitting
                ? 'Saving...'
                : isEditing
                  ? 'Save Changes'
                  : `Confirm ${mode}`}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

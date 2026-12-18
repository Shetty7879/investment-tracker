import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../contexts/AppContext';
import type { ConsolidatedHolding } from '../utils/consolidation';
import { X, Plus, Minus, AlertCircle } from 'lucide-react';
import type { Transaction } from '../types';
import { DatePickerField } from './calendar-9';
import { AssetLogo } from './AssetLogo';
import {
  convertGramsToUnit,
  convertWeightToGrams,
  formatCommodityWeight,
  type CommodityWeightUnit,
} from '../utils/commodityForm';

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  holding: ConsolidatedHolding | null;
  initialMode?: 'BUY' | 'SELL';
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  isOpen,
  onClose,
  holding,
  initialMode = 'BUY'
}) => {
  const { addTransaction, showToast } = useApp();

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

  const category = holding?.category || '';
  const isCommodity =
    category === 'Digital Gold' ||
    category === 'Digital Silver' ||
    category === 'Digital Platinum' ||
    category === 'Gold' ||
    category === 'Silver' ||
    category === 'Platinum';

  const recalculateAmount = (
    qtyVal: string,
    priceVal: string,
    unitVal: CommodityWeightUnit = weightUnit,
    commodityFlag: boolean = isCommodity
  ) => {
    const q = parseFloat(qtyVal);
    const p = parseFloat(priceVal);
    const effectiveQty = commodityFlag ? convertWeightToGrams(q, unitVal) : q;
    if (!isNaN(effectiveQty) && !isNaN(p) && effectiveQty > 0 && p > 0) {
      setAmount((effectiveQty * p).toFixed(2));
    } else if (priceVal.trim() !== '') {
      setAmount('');
    }
  };

  useEffect(() => {
    if (isOpen && holding) {
      const activeMode = initialMode;
      setMode(activeMode);
      setDate(new Date().toISOString().split('T')[0]);

      const cat = holding.category;
      const holdingIsCommodity =
        cat === 'Digital Gold' ||
        cat === 'Digital Silver' ||
        cat === 'Digital Platinum' ||
        cat === 'Gold' ||
        cat === 'Silver' ||
        cat === 'Platinum';
      const preferredUnit: CommodityWeightUnit =
        holdingIsCommodity && holding.primaryInvestment?.weightUnit === 'mg'
          ? 'mg'
          : 'g';
      setWeightUnit(preferredUnit);

      const initialQty = holdingIsCommodity && preferredUnit === 'mg' ? '500' : '1';
      setQuantity(initialQty);

      const targetPrice = holding.metrics.currentPrice
        ? String(holding.metrics.currentPrice)
        : holding.averageBuyPrice
        ? String(holding.averageBuyPrice)
        : holding.primaryInvestment.buyPrice
        ? String(holding.primaryInvestment.buyPrice)
        : '';

      setPrice(targetPrice);
      const q = parseFloat(initialQty);
      const p = parseFloat(targetPrice);
      const effectiveQty = holdingIsCommodity ? convertWeightToGrams(q, preferredUnit) : q;
      if (!isNaN(effectiveQty) && !isNaN(p) && effectiveQty > 0 && p > 0) {
        setAmount((effectiveQty * p).toFixed(2));
      } else {
        setAmount('');
      }

      setCharges('0');
      setReference('');
      setNotes('');
      setValidationError('');
    }
  }, [isOpen, holding, initialMode]);

  const handleQuantityChange = (val: string) => {
    setQuantity(val);
    setValidationError('');
    recalculateAmount(val, price, weightUnit, isCommodity);
  };

  const handlePriceChange = (val: string) => {
    setPrice(val);
    setValidationError('');
    if (val.trim() === '') {
      return;
    }
    recalculateAmount(quantity, val, weightUnit, isCommodity);
  };

  const handleWeightUnitChange = (nextUnit: CommodityWeightUnit) => {
    setWeightUnit(nextUnit);
    setValidationError('');
    recalculateAmount(quantity, price, nextUnit, isCommodity);
  };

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

  const availableQty = holding.currentQuantity;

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
        recalculateAmount(resetQty, price, weightUnit, isCommodity);
        return;
      }
    }
    recalculateAmount(quantity, price, weightUnit, isCommodity);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');

    const parsedRawQty = parseFloat(quantity);
    const parsedQty = isCommodity
      ? convertWeightToGrams(parsedRawQty, weightUnit)
      : parsedRawQty;
    const priceTrimmed = price.trim();
    const parsedPrice = priceTrimmed === '' ? 0 : parseFloat(priceTrimmed);
    const parsedCharges = parseFloat(charges) || 0;
    const amountTrimmed = amount.trim();
    const parsedAmount = amountTrimmed === '' ? 0 : parseFloat(amountTrimmed);

    if (isNaN(parsedRawQty) || !isFinite(parsedRawQty) || parsedQty <= 0) {
      setValidationError(`${quantityLabel} must be greater than 0.`);
      return;
    }

    if (isCommodity) {
      if (priceTrimmed !== '' && (isNaN(parsedPrice) || !isFinite(parsedPrice) || parsedPrice <= 0)) {
        setValidationError(`${priceLabel} must be greater than 0.`);
        return;
      }
      if (amountTrimmed !== '' && (isNaN(parsedAmount) || !isFinite(parsedAmount) || parsedAmount < 0)) {
        setValidationError('Amount cannot be negative or invalid.');
        return;
      }
    } else if (isNaN(parsedPrice) || !isFinite(parsedPrice) || parsedPrice <= 0) {
      setValidationError(`${priceLabel} must be greater than 0.`);
      return;
    }

    if (isNaN(parsedCharges) || parsedCharges < 0) {
      setValidationError('Charges cannot be negative.');
      return;
    }

    if (!date) {
      setValidationError('Transaction date is required.');
      return;
    }

    // SELL validation
    if (mode === 'SELL') {
      if (availableQty <= 0) {
        const msg = `You have 0 ${isCommodity ? 'weight' : quantityLabel.toLowerCase()} available to sell.`;
        setValidationError(msg);
        showToast(msg, 'warning');
        return;
      }

      if (parsedQty > availableQty + 0.00001) {
        const availText = isCommodity
          ? formatCommodityWeight(availableQty, 'auto')
          : `${availableQty.toLocaleString(undefined, { maximumFractionDigits: 4 })} ${quantityLabel.toLowerCase()}`;
        const msg = `You only have ${availText} available to sell.`;
        setValidationError(msg);
        showToast(msg, 'warning');
        return;
      }
    }

    const effectivePrice =
      isCommodity && priceTrimmed === ''
        ? parsedAmount > 0 && parsedQty > 0
          ? Math.round((parsedAmount / parsedQty) * 100) / 100
          : 0
        : parsedPrice;

    const effectiveAmount =
      !isNaN(parsedAmount) && parsedAmount > 0
        ? Math.round(parsedAmount * 100) / 100
        : effectivePrice > 0
          ? Math.round(parsedQty * effectivePrice * 100) / 100
          : 0;

    const newTx: Transaction = {
      id: 'tx_' + Math.random().toString(36).substring(2, 11),
      investmentId: holding.primaryInvestment.id,
      type: mode,
      quantity: parsedQty,
      price: effectivePrice,
      amount: effectiveAmount,
      charges: Math.max(0, parsedCharges),
      date,
      reference: reference.trim() || undefined,
      provider: holding.broker,
      notes: notes || (mode === 'BUY' ? 'Buy purchase' : 'Sell redemption'),
      isDemo: !!holding.isDemo,
      createdAt: new Date().toISOString(),
    };

    await addTransaction(newTx);
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/75 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-850 rounded-2xl max-w-lg max-w-[calc(100vw-24px)] max-h-[calc(100vh-24px)] w-full p-5 sm:p-6 shadow-2xl space-y-4 text-slate-900 dark:text-white font-semibold text-xs animate-scale-up relative z-[10000] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-150 dark:border-slate-855 pb-3.5">
          <div>
            <div className="flex items-center gap-3">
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
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white m-0">
                {holding.assetName}
              </h3>
            </div>
            <p className="text-xs text-slate-400 dark:text-slate-500 font-semibold m-0 mt-1">
              {holding.displayType} · {holding.broker}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-white transition-all cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* BUY / SELL Mode Selector */}
        <div className="grid grid-cols-2 gap-2 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => handleModeToggle('BUY')}
            className={`py-2 rounded-lg font-extrabold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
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
            className={`py-2 rounded-lg font-extrabold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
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
            <span>Available to Sell:</span>
            <span className="font-extrabold text-xs">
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

        {/* Transaction Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            {/* Date */}
            <div>
              <DatePickerField
                label={mode === 'SELL' ? 'Sell Date' : 'Buy Date'}
                required
                value={date}
                onChange={setDate}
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
                      const next = Math.max(1, Math.round((current - 1) * 10000) / 10000);
                      if (next < current) {
                        handleQuantityChange(String(next));
                      }
                    }}
                    disabled={(parseFloat(quantity) || 0) <= 1}
                    aria-label={`Decrease ${quantityLabel.toLowerCase()}`}
                    className="h-10 w-10 shrink-0 flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-95 cursor-pointer shadow-xs"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                )}

                <input
                  type="number"
                  step="any"
                  min={isCommodity ? '0.0001' : '1'}
                  max={
                    mode === 'SELL'
                      ? isCommodity
                        ? convertGramsToUnit(availableQty, weightUnit)
                        : availableQty
                      : undefined
                  }
                  required
                  placeholder={isCommodity ? (weightUnit === 'mg' ? '500' : '0.5') : '1'}
                  value={quantity}
                  onChange={(e) => handleQuantityChange(e.target.value)}
                  className={`w-full min-w-[75px] ${isCommodity ? 'text-left' : 'text-center'} px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60 text-sm font-extrabold outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 text-slate-900 dark:text-white [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none transition-all`}
                />

                {isCommodity ? (
                  <select
                    aria-label="Transaction weight unit"
                    value={weightUnit}
                    onChange={(e) => handleWeightUnitChange(e.target.value as CommodityWeightUnit)}
                    className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d0f17] text-xs font-extrabold text-slate-900 dark:text-white outline-none focus:border-indigo-500 cursor-pointer shrink-0"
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
                    className="h-10 w-10 shrink-0 flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-95 cursor-pointer shadow-xs"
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
                step="any"
                min="0"
                required={!isCommodity}
                placeholder="0.00"
                value={price}
                onChange={(e) => handlePriceChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent text-xs font-bold outline-none focus:border-indigo-500 text-slate-900 dark:text-white dark:bg-[#0d0f17] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
            </div>

            {/* Amount Paid / Calculated Amount */}
            <div>
              <label className="block text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 mb-1">
                {isCommodity ? 'Amount Paid (₹) (Optional)' : 'Calculated Amount (₹)'}
              </label>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent text-xs font-extrabold outline-none focus:border-indigo-500 text-indigo-650 dark:text-indigo-400 dark:bg-[#0d0f17] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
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
                step="any"
                min="0"
                value={charges}
                onChange={(e) => setCharges(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent text-xs font-bold outline-none focus:border-indigo-500 text-slate-900 dark:text-white dark:bg-[#0d0f17] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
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
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent text-xs font-semibold outline-none focus:border-indigo-500 text-slate-900 dark:text-white dark:bg-[#0d0f17]"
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
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent text-xs font-semibold outline-none focus:border-indigo-500 text-slate-900 dark:text-white dark:bg-[#0d0f17]"
              />
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-150 dark:border-slate-855">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 font-bold transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className={`px-5 py-2 rounded-xl text-white font-extrabold shadow-md transition-all cursor-pointer active:scale-95 ${
                mode === 'BUY'
                  ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                  : 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/20'
              }`}
            >
              Confirm {mode}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

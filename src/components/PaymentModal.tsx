import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../contexts/AppContext';
import type { MoneyRecord } from '../types';
import { X } from 'lucide-react';
import { DatePickerField, formatYMDDate, normalizeYMDString } from './calendar-9';
import {
  applyRepaymentToPersonRecords,
  mutateRepaymentOnRecord,
  type PersonMoneyGroup,
} from '../services/moneyTrackerService';

export interface RepaymentEditTarget {
  record: MoneyRecord;
  repaymentId?: string;
  isLegacySettlement?: boolean;
  amount: number;
  date: string;
  note?: string;
}

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  recordToEdit?: MoneyRecord | null;
  personGroup?: PersonMoneyGroup | null;
  repaymentToEdit?: RepaymentEditTarget | null;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  onClose,
  recordToEdit,
  personGroup,
  repaymentToEdit,
}) => {
  const { moneyRecords, updateMoneyRecord, replaceMoneyRecords, formatCurrency } = useApp();
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => formatYMDDate(new Date()));
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setErrors({});
      setIsSubmitting(false);
      if (repaymentToEdit) {
        setPaymentAmount(repaymentToEdit.amount.toString());
        setPaymentDate(normalizeYMDString(repaymentToEdit.date) || formatYMDDate(new Date()));
        setNote(repaymentToEdit.note || '');
      } else {
        setPaymentAmount('');
        setPaymentDate(formatYMDDate(new Date()));
        setNote('');
      }
    }
  }, [isOpen, repaymentToEdit]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || (!recordToEdit && !personGroup && !repaymentToEdit)) return null;

  const isEditingRepayment = Boolean(repaymentToEdit);
  const displayName = repaymentToEdit
    ? repaymentToEdit.record.personName
    : personGroup
      ? personGroup.personName
      : recordToEdit!.personName;

  const totalPrincipal = repaymentToEdit
    ? repaymentToEdit.record.amount
    : personGroup
      ? personGroup.totalAmount
      : recordToEdit!.amount;

  const paidSoFar = repaymentToEdit
    ? repaymentToEdit.record.amountPaid
    : personGroup
      ? personGroup.totalPaid
      : recordToEdit!.amountPaid;

  const maxAllowedAmount = repaymentToEdit
    ? Math.max(0, Math.round((repaymentToEdit.record.amount - (repaymentToEdit.record.amountPaid - repaymentToEdit.amount)) * 100) / 100)
    : Math.max(0, Math.round((totalPrincipal - paidSoFar) * 100) / 100);

  const validate = () => {
    const tempErrors: Record<string, string> = {};
    const val = parseFloat(paymentAmount);

    if (!paymentAmount || isNaN(val) || val <= 0) {
      tempErrors.paymentAmount = 'Please enter a valid amount greater than 0.';
    } else if (val > maxAllowedAmount + 0.001) {
      tempErrors.paymentAmount = `Amount cannot exceed ${isEditingRepayment ? 'record cap' : 'remaining balance'} of ${formatCurrency(maxAllowedAmount)}.`;
    }

    if (!paymentDate) {
      tempErrors.paymentDate = 'Payment date is required.';
    }

    setErrors(tempErrors);
    return Object.keys(tempErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    const val = parseFloat(paymentAmount);

    try {
      if (repaymentToEdit) {
        const updatedRecord = mutateRepaymentOnRecord({
          record: repaymentToEdit.record,
          repaymentId: repaymentToEdit.repaymentId,
          isLegacySettlement: repaymentToEdit.isLegacySettlement,
          action: 'edit',
          updatedAmount: val,
          updatedDate: paymentDate,
          updatedNote: note,
        });
        updateMoneyRecord(updatedRecord);
      } else {
        const targetPerson = personGroup ? personGroup.personName : recordToEdit!.personName;
        const targetType = personGroup ? personGroup.type : recordToEdit!.type;
        const nextRecords = applyRepaymentToPersonRecords({
          records: moneyRecords,
          personName: targetPerson,
          type: targetType,
          paymentAmount: val,
          date: paymentDate,
          note,
        });
        replaceMoneyRecords(nextRecords, 'Payment recorded successfully!');
      }
      onClose();
    } catch (err) {
      console.error(err);
      setErrors({ submit: 'Failed to record payment.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm overflow-y-auto font-semibold animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={isEditingRepayment ? `Edit Repayment (${displayName})` : `Record Repayment (${displayName})`}
    >
      <div className="relative w-full sm:max-w-md h-[100dvh] sm:h-auto sm:max-h-[90dvh] bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-855 rounded-none sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-modal-enter">
        
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-150 dark:border-slate-855 shrink-0">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5 min-w-0 pr-2 truncate">
            <span className="truncate">
              {isEditingRepayment ? `✏️ Edit Repayment (${displayName})` : `💰 Record Repayment (${displayName})`}
            </span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-xl text-slate-500 dark:text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4 text-xs">
          {errors.submit && (
            <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-500 text-[10px] font-semibold">
              {errors.submit}
            </div>
          )}

          {/* Details Overview */}
          <div className="bg-slate-50 dark:bg-slate-900/40 border border-slate-150 dark:border-slate-855 rounded-2xl p-4 space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-400 dark:text-slate-550">Combined Total:</span>
              <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">{formatCurrency(totalPrincipal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400 dark:text-slate-550">Settled So Far:</span>
              <span className="font-extrabold text-slate-700 dark:text-slate-350 tabular-nums">{formatCurrency(paidSoFar)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 dark:border-slate-800 pt-2 font-bold">
              <span className="text-slate-400 dark:text-slate-550">
                {isEditingRepayment ? 'Max Editable Amount:' : 'Remaining Balance:'}
              </span>
              <span className="font-extrabold text-indigo-650 dark:text-indigo-400 tabular-nums">{formatCurrency(maxAllowedAmount)}</span>
            </div>
          </div>

          {/* Input fields */}
          <div>
            <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-550 uppercase tracking-wider mb-2">
              Repayment Amount *
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              value={paymentAmount}
              onChange={(e) => setPaymentAmount(e.target.value)}
              placeholder="0.00"
              className={`w-full min-h-[44px] rounded-xl border ${
                errors.paymentAmount ? 'border-red-500 focus:ring-red-500/10' : 'border-slate-200 dark:border-slate-800 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10'
              } bg-transparent py-2.5 px-3.5 outline-none text-slate-950 dark:text-white transition-all`}
            />
            {errors.paymentAmount && <p className="text-red-500 text-[10px] mt-1 font-semibold">{errors.paymentAmount}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <DatePickerField
              label="📅 Repayment Date"
              required
              value={paymentDate}
              onChange={setPaymentDate}
              error={errors.paymentDate}
            />

            <div>
              <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-550 mb-1.5 uppercase tracking-wider">
                📝 Note (Optional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. UPI / Cash"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent py-2.5 px-3.5 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 text-slate-950 dark:text-white transition-all"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-150 dark:border-slate-855 pb-[env(safe-area-inset-bottom)]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d0f17] text-slate-700 dark:text-slate-350 font-bold text-xs hover:bg-indigo-50/40 hover:border-indigo-500/20 dark:hover:bg-slate-800 transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-650 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm hover:shadow active:scale-[0.98] transition-all cursor-pointer"
            >
              {isSubmitting ? 'Saving...' : isEditingRepayment ? 'Save Repayment' : 'Record Repayment'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../contexts/AppContext';
import type { MoneyRecord, MoneyRecordType } from '../types';
import { X, Search, UserCheck, UserPlus } from 'lucide-react';
import { DatePickerField, formatYMDDate, normalizeYMDString, parseYMDDate } from './calendar-9';
import {
  normalizePersonKey,
  resolveCanonicalPersonName,
  roundRupees,
  searchPeopleSummaries,
} from '../services/moneyTrackerService';

interface MoneyModalProps {
  isOpen: boolean;
  onClose: () => void;
  recordToEdit?: MoneyRecord | null;
  initialType?: MoneyRecordType;
  initialPersonName?: string;
}

export const MoneyModal: React.FC<MoneyModalProps> = ({
  isOpen,
  onClose,
  recordToEdit,
  initialType = 'receive',
  initialPersonName = '',
}) => {
  const { addMoneyRecord, updateMoneyRecord, moneyRecords, dataTypeFilter, formatCurrency } = useApp();

  const [type, setType] = useState<MoneyRecordType>(initialType);
  const [personName, setPersonName] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => formatYMDDate(new Date()));
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  const visibleRecords = useMemo(() => {
    return moneyRecords.filter((r) => {
      if (dataTypeFilter === 'Real') return !r.isDemo;
      if (dataTypeFilter === 'Demo') return !!r.isDemo;
      return true;
    });
  }, [moneyRecords, dataTypeFilter]);

  const matchingPeople = useMemo(() => {
    return searchPeopleSummaries(visibleRecords, personName, type);
  }, [visibleRecords, personName, type]);

  const matchedExistingPerson = useMemo(() => {
    if (recordToEdit) return null;
    const key = normalizePersonKey(personName);
    if (!key) return null;
    return matchingPeople.find((p) => normalizePersonKey(p.personName) === key) || null;
  }, [recordToEdit, personName, matchingPeople]);

  const allPeopleInDirection = useMemo(
    () => searchPeopleSummaries(visibleRecords, '', type),
    [visibleRecords, type]
  );

  useEffect(() => {
    if (isOpen) {
      setErrors({});
      setIsSubmitting(false);
      setShowSuggestions(false);
      const today = formatYMDDate(new Date());
      if (recordToEdit) {
        setType(recordToEdit.type || 'receive');
        setPersonName(recordToEdit.personName || '');
        setAmount(recordToEdit.amount?.toString() || '');
        setDate(normalizeYMDString(recordToEdit.date) || today);
        setDueDate(normalizeYMDString(recordToEdit.dueDate));
        setNote(recordToEdit.note || '');
      } else {
        setType(initialType || 'receive');
        setPersonName(initialPersonName || '');
        setAmount('');
        setDate(today);
        setDueDate('');
        setNote('');
      }
    }
  }, [isOpen, recordToEdit, initialType, initialPersonName]);

  useEffect(() => {
    if (!showSuggestions) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [showSuggestions]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const amountNum = parseFloat(amount);

  const validate = () => {
    const tempErrors: Record<string, string> = {};

    if (!personName.trim()) {
      tempErrors.personName = 'Person name is required.';
    }

    if (!amount || isNaN(amountNum) || amountNum <= 0) {
      tempErrors.amount = 'Amount must be greater than 0.';
    } else if (recordToEdit && amountNum < (recordToEdit.amountPaid || 0)) {
      tempErrors.amount = `Amount cannot be less than already settled (${formatCurrency(recordToEdit.amountPaid || 0)}).`;
    }

    if (!date) {
      tempErrors.date = 'Date is required.';
    }

    if (dueDate && date) {
      const dueD = parseYMDDate(dueDate);
      const startD = parseYMDDate(date);
      if (dueD && startD && dueD < startD) {
        tempErrors.dueDate = 'Due date cannot be before the start date.';
      }
    }

    setErrors(tempErrors);
    return Object.keys(tempErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);

    const canonicalName = recordToEdit
      ? personName.trim()
      : resolveCanonicalPersonName(visibleRecords, personName, type);

    const payload = {
      type,
      personName: canonicalName,
      amount: roundRupees(amountNum),
      amountPaid: recordToEdit ? roundRupees(recordToEdit.amountPaid) : 0,
      date,
      dueDate: dueDate || undefined,
      note: note.trim() || undefined,
      isDemo: recordToEdit ? recordToEdit.isDemo : false
    };

    try {
      if (recordToEdit) {
        updateMoneyRecord({
          ...recordToEdit,
          ...payload
        });
      } else {
        addMoneyRecord(payload);
      }
      onClose();
    } catch (err) {
      console.error(err);
      setErrors({ submit: 'Failed to save record.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm overflow-y-auto font-semibold animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={recordToEdit ? 'Edit Money Transaction' : 'Record Money Transaction'}
    >
      <div className="relative w-full sm:max-w-lg h-[100dvh] sm:h-auto sm:max-h-[90dvh] bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-855 rounded-none sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-modal-enter">
        
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-150 dark:border-slate-855 shrink-0">
          <h3 className="text-base font-bold text-slate-900 dark:text-white truncate pr-2">
            {recordToEdit
              ? '✏️ Edit Transaction'
              : matchedExistingPerson
                ? `💸 Add Amount for ${matchedExistingPerson.personName}`
                : '💸 Record Money Transaction'}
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

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5 text-xs">
          {errors.submit && (
            <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-500 text-[11px] font-semibold">
              {errors.submit}
            </div>
          )}

          {/* Type Selector */}
          <div>
            <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-550 uppercase tracking-wider mb-2">
              Transaction Direction *
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => !recordToEdit && setType('receive')}
                className={`min-h-[44px] py-2.5 px-3 sm:px-4 rounded-xl border text-center font-bold transition-all flex items-center justify-center gap-1.5 ${
                  type === 'receive'
                    ? 'bg-indigo-50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-800/30 text-indigo-700 dark:text-indigo-400 shadow-sm'
                    : 'border-slate-200 dark:border-slate-800 bg-transparent text-slate-600 dark:text-slate-400 hover:bg-indigo-50/40 dark:hover:bg-slate-850 hover:text-indigo-650 dark:hover:text-indigo-400'
                } ${recordToEdit ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
              >
                <span>💰 Money to Receive</span>
              </button>
              <button
                type="button"
                onClick={() => !recordToEdit && setType('give')}
                className={`min-h-[44px] py-2.5 px-3 sm:px-4 rounded-xl border text-center font-bold transition-all flex items-center justify-center gap-1.5 ${
                  type === 'give'
                    ? 'bg-indigo-50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-800/30 text-indigo-700 dark:text-indigo-400 shadow-sm'
                    : 'border-slate-200 dark:border-slate-800 bg-transparent text-slate-600 dark:text-slate-400 hover:bg-indigo-50/40 dark:hover:bg-slate-850 hover:text-indigo-650 dark:hover:text-indigo-400'
                } ${recordToEdit ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
              >
                <span>💸 Money to Give</span>
              </button>
            </div>
          </div>

          {/* Searchable Person Selection / Entry */}
          <div ref={pickerRef} className="relative">
            <div className="flex items-center justify-between mb-2">
              <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-550 uppercase tracking-wider">
                👤 {recordToEdit ? 'Person Name *' : 'Search Existing or Enter New Person *'}
              </label>
              {!recordToEdit && allPeopleInDirection.length > 0 && personName && (
                <button
                  type="button"
                  onClick={() => {
                    setPersonName('');
                    setShowSuggestions(true);
                  }}
                  className="text-[10px] font-bold text-indigo-500 hover:underline cursor-pointer"
                >
                  Switch person
                </button>
              )}
            </div>

            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={personName}
                onFocus={() => !recordToEdit && setShowSuggestions(true)}
                onChange={(e) => {
                  setPersonName(e.target.value);
                  if (!recordToEdit) setShowSuggestions(true);
                }}
                placeholder={
                  allPeopleInDirection.length > 0
                    ? 'Search existing person or type a new name...'
                    : 'e.g. Rahul, Friend, John'
                }
                className={`w-full rounded-xl border ${
                  errors.personName
                    ? 'border-red-500 focus:ring-red-500/10'
                    : 'border-slate-200 dark:border-slate-800 focus:border-indigo-500 focus:ring-indigo-500/10'
                } bg-transparent py-2.5 pl-9 pr-3.5 outline-none focus:ring-4 text-slate-950 dark:text-white transition-all`}
              />
            </div>
            {errors.personName && <p className="text-red-500 text-[10px] mt-1 font-semibold">{errors.personName}</p>}

            {/* Existing People Search Dropdown */}
            {!recordToEdit && showSuggestions && (matchingPeople.length > 0 || personName.trim()) && (
              <div className="absolute z-40 mt-1.5 w-full max-h-52 overflow-y-auto rounded-xl bg-white dark:bg-[#111521] border border-slate-200 dark:border-slate-700/80 shadow-xl divide-y divide-slate-100 dark:divide-slate-800/70">
                {matchingPeople.map((person) => (
                  <button
                    key={person.personKey}
                    type="button"
                    onClick={() => {
                      setPersonName(person.personName);
                      setShowSuggestions(false);
                    }}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-indigo-50/70 dark:hover:bg-indigo-950/30 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <UserCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                      <div className="min-w-0">
                        <span className="block font-bold text-slate-900 dark:text-white truncate">
                          {person.personName}
                        </span>
                        <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                          {person.records.length} record{person.records.length !== 1 ? 's' : ''} · Total {formatCurrency(person.totalAmount)}
                        </span>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 tabular-nums shrink-0">
                      Due: {formatCurrency(person.remainingAmount)}
                    </span>
                  </button>
                ))}

                {personName.trim() && !matchedExistingPerson && (
                  <button
                    type="button"
                    onClick={() => setShowSuggestions(false)}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300"
                  >
                    <UserPlus className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                    <span>
                      Add new person: <strong>&ldquo;{personName.trim()}&rdquo;</strong>
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Existing Person Summary Banner */}
          {matchedExistingPerson && (
            <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-200/80 dark:border-indigo-800/40 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                  <UserCheck className="h-3.5 w-3.5" />
                  Existing Person Selected: {matchedExistingPerson.personName}
                </span>
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  No duplicate entry
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-indigo-200/50 dark:border-indigo-800/30 text-[10px]">
                <div>
                  <span className="block text-slate-500 dark:text-slate-400">Existing Total</span>
                  <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatCurrency(matchedExistingPerson.totalAmount)}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-500 dark:text-slate-400">
                    {type === 'receive' ? 'Received' : 'Paid'}
                  </span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {formatCurrency(matchedExistingPerson.totalPaid)}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-500 dark:text-slate-400">Outstanding</span>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                    {formatCurrency(matchedExistingPerson.remainingAmount)}
                  </span>
                </div>
              </div>
              {!isNaN(amountNum) && amountNum > 0 && (
                <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 pt-1">
                  Updated Total after this entry: {formatCurrency(matchedExistingPerson.totalAmount + amountNum)}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Amount / Additional Amount */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-555 mb-2 uppercase tracking-wider">
                💰 {matchedExistingPerson ? 'Additional Amount *' : 'Amount *'}
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className={`w-full min-h-[44px] rounded-xl border ${
                  errors.amount ? 'border-red-500 focus:ring-red-500/10' : 'border-slate-200 dark:border-slate-800 focus:border-indigo-500 focus:ring-indigo-500/10'
                } bg-transparent py-2.5 px-3.5 outline-none text-slate-955 dark:text-white transition-all`}
              />
              {errors.amount && <p className="text-red-500 text-[10px] mt-1 font-semibold">{errors.amount}</p>}
            </div>

            {/* Note / Reason */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-550 mb-2 uppercase tracking-wider">
                📝 Reason / Note (Optional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Emergency split"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent py-2.5 px-3.5 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 text-slate-955 dark:text-white transition-all"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Date */}
            <div>
              <DatePickerField
                label="📅 Date"
                required
                value={date}
                onChange={setDate}
                error={errors.date}
              />
            </div>

            {/* Expected Return / Due Date */}
            <div>
              <DatePickerField
                label={`📆 ${type === 'receive' ? 'Expected Return' : 'Due Date'} (Optional)`}
                value={dueDate}
                onChange={setDueDate}
                error={errors.dueDate}
              />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-6 border-t border-slate-150 dark:border-slate-855 pb-[env(safe-area-inset-bottom)]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d0f17] text-slate-700 dark:text-slate-350 font-bold text-sm hover:bg-indigo-50/40 hover:border-indigo-500/20 dark:hover:bg-slate-800 transition-all cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-indigo-650 hover:bg-indigo-700 text-white font-bold text-sm shadow-sm hover:shadow active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? 'Saving...' : recordToEdit ? 'Save Changes' : matchedExistingPerson ? 'Add Amount' : 'Save Record'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

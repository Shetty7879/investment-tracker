import React, { useState, useMemo, lazy, Suspense } from 'react';
import { useApp } from '../contexts/AppContext';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import type { MoneyRecord, MoneyRecordType } from '../types';
import type { RepaymentEditTarget } from '../components/PaymentModal';

const MoneyModal = lazy(() =>
  import('../components/MoneyModal').then((m) => ({ default: m.MoneyModal }))
);
const PaymentModal = lazy(() =>
  import('../components/PaymentModal').then((m) => ({ default: m.PaymentModal }))
);
import {
  buildMarkedAllPaidForPerson,
  buildPersonSummaries,
  filterAndSortPersonGroups,
  mutateRepaymentOnRecord,
  splitPersonGroupsByCompletion,
  type MoneySortOption,
  type MoneyViewMode,
  type PersonMoneyGroup,
  type PersonMoneyTransaction,
} from '../services/moneyTrackerService';
import {
  Plus,
  Edit2,
  Trash2,
  CheckCircle,
  Coins,
  Filter,
  ArrowUpDown,
  ArrowDownRight,
  ArrowUpRight,
  TrendingUp,
  History,
  ChevronDown,
  ChevronUp,
  Search,
} from 'lucide-react';

const getStatusBadgeStyle = (status: string, overdue: string) => {
  if (status === 'Fully Paid') {
    return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
  }
  if (overdue === 'Overdue') {
    return 'bg-rose-500/10 text-rose-500 border-rose-500/20';
  }
  if (overdue === 'Due Soon') {
    return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
  }
  return 'bg-indigo-500/10 text-indigo-500 border-indigo-500/20';
};

const renderStatusLabel = (status: string, overdue: string) => {
  if (status === 'Fully Paid') return '🟢 Fully Paid';
  if (overdue === 'Overdue') return '🔴 Overdue';
  if (overdue === 'Due Soon') return '🟡 Due Soon';
  if (status === 'Partially Paid') return '🟠 Partially Paid';
  return '🟡 Pending';
};

export const MoneyTracker: React.FC = () => {
  const {
    formatCurrency,
    moneyRecords,
    updateMoneyRecord,
    replaceMoneyRecords,
    deleteMoneyRecord,
    dataTypeFilter,
  } = useApp();

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [modalInitialType, setModalInitialType] = useState<MoneyRecordType>('receive');
  const [modalInitialPerson, setModalInitialPerson] = useState<string>('');
  const [editingRecord, setEditingRecord] = useState<MoneyRecord | null>(null);

  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [activePersonGroup, setActivePersonGroup] = useState<PersonMoneyGroup | null>(null);
  const [repaymentToEdit, setRepaymentToEdit] = useState<RepaymentEditTarget | null>(null);

  // Expanded person history keys
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});

  // View Mode (Active vs Completed / Paid History) & Filters state
  const [viewMode, setViewMode] = useState<MoneyViewMode>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 180);
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [sortOption, setSortOption] = useState<MoneySortOption>('latest');

  const toggleExpanded = (personKey: string) => {
    setExpandedKeys((prev) => ({ ...prev, [personKey]: !prev[personKey] }));
  };

  const handleAddNew = (type: MoneyRecordType = 'receive', personName = '') => {
    setEditingRecord(null);
    setModalInitialType(type);
    setModalInitialPerson(personName);
    setIsAddModalOpen(true);
  };

  const handleEditPrincipal = (record: MoneyRecord) => {
    setEditingRecord(record);
    setModalInitialType(record.type);
    setModalInitialPerson(record.personName);
    setIsAddModalOpen(true);
  };

  const handleRecordPersonPayment = (group: PersonMoneyGroup) => {
    setRepaymentToEdit(null);
    setActivePersonGroup(group);
    setIsPaymentModalOpen(true);
  };

  const handleEditRepayment = (tx: PersonMoneyTransaction) => {
    setActivePersonGroup(null);
    setRepaymentToEdit({
      record: tx.record,
      repaymentId: tx.repayment?.id,
      isLegacySettlement: tx.isLegacySettlement,
      amount: tx.amount,
      date: tx.date,
      note: tx.note,
    });
    setIsPaymentModalOpen(true);
  };

  const handleDeleteTransaction = (tx: PersonMoneyTransaction) => {
    if (tx.kind === 'principal') {
      if (
        window.confirm(
          `Delete this ${formatCurrency(tx.amount)} principal transaction for ${tx.record.personName}? Their combined balance will be recalculated.`
        )
      ) {
        deleteMoneyRecord(tx.recordId);
      }
      return;
    }

    if (
      window.confirm(
        `Delete this ${formatCurrency(tx.amount)} repayment entry for ${tx.record.personName}? Their outstanding balance will be recalculated.`
      )
    ) {
      const updated = mutateRepaymentOnRecord({
        record: tx.record,
        repaymentId: tx.repayment?.id,
        isLegacySettlement: tx.isLegacySettlement,
        action: 'delete',
      });
      updateMoneyRecord(updated);
    }
  };

  const handleMarkPersonPaid = (group: PersonMoneyGroup) => {
    if (
      window.confirm(
        `Mark all remaining balance (${formatCurrency(group.remainingAmount)}) for ${group.personName} as settled?`
      )
    ) {
      const nextRecords = buildMarkedAllPaidForPerson({
        records: moneyRecords,
        personName: group.personName,
        type: group.type,
      });
      replaceMoneyRecords(nextRecords, `All entries for ${group.personName} marked as settled!`);
    }
  };

  // Filter money records based on active dataTypeFilter
  const filteredByData = useMemo(() => {
    return moneyRecords.filter((r) => {
      if (dataTypeFilter === 'Real') return !r.isDemo;
      if (dataTypeFilter === 'Demo') return !!r.isDemo;
      return true;
    });
  }, [moneyRecords, dataTypeFilter]);

  // Build grouped person-wise summaries per direction
  const receiveGroups = useMemo(
    () => buildPersonSummaries(filteredByData, 'receive'),
    [filteredByData]
  );
  const giveGroups = useMemo(
    () => buildPersonSummaries(filteredByData, 'give'),
    [filteredByData]
  );

  const totalToReceive = receiveGroups.reduce((sum, g) => sum + g.remainingAmount, 0);
  const totalToGive = giveGroups.reduce((sum, g) => sum + g.remainingAmount, 0);
  const totalReceived = receiveGroups.reduce((sum, g) => sum + g.totalPaid, 0);
  const totalPaid = giveGroups.reduce((sum, g) => sum + g.totalPaid, 0);

  const { active: activeReceiveGroups, completed: completedReceiveGroups } = useMemo(
    () => splitPersonGroupsByCompletion(receiveGroups),
    [receiveGroups]
  );
  const { active: activeGiveGroups, completed: completedGiveGroups } = useMemo(
    () => splitPersonGroupsByCompletion(giveGroups),
    [giveGroups]
  );

  const activeTotalCount = activeReceiveGroups.length + activeGiveGroups.length;
  const completedTotalCount = completedReceiveGroups.length + completedGiveGroups.length;

  const finalReceiveGroups = useMemo(
    () =>
      filterAndSortPersonGroups(receiveGroups, {
        viewMode,
        statusFilter,
        searchQuery: debouncedSearchQuery,
        sortOption,
      }),
    [receiveGroups, viewMode, statusFilter, debouncedSearchQuery, sortOption]
  );

  const finalGiveGroups = useMemo(
    () =>
      filterAndSortPersonGroups(giveGroups, {
        viewMode,
        statusFilter,
        searchQuery: debouncedSearchQuery,
        sortOption,
      }),
    [giveGroups, viewMode, statusFilter, debouncedSearchQuery, sortOption]
  );

  const renderHistoryList = (group: PersonMoneyGroup) => (
    <div className="bg-slate-50/80 dark:bg-[#090c12] border-t border-slate-200/80 dark:border-slate-800/80 px-4 sm:px-6 py-3.5 space-y-2">
      <div className="flex items-center justify-between gap-2 pb-1">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Transaction History · {group.personName} ({group.transactions.length} entries)
        </span>
        <button
          type="button"
          onClick={() => handleAddNew(group.type, group.personName)}
          className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
        >
          <Plus className="h-3 w-3" />
          <span>Add Extra Amount</span>
        </button>
      </div>

      <div className="space-y-2">
        {group.transactions.map((tx) => {
          const isRepayment = tx.kind === 'repayment';
          const badgeLabel = isRepayment
            ? group.type === 'receive'
              ? 'Repayment Received'
              : 'Repayment Paid'
            : group.type === 'receive'
              ? 'Amount Given'
              : 'Amount Owed';

          return (
            <div
              key={tx.id}
              className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 rounded-xl bg-white dark:bg-[#0f131d] border border-slate-200/80 dark:border-slate-800/80 px-3.5 py-2.5 text-xs"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border shrink-0 ${
                    isRepayment
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                      : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20'
                  }`}
                >
                  {badgeLabel}
                </span>

                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200 font-bold">
                    <span className="tabular-nums">{tx.date || '—'}</span>
                    {tx.dueDate && !isRepayment && (
                      <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
                        · Due {tx.dueDate}
                      </span>
                    )}
                  </div>
                  {tx.note && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 m-0 mt-0.5 truncate">
                      {tx.note}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3 ml-auto shrink-0">
                <span
                  className={`font-bold tabular-nums ${
                    isRepayment
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {isRepayment ? '− ' : '+ '}
                  {formatCurrency(tx.amount)}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    tx.kind === 'principal'
                      ? handleEditPrincipal(tx.record)
                      : handleEditRepayment(tx)
                  }
                  className="p-2 sm:p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20 transition-colors cursor-pointer min-h-[40px] min-w-[40px] sm:min-h-[32px] sm:min-w-[32px] flex items-center justify-center"
                  title="Edit Transaction"
                  aria-label="Edit transaction"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteTransaction(tx)}
                  className="p-2 sm:p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50/40 dark:hover:bg-rose-950/20 transition-colors cursor-pointer min-h-[40px] min-w-[40px] sm:min-h-[32px] sm:min-w-[32px] flex items-center justify-center"
                  title="Delete Transaction"
                  aria-label="Delete transaction"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  const renderGroupSection = (params: {
    type: MoneyRecordType;
    title: string;
    groups: PersonMoneyGroup[];
    emptyText: string;
    dateLabel: string;
    dueLabel: string;
    settledLabel: string;
    iconColor: string;
    completedCountInDirection?: number;
  }) => {
    const {
      type,
      title,
      groups,
      emptyText,
      dateLabel,
      dueLabel,
      settledLabel,
      iconColor,
      completedCountInDirection = 0,
    } = params;

    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-855 pb-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Coins className={`h-4.5 w-4.5 ${iconColor}`} />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white m-0">{title}</h3>
            <span className="text-[10px] text-slate-400 font-bold">
              ({groups.length} {groups.length === 1 ? 'person' : 'people'})
            </span>
          </div>
          {viewMode === 'active' && completedCountInDirection > 0 && (
            <button
              type="button"
              onClick={() => setViewMode('completed')}
              className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              {completedCountInDirection} settled in Completed History
            </button>
          )}
        </div>

        {groups.length === 0 ? (
          <div className="bg-slate-50/55 dark:bg-[#0d0f17]/40 border border-slate-150 dark:border-slate-850 p-6 rounded-2xl text-center text-slate-400 font-semibold space-y-2">
            <p className="m-0">{emptyText}</p>
            {viewMode === 'active' && completedCountInDirection > 0 && !debouncedSearchQuery.trim() && statusFilter === 'All' && (
              <button
                type="button"
                onClick={() => setViewMode('completed')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[11px] font-bold hover:bg-emerald-500/15 transition-colors cursor-pointer"
              >
                <CheckCircle className="h-3.5 w-3.5" />
                <span>View {completedCountInDirection} Settled in Completed History</span>
              </button>
            )}
          </div>
        ) : (
          <div className="bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-850 rounded-2xl shadow-sm overflow-hidden">
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto w-full">
              <table className="w-full border-collapse text-left text-xs font-semibold">
                <thead className="bg-slate-50/55 dark:bg-slate-900/40 text-slate-405 dark:text-slate-500 text-[10px] font-bold uppercase tracking-wider border-b border-slate-150 dark:border-slate-855">
                  <tr>
                    <th className="px-6 py-4">Person</th>
                    <th className="px-4 py-4 text-right">Total Amount</th>
                    <th className="px-4 py-4 text-right">{settledLabel}</th>
                    <th className="px-4 py-4 text-right">Remaining</th>
                    <th className="px-4 py-4 text-center">{dateLabel}</th>
                    <th className="px-4 py-4 text-center">{dueLabel}</th>
                    <th className="px-4 py-4 text-center">Status</th>
                    <th className="px-6 py-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-150 dark:divide-slate-850 font-medium">
                  {groups.map((g) => {
                    const isExpanded = !!expandedKeys[g.personKey];
                    const badgeStyle = getStatusBadgeStyle(g.status, g.overdueStatus);
                    const label = renderStatusLabel(g.status, g.overdueStatus);

                    return (
                      <React.Fragment key={g.personKey}>
                        <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/15 transition-colors">
                          <td className="px-6 py-4 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => toggleExpanded(g.personKey)}
                              className="flex items-center gap-2 text-left cursor-pointer group"
                            >
                              <span>{g.personName}</span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 group-hover:text-indigo-500 transition-colors">
                                {g.transactions.length} tx
                              </span>
                              {g.isDemo && (
                                <span className="text-[9px] font-bold bg-amber-500/10 text-amber-500 px-1.5 py-0.5 rounded">
                                  DEMO
                                </span>
                              )}
                            </button>
                          </td>
                          <td className="px-4 py-4 text-right text-slate-700 dark:text-slate-350 font-bold tabular-nums whitespace-nowrap">
                            {formatCurrency(g.totalAmount)}
                          </td>
                          <td className="px-4 py-4 text-right text-slate-700 dark:text-slate-350 font-bold tabular-nums whitespace-nowrap">
                            {formatCurrency(g.totalPaid)}
                          </td>
                          <td className="px-4 py-4 text-right font-extrabold text-indigo-650 dark:text-indigo-400 tabular-nums whitespace-nowrap">
                            {formatCurrency(g.remainingAmount)}
                          </td>
                          <td className="px-4 py-4 text-center text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                            {g.latestDate || '—'}
                          </td>
                          <td className="px-4 py-4 text-center text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                            {g.earliestDueDate || '—'}
                          </td>
                          <td className="px-4 py-4 text-center whitespace-nowrap">
                            <span className={`px-2.5 py-1 rounded-full text-[10px] border font-bold ${badgeStyle}`}>
                              {label}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                type="button"
                                onClick={() => toggleExpanded(g.personKey)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-all cursor-pointer ${
                                  isExpanded
                                    ? 'bg-indigo-50 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-700 text-indigo-600 dark:text-indigo-400'
                                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d0f17] text-slate-600 dark:text-slate-300 hover:border-indigo-400'
                                }`}
                                title="View Transaction History"
                              >
                                <History className="h-3.5 w-3.5" />
                                <span>History</span>
                                {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleAddNew(type, g.personName)}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d0f17] text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/20 hover:border-indigo-500/20 transition-all cursor-pointer"
                                title={`Add extra amount for ${g.personName}`}
                              >
                                <Plus className="h-4 w-4" />
                              </button>

                              {g.remainingAmount > 0 && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleRecordPersonPayment(g)}
                                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d0f17] text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 hover:border-amber-500/20 transition-all cursor-pointer"
                                    title="Record Repayment"
                                  >
                                    <TrendingUp className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleMarkPersonPaid(g)}
                                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d0f17] text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 hover:border-emerald-500/20 transition-all cursor-pointer"
                                    title="Mark Remaining Settled"
                                  >
                                    <CheckCircle className="h-4 w-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr>
                            <td colSpan={8} className="p-0">
                              {renderHistoryList(g)}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List View */}
            <div className="md:hidden space-y-4 p-4">
              {groups.map((g) => {
                const isExpanded = !!expandedKeys[g.personKey];
                const badgeStyle = getStatusBadgeStyle(g.status, g.overdueStatus);
                const label = renderStatusLabel(g.status, g.overdueStatus);

                return (
                  <div
                    key={g.personKey}
                    className="bg-slate-50/55 dark:bg-slate-900/15 border border-slate-150 dark:border-slate-850 rounded-xl overflow-hidden font-semibold text-[11px]"
                  >
                    <div className="p-4 space-y-3">
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white m-0 flex items-center gap-2">
                            <span>{g.personName}</span>
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                              {g.transactions.length} tx
                            </span>
                          </h4>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${badgeStyle}`}>
                          {label}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[10px]">
                        <div>
                          <span className="block text-[8px] uppercase tracking-wider text-slate-400 mb-0.5">Total</span>
                          <span className="font-bold text-slate-850 dark:text-slate-200 tabular-nums">{formatCurrency(g.totalAmount)}</span>
                        </div>
                        <div>
                          <span className="block text-[8px] uppercase tracking-wider text-slate-400 mb-0.5">{settledLabel}</span>
                          <span className="font-bold text-slate-850 dark:text-slate-200 tabular-nums">{formatCurrency(g.totalPaid)}</span>
                        </div>
                        <div>
                          <span className="block text-[8px] uppercase tracking-wider text-slate-400 mb-0.5">Remaining</span>
                          <span className="font-extrabold text-indigo-650 dark:text-indigo-400 tabular-nums">{formatCurrency(g.remainingAmount)}</span>
                        </div>
                      </div>

                      <div className="flex justify-between items-center pt-2 border-t border-slate-100 dark:border-slate-800 text-[9px] text-slate-400 dark:text-slate-500">
                        <span>Latest: {g.latestDate || '—'}</span>
                        <span>Due: {g.earliestDueDate || '—'}</span>
                      </div>

                      <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => toggleExpanded(g.personKey)}
                          className="flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d0f17] text-slate-700 dark:text-slate-300 text-[11px] font-bold cursor-pointer min-h-[44px]"
                        >
                          <History className="h-3.5 w-3.5" />
                          <span>{isExpanded ? 'Hide' : 'History'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddNew(type, g.personName)}
                          className="flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d0f17] text-indigo-600 dark:text-indigo-400 text-[11px] font-bold cursor-pointer min-h-[44px]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add</span>
                        </button>
                        {g.remainingAmount > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleRecordPersonPayment(g)}
                              className="flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d0f17] text-amber-600 dark:text-amber-400 text-[11px] font-bold cursor-pointer min-h-[44px]"
                            >
                              <TrendingUp className="h-3.5 w-3.5" />
                              <span>Repay</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMarkPersonPaid(g)}
                              className="flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d0f17] text-emerald-600 dark:text-emerald-400 text-[11px] font-bold cursor-pointer min-h-[44px]"
                            >
                              <CheckCircle className="h-3.5 w-3.5" />
                              <span>Settle</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {isExpanded && renderHistoryList(g)}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-slide-in pb-8 font-semibold text-xs text-slate-700 dark:text-slate-350">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
            <Coins className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white m-0">💸 Money Tracker</h2>
            <p className="text-sm text-slate-405 dark:text-slate-500 m-0 font-medium animate-fade-in">
              Track money you need to receive or pay grouped by person with full transaction history.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => handleAddNew('receive', '')}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-650 hover:bg-indigo-700 text-white font-bold text-sm shadow-sm hover:shadow transition-all cursor-pointer whitespace-nowrap active:scale-95 w-full sm:w-auto min-h-[44px]"
          >
            <Plus className="h-4 w-4" />
            <span>Add Money</span>
          </button>
        </div>
      </div>

      {/* Top 4 Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-855 rounded-2xl p-3.5 sm:p-4.5 shadow-sm min-w-0">
          <div className="flex items-center justify-between text-slate-400 dark:text-slate-550 text-[9px] font-bold uppercase tracking-wider mb-2 gap-1.5">
            <span className="truncate">💰 Total to Receive</span>
            <div className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 shrink-0">
              <ArrowDownRight className="h-4 w-4 text-emerald-500" />
            </div>
          </div>
          <div className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white leading-none tracking-tight tabular-nums truncate">
            {formatCurrency(totalToReceive)}
          </div>
        </div>

        <div className="bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-855 rounded-2xl p-3.5 sm:p-4.5 shadow-sm min-w-0">
          <div className="flex items-center justify-between text-slate-400 dark:text-slate-550 text-[9px] font-bold uppercase tracking-wider mb-2 gap-1.5">
            <span className="truncate">💸 Total to Give</span>
            <div className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 shrink-0">
              <ArrowUpRight className="h-4 w-4 text-rose-500" />
            </div>
          </div>
          <div className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white leading-none tracking-tight tabular-nums truncate">
            {formatCurrency(totalToGive)}
          </div>
        </div>

        <div className="bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-855 rounded-2xl p-3.5 sm:p-4.5 shadow-sm min-w-0">
          <div className="flex items-center justify-between text-slate-400 dark:text-slate-550 text-[9px] font-bold uppercase tracking-wider mb-2 gap-1.5">
            <span className="truncate">✅ Received</span>
            <div className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 shrink-0">
              <CheckCircle className="h-4 w-4 text-emerald-500" />
            </div>
          </div>
          <div className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white leading-none tracking-tight tabular-nums truncate">
            {formatCurrency(totalReceived)}
          </div>
        </div>

        <div className="bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-855 rounded-2xl p-3.5 sm:p-4.5 shadow-sm min-w-0">
          <div className="flex items-center justify-between text-slate-400 dark:text-slate-550 text-[9px] font-bold uppercase tracking-wider mb-2 gap-1.5">
            <span className="truncate">📤 Paid</span>
            <div className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 shrink-0">
              <ArrowUpRight className="h-4 w-4 text-indigo-500" />
            </div>
          </div>
          <div className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white leading-none tracking-tight tabular-nums truncate">
            {formatCurrency(totalPaid)}
          </div>
        </div>
      </div>

      {/* Main List & Filters */}
      {filteredByData.length === 0 ? (
        <div className="bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-855 rounded-2xl p-12 text-center shadow-sm flex flex-col items-center justify-center min-h-[350px] animate-fade-in">
          <div className="h-16 w-16 rounded-full bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-880 flex items-center justify-center text-slate-400 dark:text-slate-500 mb-6">
            <Coins className="h-8 w-8" />
          </div>

          <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
            💸 No money records yet
          </h3>
          <p className="text-sm text-slate-405 dark:text-slate-555 max-w-sm mx-auto mb-8 leading-relaxed font-semibold">
            Track money you need to receive or pay.
          </p>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => handleAddNew('receive', '')}
              className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-650 hover:bg-indigo-700 text-white font-bold text-sm transition-all cursor-pointer shadow-md shadow-indigo-650/10 active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              <span>Money to Receive</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddNew('give', '')}
              className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-bold text-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-all cursor-pointer active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              <span>Money to Give</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6 animate-fade-in">
          {/* Active vs Completed / Paid History Toggle */}
          <div
            role="tablist"
            aria-label="Money tracker completion filter"
            className="inline-flex w-full sm:w-auto items-center gap-1 rounded-2xl bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-855 p-1.5 shadow-sm"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'active'}
              onClick={() => {
                setViewMode('active');
                if (statusFilter === 'Fully Paid') setStatusFilter('All');
              }}
              className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer min-h-[44px] sm:min-h-[38px] ${
                viewMode === 'active'
                  ? 'bg-indigo-650 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-900/50'
              }`}
            >
              <span>Active</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                  viewMode === 'active'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {activeTotalCount}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'completed'}
              onClick={() => setViewMode('completed')}
              className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer min-h-[44px] sm:min-h-[38px] ${
                viewMode === 'completed'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-900/50'
              }`}
            >
              <CheckCircle className="h-3.5 w-3.5" />
              <span>Completed History</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                  viewMode === 'completed'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {completedTotalCount}
              </span>
            </button>
          </div>

          {/* Controls Bar */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3.5 sm:gap-4 bg-white dark:bg-[#0d0f17] p-3.5 sm:p-4 border border-slate-200 dark:border-slate-855 rounded-2xl shadow-sm">
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 w-full xl:w-auto">
              <div className="relative w-full sm:w-auto sm:min-w-[220px]">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search person or note..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent py-2 pl-8 pr-3 text-xs font-bold outline-none focus:border-indigo-500 text-slate-900 dark:text-white min-h-[44px]"
                />
              </div>

              {viewMode === 'active' ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-555 mr-1 flex items-center gap-1">
                    <Filter className="h-3 w-3" /> Status:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {['All', 'Pending', 'Partially Paid'].map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setStatusFilter(f)}
                        className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer border min-h-[40px] sm:min-h-[34px] ${
                          statusFilter === f
                            ? 'bg-indigo-50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-800/30 text-indigo-700 dark:text-indigo-400 shadow-sm'
                            : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-indigo-50/40 dark:hover:bg-slate-800/50 hover:text-indigo-650 dark:hover:text-indigo-400'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-[11px] font-bold">
                  <CheckCircle className="h-3.5 w-3.5" />
                  <span>Showing Fully Paid & Settled History</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto">
              <span className="text-[10px] uppercase font-bold text-slate-405 dark:text-slate-555 flex items-center gap-1 shrink-0">
                <ArrowUpDown className="h-3 w-3" /> Sort:
              </span>
              <select
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value as MoneySortOption)}
                className="w-full sm:w-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent py-2 px-3 text-xs font-bold outline-none focus:border-indigo-500 text-slate-950 dark:text-white dark:bg-[#0d0f17] min-h-[44px]"
              >
                <option value="latest">Latest Entries</option>
                <option value="highest-remaining">
                  {viewMode === 'completed' ? 'Highest Total' : 'Highest Remaining'}
                </option>
                <option value="lowest-remaining">
                  {viewMode === 'completed' ? 'Lowest Total' : 'Lowest Remaining'}
                </option>
                <option value="alphabetical">Alphabetical</option>
              </select>
            </div>
          </div>

          {renderGroupSection({
            type: 'receive',
            title:
              viewMode === 'completed'
                ? '✅ Completed History — Money Received'
                : '💰 Money I Need to Receive',
            groups: finalReceiveGroups,
            emptyText:
              viewMode === 'completed'
                ? 'No fully paid receive records found.'
                : 'No pending or partially paid receive entries matching your filter.',
            dateLabel: 'Latest Date',
            dueLabel: 'Expected Return',
            settledLabel: 'Received',
            iconColor: 'text-emerald-500',
            completedCountInDirection: completedReceiveGroups.length,
          })}

          {renderGroupSection({
            type: 'give',
            title:
              viewMode === 'completed'
                ? '✅ Completed History — Money Settled'
                : '💸 Money I Need to Give',
            groups: finalGiveGroups,
            emptyText:
              viewMode === 'completed'
                ? 'No fully settled give records found.'
                : 'No pending or partially paid give entries matching your filter.',
            dateLabel: 'Latest Date',
            dueLabel: 'Due Date',
            settledLabel: 'Paid',
            iconColor: 'text-rose-500',
            completedCountInDirection: completedGiveGroups.length,
          })}
        </div>
      )}

      {/* Modals (lazy-loaded on open) */}
      <Suspense fallback={null}>
        {isAddModalOpen && (
          <MoneyModal
            isOpen={isAddModalOpen}
            onClose={() => setIsAddModalOpen(false)}
            recordToEdit={editingRecord}
            initialType={modalInitialType}
            initialPersonName={modalInitialPerson}
          />
        )}

        {isPaymentModalOpen && (
          <PaymentModal
            isOpen={isPaymentModalOpen}
            onClose={() => {
              setIsPaymentModalOpen(false);
              setActivePersonGroup(null);
              setRepaymentToEdit(null);
            }}
            personGroup={activePersonGroup}
            repaymentToEdit={repaymentToEdit}
          />
        )}
      </Suspense>
    </div>
  );
};

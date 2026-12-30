import type {
  MoneyRecord,
  MoneyRecordOverdueStatus,
  MoneyRecordStatus,
  MoneyRecordType,
  MoneyRepayment,
} from '../types';
import { formatYMDDate, parseYMDDate } from '../components/calendar-9';

export interface PersonMoneyTransaction {
  id: string;
  recordId: string;
  kind: 'principal' | 'repayment';
  type: MoneyRecordType;
  amount: number;
  date: string;
  dueDate?: string;
  note?: string;
  isLegacySettlement?: boolean;
  createdAt: string;
  record: MoneyRecord;
  repayment?: MoneyRepayment;
}

export interface PersonMoneyGroup {
  personKey: string;
  personName: string;
  type: MoneyRecordType;
  records: MoneyRecord[];
  totalAmount: number;
  totalPaid: number;
  remainingAmount: number;
  latestDate: string;
  earliestDueDate?: string;
  status: MoneyRecordStatus;
  overdueStatus: MoneyRecordOverdueStatus;
  isDemo: boolean;
  transactions: PersonMoneyTransaction[];
}

export const roundRupees = (value: number | undefined | null): number => {
  const num = Number(value);
  if (!isFinite(num) || isNaN(num)) return 0;
  const rounded = Math.round((num + (num >= 0 ? 1e-9 : -1e-9)) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
};

export const resolveRecordPaidAmount = (
  record: Pick<MoneyRecord, 'amount' | 'amountPaid' | 'payments'>
): number => {
  const total = Math.max(0, roundRupees(record.amount));
  const storedPaid = Math.max(0, roundRupees(record.amountPaid));
  const payments = Array.isArray(record.payments) ? record.payments : null;
  if (!payments) {
    return Math.min(total, storedPaid);
  }
  const paymentsSum = roundRupees(
    payments.reduce((sum, p) => sum + (p && p.amount > 0 ? roundRupees(p.amount) : 0), 0)
  );
  return Math.min(total, Math.max(paymentsSum, storedPaid));
};

export const getRemainingAmount = (
  record: Pick<MoneyRecord, 'amount' | 'amountPaid' | 'payments'>
): number => {
  const total = Math.max(0, roundRupees(record.amount));
  const paid = resolveRecordPaidAmount(record);
  const remaining = roundRupees(total - paid);
  return remaining <= 0 ? 0 : remaining;
};

export const getStatus = (
  record: Pick<MoneyRecord, 'amount' | 'amountPaid' | 'payments'>
): MoneyRecordStatus => {
  const total = Math.max(0, roundRupees(record.amount));
  const paid = resolveRecordPaidAmount(record);
  const remaining = roundRupees(total - paid);
  if (total <= 0 || remaining <= 0) return 'Fully Paid';
  if (paid > 0) return 'Partially Paid';
  return 'Pending';
};

export const getOverdueStatus = (record: Pick<MoneyRecord, 'amount' | 'amountPaid' | 'payments' | 'dueDate'>, referenceDate: Date = new Date()): MoneyRecordOverdueStatus => {
  const remaining = getRemainingAmount(record);
  if (remaining <= 0) return 'On Track';
  if (!record.dueDate) return 'On Track';

  const due = parseYMDDate(record.dueDate) || new Date(record.dueDate);
  if (isNaN(due.getTime())) return 'On Track';

  const ref = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const dueLocal = new Date(due.getFullYear(), due.getMonth(), due.getDate());

  const diffTime = dueLocal.getTime() - ref.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return 'Overdue';
  } else if (diffDays <= 3) {
    return 'Due Soon';
  }
  return 'On Track';
};

export const normalizePersonKey = (name: string): string => {
  return (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
};

export const resolveCanonicalPersonName = (
  records: MoneyRecord[],
  rawName: string,
  type?: MoneyRecordType
): string => {
  const targetKey = normalizePersonKey(rawName);
  if (!targetKey) return '';

  const exactTypeMatch = records.find(
    (r) => (!type || r.type === type) && normalizePersonKey(r.personName) === targetKey
  );
  if (exactTypeMatch) return exactTypeMatch.personName.trim();

  const anyMatch = records.find((r) => normalizePersonKey(r.personName) === targetKey);
  if (anyMatch) return anyMatch.personName.trim();

  return rawName.trim().replace(/\s+/g, ' ');
};

const extractRecordTransactions = (record: MoneyRecord): PersonMoneyTransaction[] => {
  const items: PersonMoneyTransaction[] = [
    {
      id: `principal_${record.id}`,
      recordId: record.id,
      kind: 'principal',
      type: record.type,
      amount: record.amount,
      date: record.date,
      dueDate: record.dueDate,
      note: record.note,
      createdAt: record.createdAt || record.date,
      record,
    },
  ];

  const payments = Array.isArray(record.payments) ? record.payments : [];
  let recordedRepaymentsSum = 0;

  payments.forEach((p) => {
    if (p && p.amount > 0) {
      recordedRepaymentsSum += p.amount;
      items.push({
        id: `repayment_${record.id}_${p.id}`,
        recordId: record.id,
        kind: 'repayment',
        type: record.type,
        amount: p.amount,
        date: p.date,
        note: p.note,
        createdAt: p.createdAt || p.date,
        record,
        repayment: p,
      });
    }
  });

  // Preserve compatibility with legacy records where amountPaid was saved without a payments array
  const legacySettled = Math.round((record.amountPaid - recordedRepaymentsSum) * 100) / 100;
  if (legacySettled > 0.009) {
    items.push({
      id: `legacy_repayment_${record.id}`,
      recordId: record.id,
      kind: 'repayment',
      type: record.type,
      amount: legacySettled,
      date: (record.updatedAt || record.date || '').split('T')[0],
      note: 'Recorded payment',
      isLegacySettlement: true,
      createdAt: record.updatedAt || record.createdAt || record.date,
      record,
    });
  }

  return items;
};

export const buildPersonSummaries = (
  records: MoneyRecord[],
  typeFilter?: MoneyRecordType,
  referenceDate: Date = new Date()
): PersonMoneyGroup[] => {
  const buckets = new Map<string, MoneyRecord[]>();

  records.forEach((r) => {
    if (typeFilter && r.type !== typeFilter) return;
    const pKey = normalizePersonKey(r.personName);
    if (!pKey) return;
    const bucketKey = `${r.type}::${pKey}`;
    const arr = buckets.get(bucketKey) || [];
    arr.push(r);
    buckets.set(bucketKey, arr);
  });

  const groups: PersonMoneyGroup[] = [];

  buckets.forEach((groupRecords, bucketKey) => {
    const type = groupRecords[0].type;
    const personKey = normalizePersonKey(groupRecords[0].personName);
    const personName = groupRecords[0].personName.trim();

    const totalAmount = roundRupees(
      groupRecords.reduce((sum, r) => sum + Math.max(0, roundRupees(r.amount)), 0)
    );
    const totalPaid = roundRupees(
      groupRecords.reduce((sum, r) => sum + resolveRecordPaidAmount(r), 0)
    );
    const remainingAmount = getRemainingAmount({ amount: totalAmount, amountPaid: totalPaid });

    const status = getStatus({ amount: totalAmount, amountPaid: totalPaid });

    let latestDate = '';
    let earliestDueDate: string | undefined = undefined;
    let overdueRank = 0; // 0: On Track, 1: Due Soon, 2: Overdue

    const transactions: PersonMoneyTransaction[] = [];

    groupRecords.forEach((r) => {
      if (r.date && (!latestDate || r.date > latestDate)) {
        latestDate = r.date;
      }
      if (getRemainingAmount(r) > 0 && r.dueDate) {
        if (!earliestDueDate || r.dueDate < earliestDueDate) {
          earliestDueDate = r.dueDate;
        }
        const st = getOverdueStatus(r, referenceDate);
        if (st === 'Overdue') overdueRank = Math.max(overdueRank, 2);
        else if (st === 'Due Soon') overdueRank = Math.max(overdueRank, 1);
      }
      transactions.push(...extractRecordTransactions(r));
    });

    transactions.sort((a, b) => {
      if (a.date !== b.date) return (b.date || '').localeCompare(a.date || '');
      const ca = a.createdAt || '';
      const cb = b.createdAt || '';
      if (ca !== cb) return cb.localeCompare(ca);
      return a.kind === 'repayment' && b.kind === 'principal' ? -1 : 1;
    });

    const overdueStatus: MoneyRecordOverdueStatus =
      overdueRank === 2 ? 'Overdue' : overdueRank === 1 ? 'Due Soon' : 'On Track';

    groups.push({
      personKey: bucketKey || personKey,
      personName,
      type,
      records: [...groupRecords].sort((a, b) => (b.date || '').localeCompare(a.date || '')),
      totalAmount,
      totalPaid,
      remainingAmount,
      latestDate,
      earliestDueDate,
      status,
      overdueStatus,
      isDemo: groupRecords.every((r) => Boolean(r.isDemo)),
      transactions,
    });
  });

  return groups;
};

export type MoneySortOption =
  | 'latest'
  | 'highest-remaining'
  | 'lowest-remaining'
  | 'alphabetical';

export type MoneyViewMode = 'active' | 'completed';

export const isPersonGroupSettled = (
  group: Pick<PersonMoneyGroup, 'remainingAmount' | 'status'>
): boolean => {
  return roundRupees(group.remainingAmount) <= 0 || group.status === 'Fully Paid';
};

export const splitPersonGroupsByCompletion = (
  groups: PersonMoneyGroup[]
): { active: PersonMoneyGroup[]; completed: PersonMoneyGroup[] } => {
  const active: PersonMoneyGroup[] = [];
  const completed: PersonMoneyGroup[] = [];

  groups.forEach((group) => {
    if (isPersonGroupSettled(group)) {
      completed.push(group);
    } else {
      active.push(group);
    }
  });

  return { active, completed };
};

export const filterAndSortPersonGroups = (
  groups: PersonMoneyGroup[],
  options: {
    viewMode?: MoneyViewMode;
    statusFilter?: string;
    searchQuery?: string;
    sortOption?: MoneySortOption;
  }
): PersonMoneyGroup[] => {
  const {
    viewMode = 'active',
    statusFilter = 'All',
    searchQuery = '',
    sortOption = 'latest',
  } = options;

  const { active, completed } = splitPersonGroupsByCompletion(groups);
  const viewPool = viewMode === 'completed' ? completed : active;
  const q = normalizePersonKey(searchQuery);

  const filtered = viewPool.filter((g) => {
    if (viewMode === 'active' && statusFilter !== 'All' && g.status !== statusFilter) {
      return false;
    }
    if (q) {
      const matchesName = normalizePersonKey(g.personName).includes(q);
      const matchesNote = g.transactions.some((tx) =>
        (tx.note || '').toLowerCase().includes(q)
      );
      if (!matchesName && !matchesNote) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (sortOption) {
      case 'highest-remaining': {
        const diff = b.remainingAmount - a.remainingAmount;
        return diff !== 0 ? diff : b.totalAmount - a.totalAmount;
      }
      case 'lowest-remaining': {
        const diff = a.remainingAmount - b.remainingAmount;
        return diff !== 0 ? diff : a.totalAmount - b.totalAmount;
      }
      case 'alphabetical':
        return a.personName.localeCompare(b.personName);
      case 'latest':
      default:
        return (b.latestDate || '').localeCompare(a.latestDate || '');
    }
  });
};

export const searchPeopleSummaries = (
  records: MoneyRecord[],
  query: string,
  type: MoneyRecordType
): PersonMoneyGroup[] => {
  const summaries = buildPersonSummaries(records, type);
  const q = normalizePersonKey(query);
  const filtered = q
    ? summaries.filter((g) => normalizePersonKey(g.personName).includes(q))
    : summaries;

  return filtered.sort((a, b) => a.personName.localeCompare(b.personName));
};

export const applyRepaymentToPersonRecords = (params: {
  records: MoneyRecord[];
  personName: string;
  type: MoneyRecordType;
  paymentAmount: number;
  date?: string;
  note?: string;
}): MoneyRecord[] => {
  const { records, personName, type, paymentAmount, note } = params;
  const date = params.date || formatYMDDate(new Date());
  const targetKey = normalizePersonKey(personName);
  const nowIso = new Date().toISOString();

  // Oldest unpaid records first (FIFO)
  const matchingIdsOrdered = records
    .filter(
      (r) =>
        r.type === type &&
        normalizePersonKey(r.personName) === targetKey &&
        getRemainingAmount(r) > 0
    )
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
    .map((r) => r.id);

  let remainingToAllocate = roundRupees(paymentAmount);
  const allocations = new Map<string, number>();

  for (const id of matchingIdsOrdered) {
    if (remainingToAllocate <= 0) break;
    const rec = records.find((r) => r.id === id)!;
    const recRemaining = getRemainingAmount(rec);
    const alloc = Math.min(recRemaining, remainingToAllocate);
    if (alloc > 0) {
      allocations.set(id, roundRupees(alloc));
      remainingToAllocate = roundRupees(remainingToAllocate - alloc);
    }
  }

  return records.map((r) => {
    const alloc = allocations.get(r.id);
    if (!alloc || alloc <= 0) return r;

    const existingPayments = Array.isArray(r.payments) ? r.payments : [];
    const newPayment: MoneyRepayment = {
      id: `pay_${Math.random().toString(36).substring(2, 11)}`,
      amount: alloc,
      date,
      note: note?.trim() || undefined,
      createdAt: nowIso,
    };

    const currentPaid = resolveRecordPaidAmount(r);
    return {
      ...r,
      amountPaid: Math.min(roundRupees(r.amount), roundRupees(currentPaid + alloc)),
      payments: [...existingPayments, newPayment],
      updatedAt: nowIso,
    };
  });
};

export const buildMarkedAllPaidForPerson = (params: {
  records: MoneyRecord[];
  personName: string;
  type: MoneyRecordType;
  date?: string;
}): MoneyRecord[] => {
  const { records, personName, type } = params;
  const date = params.date || formatYMDDate(new Date());
  const targetKey = normalizePersonKey(personName);
  const nowIso = new Date().toISOString();

  return records.map((r) => {
    if (r.type !== type || normalizePersonKey(r.personName) !== targetKey) {
      return r;
    }
    const rem = getRemainingAmount(r);
    if (rem <= 0) return r;

    const existingPayments = Array.isArray(r.payments) ? r.payments : [];
    const newPayment: MoneyRepayment = {
      id: `pay_${Math.random().toString(36).substring(2, 11)}`,
      amount: Math.round(rem * 100) / 100,
      date,
      note: 'Full settlement',
      createdAt: nowIso,
    };

    return {
      ...r,
      amountPaid: r.amount,
      payments: [...existingPayments, newPayment],
      updatedAt: nowIso,
    };
  });
};

export const mutateRepaymentOnRecord = (params: {
  record: MoneyRecord;
  repaymentId?: string;
  action: 'edit' | 'delete';
  isLegacySettlement?: boolean;
  updatedAmount?: number;
  updatedDate?: string;
  updatedNote?: string;
}): MoneyRecord => {
  const { record, repaymentId, action, isLegacySettlement, updatedAmount, updatedDate, updatedNote } = params;
  const nowIso = new Date().toISOString();
  const payments = Array.isArray(record.payments) ? [...record.payments] : [];
  const paymentsSumBefore = roundRupees(payments.reduce((s, p) => s + roundRupees(p.amount || 0), 0));
  const legacyPaid = Math.max(0, roundRupees(record.amountPaid - paymentsSumBefore));

  if (isLegacySettlement) {
    if (action === 'delete') {
      return {
        ...record,
        amountPaid: paymentsSumBefore,
        updatedAt: nowIso,
      };
    }
    const nextLegacy = Math.max(0, roundRupees(updatedAmount));
    return {
      ...record,
      amountPaid: Math.min(roundRupees(record.amount), roundRupees(paymentsSumBefore + nextLegacy)),
      updatedAt: nowIso,
    };
  }

  let nextPayments: MoneyRepayment[];
  if (action === 'delete') {
    nextPayments = payments.filter((p) => p.id !== repaymentId);
  } else {
    nextPayments = payments.map((p) => {
      if (p.id !== repaymentId) return p;
      return {
        ...p,
        amount: updatedAmount !== undefined ? Math.max(0, roundRupees(updatedAmount)) : p.amount,
        date: updatedDate || p.date,
        note: updatedNote !== undefined ? (updatedNote.trim() || undefined) : p.note,
      };
    });
  }

  const nextPaymentsSum = roundRupees(nextPayments.reduce((s, p) => s + roundRupees(p.amount || 0), 0));
  const nextTotalPaid = Math.min(
    roundRupees(record.amount),
    roundRupees(legacyPaid + nextPaymentsSum)
  );

  return {
    ...record,
    amountPaid: nextTotalPaid,
    payments: nextPayments,
    updatedAt: nowIso,
  };
};

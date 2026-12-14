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

export const getRemainingAmount = (record: Pick<MoneyRecord, 'amount' | 'amountPaid'>): number => {
  return Math.max(0, record.amount - record.amountPaid);
};

export const getStatus = (record: Pick<MoneyRecord, 'amount' | 'amountPaid'>): MoneyRecordStatus => {
  const remaining = record.amount - record.amountPaid;
  if (remaining <= 0) return 'Fully Paid';
  if (record.amountPaid > 0 && record.amountPaid < record.amount) return 'Partially Paid';
  return 'Pending';
};

export const getOverdueStatus = (record: Pick<MoneyRecord, 'amount' | 'amountPaid' | 'dueDate'>, referenceDate: Date = new Date()): MoneyRecordOverdueStatus => {
  const remaining = record.amount - record.amountPaid;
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

    const totalAmount = groupRecords.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const totalPaid = groupRecords.reduce((sum, r) => sum + (Number(r.amountPaid) || 0), 0);
    const remainingAmount = Math.max(0, Math.round((totalAmount - totalPaid) * 100) / 100);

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

  let remainingToAllocate = paymentAmount;
  const allocations = new Map<string, number>();

  for (const id of matchingIdsOrdered) {
    if (remainingToAllocate <= 0) break;
    const rec = records.find((r) => r.id === id)!;
    const recRemaining = getRemainingAmount(rec);
    const alloc = Math.min(recRemaining, remainingToAllocate);
    if (alloc > 0) {
      allocations.set(id, Math.round(alloc * 100) / 100);
      remainingToAllocate = Math.round((remainingToAllocate - alloc) * 100) / 100;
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

    return {
      ...r,
      amountPaid: Math.min(r.amount, Math.round((r.amountPaid + alloc) * 100) / 100),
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
  const paymentsSumBefore = payments.reduce((s, p) => s + (p.amount || 0), 0);
  const legacyPaid = Math.max(0, Math.round((record.amountPaid - paymentsSumBefore) * 100) / 100);

  if (isLegacySettlement) {
    if (action === 'delete') {
      return {
        ...record,
        amountPaid: Math.round(paymentsSumBefore * 100) / 100,
        updatedAt: nowIso,
      };
    }
    const nextLegacy = Math.max(0, Number(updatedAmount) || 0);
    return {
      ...record,
      amountPaid: Math.min(record.amount, Math.round((paymentsSumBefore + nextLegacy) * 100) / 100),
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
        amount: updatedAmount !== undefined ? Math.max(0, updatedAmount) : p.amount,
        date: updatedDate || p.date,
        note: updatedNote !== undefined ? (updatedNote.trim() || undefined) : p.note,
      };
    });
  }

  const nextPaymentsSum = nextPayments.reduce((s, p) => s + (p.amount || 0), 0);
  const nextTotalPaid = Math.min(
    record.amount,
    Math.round((legacyPaid + nextPaymentsSum) * 100) / 100
  );

  return {
    ...record,
    amountPaid: nextTotalPaid,
    payments: nextPayments,
    updatedAt: nowIso,
  };
};

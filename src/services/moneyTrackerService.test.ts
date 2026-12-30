import { describe, test, expect } from 'vitest';
import type { MoneyRecord } from '../types';
import {
  getRemainingAmount,
  getStatus,
  getOverdueStatus,
  buildPersonSummaries,
  searchPeopleSummaries,
  resolveCanonicalPersonName,
  applyRepaymentToPersonRecords,
  mutateRepaymentOnRecord,
  buildMarkedAllPaidForPerson,
  splitPersonGroupsByCompletion,
  filterAndSortPersonGroups,
  isPersonGroupSettled,
  roundRupees,
} from './moneyTrackerService';

describe('Money Tracker Feature Unit Tests', () => {

  // Test 1: Remaining amount subtraction math
  test('Remaining amount calculation', () => {
    const record: Pick<MoneyRecord, 'amount' | 'amountPaid'> = {
      amount: 5000,
      amountPaid: 2000
    };
    expect(getRemainingAmount(record)).toBe(3000);
  });

  // Test 2: Pending status resolution (amountPaid = 0)
  test('Pending status resolution', () => {
    const record: Pick<MoneyRecord, 'amount' | 'amountPaid'> = {
      amount: 2000,
      amountPaid: 0
    };
    expect(getStatus(record)).toBe('Pending');
  });

  // Test 3: Partially Paid status resolution
  test('Partially Paid status resolution', () => {
    const record: Pick<MoneyRecord, 'amount' | 'amountPaid'> = {
      amount: 5000,
      amountPaid: 2000
    };
    expect(getStatus(record)).toBe('Partially Paid');
  });

  // Test 4: Fully Paid status resolution
  test('Fully Paid status resolution', () => {
    const record: Pick<MoneyRecord, 'amount' | 'amountPaid'> = {
      amount: 5000,
      amountPaid: 5000
    };
    expect(getStatus(record)).toBe('Fully Paid');
  });

  // Test 5: Overdue detection
  test('Overdue detection math', () => {
    const ref = new Date('2026-08-24');
    
    // Due date passed
    const overdueRecord: MoneyRecord = {
      id: 'mr-1',
      type: 'receive',
      personName: 'Rahul',
      amount: 5000,
      amountPaid: 2000,
      date: '2026-08-10',
      dueDate: '2026-08-20',
      createdAt: '',
      updatedAt: ''
    };
    expect(getOverdueStatus(overdueRecord, ref)).toBe('Overdue');

    // Due date in 2 days
    const dueSoonRecord: MoneyRecord = {
      ...overdueRecord,
      dueDate: '2026-08-26'
    };
    expect(getOverdueStatus(dueSoonRecord, ref)).toBe('Due Soon');

    // Due date in 10 days
    const onTrackRecord: MoneyRecord = {
      ...overdueRecord,
      dueDate: '2026-09-03'
    };
    expect(getOverdueStatus(onTrackRecord, ref)).toBe('On Track');

    // Fully paid is always on track
    const fullyPaidRecord: MoneyRecord = {
      ...overdueRecord,
      amountPaid: 5000,
      dueDate: '2026-08-20'
    };
    expect(getOverdueStatus(fullyPaidRecord, ref)).toBe('On Track');
  });

  // Test 6: Persistence mapping structure matches schema
  test('Persistence mapping structure matches schema', () => {
    const recordsStore: MoneyRecord[] = [
      {
        id: 'mr-demo-1',
        type: 'receive',
        personName: 'Priya',
        amount: 3000,
        amountPaid: 1500,
        date: '2026-08-15',
        dueDate: '2026-08-25',
        note: 'Emergency split',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    ];

    const stringified = JSON.stringify(recordsStore);
    const parsed = JSON.parse(stringified) as MoneyRecord[];

    expect(parsed[0].personName).toBe('Priya');
    expect(parsed[0].type).toBe('receive');
    expect(parsed[0].amount).toBe(3000);
    expect(parsed[0].amountPaid).toBe(1500);
    expect(parsed[0].note).toBe('Emergency split');
  });

  test('groups duplicate/case-variant person records into one summary row and supports case-insensitive search', () => {
    const records: MoneyRecord[] = [
      {
        id: 'mr-1',
        type: 'receive',
        personName: 'Rahul',
        amount: 1000,
        amountPaid: 0,
        date: '2026-01-10',
        note: 'Lunch',
        createdAt: '2026-01-10T00:00:00Z',
        updatedAt: '2026-01-10T00:00:00Z',
      },
      {
        id: 'mr-2',
        type: 'receive',
        personName: 'rahul',
        amount: 500,
        amountPaid: 0,
        date: '2026-01-15',
        note: 'Movie tickets',
        createdAt: '2026-01-15T00:00:00Z',
        updatedAt: '2026-01-15T00:00:00Z',
      },
      {
        id: 'mr-3',
        type: 'give',
        personName: 'Anita',
        amount: 2000,
        amountPaid: 500,
        date: '2026-01-12',
        createdAt: '2026-01-12T00:00:00Z',
        updatedAt: '2026-01-12T00:00:00Z',
      },
    ];

    const receiveGroups = buildPersonSummaries(records, 'receive');
    expect(receiveGroups).toHaveLength(1);
    expect(receiveGroups[0].personName).toBe('Rahul');
    expect(receiveGroups[0].totalAmount).toBe(1500);
    expect(receiveGroups[0].remainingAmount).toBe(1500);
    expect(receiveGroups[0].transactions).toHaveLength(2);

    expect(resolveCanonicalPersonName(records, 'RAHUL', 'receive')).toBe('Rahul');
    const searched = searchPeopleSummaries(records, 'rAh', 'receive');
    expect(searched).toHaveLength(1);
    expect(searched[0].personName).toBe('Rahul');
  });

  test('applies repayments FIFO across person records, tracks individual repayment history, and recalculates on edit/delete', () => {
    const baseRecords: MoneyRecord[] = [
      {
        id: 'mr-1',
        type: 'receive',
        personName: 'Rahul',
        amount: 1000,
        amountPaid: 0,
        date: '2026-01-10',
        createdAt: '2026-01-10T00:00:00Z',
        updatedAt: '2026-01-10T00:00:00Z',
      },
      {
        id: 'mr-2',
        type: 'receive',
        personName: 'Rahul',
        amount: 500,
        amountPaid: 0,
        date: '2026-01-20',
        createdAt: '2026-01-20T00:00:00Z',
        updatedAt: '2026-01-20T00:00:00Z',
      },
    ];

    const afterRepay = applyRepaymentToPersonRecords({
      records: baseRecords,
      personName: 'rahul',
      type: 'receive',
      paymentAmount: 1200,
      date: '2026-02-01',
      note: 'UPI transfer',
    });

    const summaryAfterRepay = buildPersonSummaries(afterRepay, 'receive')[0];
    expect(summaryAfterRepay.totalAmount).toBe(1500);
    expect(summaryAfterRepay.totalPaid).toBe(1200);
    expect(summaryAfterRepay.remainingAmount).toBe(300);
    expect(summaryAfterRepay.status).toBe('Partially Paid');
    expect(summaryAfterRepay.transactions.filter((t) => t.kind === 'principal')).toHaveLength(2);
    expect(summaryAfterRepay.transactions.filter((t) => t.kind === 'repayment')).toHaveLength(2);

    const mr2 = afterRepay.find((r) => r.id === 'mr-2')!;
    const mr2Edited = mutateRepaymentOnRecord({
      record: mr2,
      repaymentId: mr2.payments![0].id,
      action: 'edit',
      updatedAmount: 100,
      updatedDate: '2026-02-02',
      updatedNote: 'Adjusted UPI',
    });
    const afterEdit = afterRepay.map((r) => (r.id === 'mr-2' ? mr2Edited : r));
    expect(buildPersonSummaries(afterEdit, 'receive')[0].remainingAmount).toBe(400);

    const mr2DeletedRepay = mutateRepaymentOnRecord({
      record: mr2Edited,
      repaymentId: mr2Edited.payments![0].id,
      action: 'delete',
    });
    const afterDeleteRepay = afterEdit.map((r) => (r.id === 'mr-2' ? mr2DeletedRepay : r));
    expect(buildPersonSummaries(afterDeleteRepay, 'receive')[0].remainingAmount).toBe(500);

    const settled = buildMarkedAllPaidForPerson({
      records: afterDeleteRepay,
      personName: 'Rahul',
      type: 'receive',
      date: '2026-02-10',
    });
    const finalSummary = buildPersonSummaries(settled, 'receive')[0];
    expect(finalSummary.remainingAmount).toBe(0);
    expect(finalSummary.status).toBe('Fully Paid');
  });

  test('separates Active (Pending/Partially Paid) and Completed History (Fully Paid) for Receive and Give, and moves people back on new loan or payment edit/delete', () => {
    const initial: MoneyRecord[] = [
      {
        id: 'rec-rahul-1',
        type: 'receive',
        personName: 'Rahul',
        amount: 1000.1,
        amountPaid: 0,
        date: '2026-03-01',
        createdAt: '2026-03-01T00:00:00Z',
        updatedAt: '2026-03-01T00:00:00Z',
      },
      {
        id: 'rec-priya-1',
        type: 'receive',
        personName: 'Priya',
        amount: 500,
        amountPaid: 200,
        payments: [{ id: 'p-priya-1', amount: 200, date: '2026-03-05', createdAt: '2026-03-05T00:00:00Z' }],
        date: '2026-03-02',
        createdAt: '2026-03-02T00:00:00Z',
        updatedAt: '2026-03-05T00:00:00Z',
      },
      {
        id: 'give-anita-1',
        type: 'give',
        personName: 'Anita',
        amount: 0.3,
        amountPaid: 0,
        date: '2026-03-03',
        createdAt: '2026-03-03T00:00:00Z',
        updatedAt: '2026-03-03T00:00:00Z',
      },
    ];

    // 1. Initial active state: Pending + Partially Paid
    const initReceive = splitPersonGroupsByCompletion(buildPersonSummaries(initial, 'receive'));
    expect(initReceive.active.map((g) => g.personName).sort()).toEqual(['Priya', 'Rahul']);
    expect(initReceive.completed).toHaveLength(0);

    // 2. Float-safe full payment moves Anita (give) & Rahul (receive) into Completed History
    let records = applyRepaymentToPersonRecords({
      records: initial,
      personName: 'Rahul',
      type: 'receive',
      paymentAmount: 1000.1,
      date: '2026-03-10',
    });
    records = applyRepaymentToPersonRecords({
      records,
      personName: 'Anita',
      type: 'give',
      paymentAmount: roundRupees(0.1 + 0.2),
      date: '2026-03-11',
    });

    const afterSettleReceive = splitPersonGroupsByCompletion(buildPersonSummaries(records, 'receive'));
    expect(afterSettleReceive.active.map((g) => g.personName)).toEqual(['Priya']);
    expect(afterSettleReceive.completed.map((g) => g.personName)).toEqual(['Rahul']);
    expect(isPersonGroupSettled(afterSettleReceive.completed[0])).toBe(true);
    // Original record ID and payment history are preserved
    expect(afterSettleReceive.completed[0].records[0].id).toBe('rec-rahul-1');
    expect(afterSettleReceive.completed[0].transactions).toHaveLength(2);

    const afterSettleGive = splitPersonGroupsByCompletion(buildPersonSummaries(records, 'give'));
    expect(afterSettleGive.active).toHaveLength(0);
    expect(afterSettleGive.completed.map((g) => g.personName)).toEqual(['Anita']);
    expect(afterSettleGive.completed[0].remainingAmount).toBe(0);
    expect(afterSettleGive.completed[0].status).toBe('Fully Paid');

    // 3. Filter & search across Active vs Completed views
    expect(
      filterAndSortPersonGroups(buildPersonSummaries(records, 'receive'), {
        viewMode: 'active',
        statusFilter: 'Partially Paid',
      }).map((g) => g.personName)
    ).toEqual(['Priya']);
    expect(
      filterAndSortPersonGroups(buildPersonSummaries(records, 'receive'), {
        viewMode: 'completed',
        searchQuery: 'rahul',
      }).map((g) => g.personName)
    ).toEqual(['Rahul']);

    // 4. Adding a new principal amount to fully paid Rahul moves him back to Active (Partially Paid)
    const withNewLoan: MoneyRecord[] = [
      ...records,
      {
        id: 'rec-rahul-2',
        type: 'receive',
        personName: 'Rahul',
        amount: 400,
        amountPaid: 0,
        date: '2026-03-15',
        createdAt: '2026-03-15T00:00:00Z',
        updatedAt: '2026-03-15T00:00:00Z',
      },
    ];
    const afterNewLoan = splitPersonGroupsByCompletion(buildPersonSummaries(withNewLoan, 'receive'));
    expect(afterNewLoan.completed).toHaveLength(0);
    const rahulActive = afterNewLoan.active.find((g) => g.personName === 'Rahul')!;
    expect(rahulActive.totalAmount).toBe(1400.1);
    expect(rahulActive.totalPaid).toBe(1000.1);
    expect(rahulActive.remainingAmount).toBe(400);
    expect(rahulActive.status).toBe('Partially Paid');
    expect(rahulActive.records.map((r) => r.id).sort()).toEqual(['rec-rahul-1', 'rec-rahul-2']);

    // 5. Deleting a payment on settled Anita moves her back to Active as Pending, and persists across JSON refresh
    const anitaRec = records.find((r) => r.id === 'give-anita-1')!;
    const anitaEdited = mutateRepaymentOnRecord({
      record: anitaRec,
      repaymentId: anitaRec.payments![0].id,
      action: 'edit',
      updatedAmount: 0.1,
    });
    const afterEditGive = splitPersonGroupsByCompletion(
      buildPersonSummaries(records.map((r) => (r.id === 'give-anita-1' ? anitaEdited : r)), 'give')
    );
    expect(afterEditGive.active[0].status).toBe('Partially Paid');
    expect(afterEditGive.active[0].remainingAmount).toBe(0.2);

    const anitaDeleted = mutateRepaymentOnRecord({
      record: anitaEdited,
      repaymentId: anitaEdited.payments![0].id,
      action: 'delete',
    });
    const persisted = JSON.parse(
      JSON.stringify(withNewLoan.map((r) => (r.id === 'give-anita-1' ? anitaDeleted : r)))
    ) as MoneyRecord[];
    const refreshedGive = splitPersonGroupsByCompletion(buildPersonSummaries(persisted, 'give'));
    expect(refreshedGive.active[0].status).toBe('Pending');
    expect(refreshedGive.active[0].remainingAmount).toBe(0.3);
    expect(refreshedGive.completed).toHaveLength(0);
  });
});

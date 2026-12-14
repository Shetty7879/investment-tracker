export type MoneyRecordType = 'receive' | 'give';
export type MoneyRecordStatus = 'Pending' | 'Partially Paid' | 'Fully Paid';
export type MoneyRecordOverdueStatus = 'Overdue' | 'Due Soon' | 'On Track';

export interface MoneyRepayment {
  id: string;
  amount: number;
  date: string;
  note?: string;
  createdAt: string;
}

export interface MoneyRecord {
  id: string;
  type: MoneyRecordType;
  personName: string;
  amount: number;             // Principal amount to receive or give for this entry
  amountPaid: number;         // Amount received (for receive) or paid (for give)
  date: string;               // Date Given (for receive) or Date Owed/Given (for give)
  dueDate?: string;           // Expected Return Date (for receive) or Due Date (for give)
  note?: string;
  payments?: MoneyRepayment[];
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

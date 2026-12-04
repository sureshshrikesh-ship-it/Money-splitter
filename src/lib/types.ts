export type Group = {
  id: string;
  name: string;
  emoji: string;
  currency: string;
  invite_code: string;
  created_by: string | null;
  created_at: string;
};
export type Member = {
  id: string;
  group_id: string;
  user_id: string | null;
  email: string | null;
  name: string;
  emoji: string;
};
export type SplitType = "equal" | "percent" | "exact";
export type Expense = {
  id: string;
  group_id: string;
  description: string;
  amount_cents: number;
  currency: string;
  category: string;
  paid_by: string;
  split_type: SplitType;
  spent_on: string;
  created_by: string | null;
  created_at: string;
  /** Set when the expense was entered in another currency and converted. */
  orig_amount_cents?: number | null;
  orig_currency?: string | null;
  fx_rate?: number | null;
  fx_date?: string | null;
  fx_source?: string | null;
};
export type ExpenseSplit = { group_id: string; expense_id: string; member_id: string; share_cents: number; percent: number | null };
export type Settlement = {
  id: string;
  group_id: string;
  from_member: string;
  to_member: string;
  amount_cents: number;
  note: string | null;
  created_at: string;
};

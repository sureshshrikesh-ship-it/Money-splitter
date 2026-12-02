export type Member = { id: string; email: string; name: string; emoji: string };
export type SplitType = "equal" | "percent" | "exact";
export type Expense = {
  id: string;
  description: string;
  amount_cents: number;
  currency: string;
  category: string;
  paid_by: string;
  split_type: SplitType;
  spent_on: string;
  created_by: string | null;
  created_at: string;
};
export type ExpenseSplit = { expense_id: string; member_id: string; share_cents: number; percent: number | null };
export type Settlement = { id: string; from_member: string; to_member: string; amount_cents: number; note: string | null; created_at: string };

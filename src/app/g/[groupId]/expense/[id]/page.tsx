"use client";

import Link from "next/link";
import { use } from "react";
import { ExpenseForm } from "@/components/ExpenseForm";
import { useGroup } from "@/components/GroupProvider";

export default function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { expenses, splits, base } = useGroup();
  const expense = expenses.find((e) => e.id === id);
  if (!expense) {
    return (
      <div className="p-8 text-center text-stone-500">
        Expense not found. <Link href={base} className="text-brand underline">Back</Link>
      </div>
    );
  }
  return <ExpenseForm key={expense.id} expense={expense} existingSplits={splits.filter((s) => s.expense_id === id)} />;
}

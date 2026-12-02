"use client";

import Link from "next/link";
import { use } from "react";
import { TripGate } from "@/components/TripGate";
import { ExpenseForm } from "@/components/ExpenseForm";
import { useTrip } from "@/components/TripProvider";

export default function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <TripGate>
      <Edit id={id} />
    </TripGate>
  );
}

function Edit({ id }: { id: string }) {
  const { expenses, splits } = useTrip();
  const expense = expenses.find((e) => e.id === id);
  if (!expense) {
    return (
      <div className="p-8 text-center text-stone-500">
        Expense not found. <Link href="/" className="text-brand underline">Back</Link>
      </div>
    );
  }
  return <ExpenseForm key={expense.id} expense={expense} existingSplits={splits.filter((s) => s.expense_id === id)} />;
}

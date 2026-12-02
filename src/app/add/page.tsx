"use client";

import { TripGate } from "@/components/TripGate";
import { ExpenseForm } from "@/components/ExpenseForm";

export default function AddPage() {
  return (
    <TripGate>
      <ExpenseForm />
    </TripGate>
  );
}

"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Expense, ExpenseSplit, Member, Settlement } from "@/lib/types";

type Status = "loading" | "ready" | "not-member" | "signed-out" | "error";

type TripState = {
  status: Status;
  error: string | null;
  email: string | null;
  me: Member | null;
  members: Member[];
  expenses: Expense[];
  splits: ExpenseSplit[];
  settlements: Settlement[];
  reload: () => Promise<void>;
  memberById: (id: string) => Member | undefined;
};

const TripContext = createContext<TripState | null>(null);

export function TripProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [splits, setSplits] = useState<ExpenseSplit[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);

  const reload = useCallback(async () => {
    // Created lazily (in the browser only) so builds/prerenders never need the Supabase env vars.
    let supabase: ReturnType<typeof createClient>;
    try {
      supabase = createClient();
    } catch (e) {
      setError((e as Error).message);
      setStatus("error");
      return;
    }
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;
    if (!user) {
      setStatus("signed-out");
      return;
    }
    setEmail(user.email ?? null);

    const name = (user.user_metadata?.name as string | undefined) ?? "";
    const { data: isMember, error: joinErr } = await supabase.rpc("join_if_first", { display_name: name });
    if (joinErr) {
      setError(joinErr.message);
      setStatus("error");
      return;
    }
    if (!isMember) {
      setStatus("not-member");
      return;
    }

    const [m, e, s, st] = await Promise.all([
      supabase.from("members").select("*").order("created_at"),
      supabase.from("expenses").select("*").order("spent_on", { ascending: false }).order("created_at", { ascending: false }),
      supabase.from("expense_splits").select("*"),
      supabase.from("settlements").select("*").order("created_at", { ascending: false }),
    ]);
    const err = m.error ?? e.error ?? s.error ?? st.error;
    if (err) {
      setError(err.message);
      setStatus("error");
      return;
    }
    setMembers(m.data as Member[]);
    setExpenses(e.data as Expense[]);
    setSplits(s.data as ExpenseSplit[]);
    setSettlements(st.data as Settlement[]);
    setError(null);
    setStatus("ready");
  }, []);

  useEffect(() => {
    reload();
    // Keep everyone in sync: refresh when the tab regains focus.
    const onFocus = () => reload();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [reload]);

  const me = useMemo(
    () => members.find((m) => m.email.toLowerCase() === (email ?? "").toLowerCase()) ?? null,
    [members, email],
  );
  const memberById = useCallback((id: string) => members.find((m) => m.id === id), [members]);

  return (
    <TripContext.Provider
      value={{ status, error, email, me, members, expenses, splits, settlements, reload, memberById }}
    >
      {children}
    </TripContext.Provider>
  );
}

export function useTrip() {
  const ctx = useContext(TripContext);
  if (!ctx) throw new Error("useTrip must be used inside TripProvider");
  return ctx;
}

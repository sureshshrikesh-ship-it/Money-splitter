"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { fmt } from "@/lib/money";
import type { Expense, ExpenseSplit, Group, Member, Settlement } from "@/lib/types";

type Status = "loading" | "ready" | "not-member" | "signed-out" | "error";

type GroupState = {
  status: Status;
  error: string | null;
  email: string | null;
  group: Group | null;
  /** URL prefix for this group's pages, e.g. /g/<id> */
  base: string;
  me: Member | null;
  members: Member[];
  expenses: Expense[];
  splits: ExpenseSplit[];
  settlements: Settlement[];
  reload: () => Promise<void>;
  memberById: (id: string) => Member | undefined;
  /** Format cents in the group's currency. */
  money: (cents: number) => string;
};

const GroupContext = createContext<GroupState | null>(null);

export function GroupProvider({ groupId, children }: { groupId: string; children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [group, setGroup] = useState<Group | null>(null);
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
    setUserId(user.id);

    const [g, m, e, s, st] = await Promise.all([
      supabase.from("groups").select("*").eq("id", groupId).maybeSingle(),
      supabase.from("members").select("*").eq("group_id", groupId).order("created_at"),
      supabase
        .from("expenses")
        .select("*")
        .eq("group_id", groupId)
        .order("spent_on", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase.from("expense_splits").select("*").eq("group_id", groupId),
      supabase.from("settlements").select("*").eq("group_id", groupId).order("created_at", { ascending: false }),
    ]);
    const err = g.error ?? m.error ?? e.error ?? s.error ?? st.error;
    if (err) {
      // A malformed id in the URL is just "not found".
      if (err.code === "22P02") {
        setStatus("not-member");
        return;
      }
      setError(err.message);
      setStatus("error");
      return;
    }
    // Row-level security hides groups you're not in, so "no row" means "not a member".
    if (!g.data) {
      setStatus("not-member");
      return;
    }
    setGroup(g.data as Group);
    setMembers(m.data as Member[]);
    setExpenses(e.data as Expense[]);
    setSplits(s.data as ExpenseSplit[]);
    setSettlements(st.data as Settlement[]);
    setError(null);
    setStatus("ready");
    try {
      localStorage.setItem("lastGroup", groupId);
    } catch {}
  }, [groupId]);

  useEffect(() => {
    reload();
    // Keep everyone in sync: refresh when the tab regains focus.
    const onFocus = () => reload();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [reload]);

  const me = useMemo(() => members.find((m) => m.user_id === userId) ?? null, [members, userId]);
  const memberById = useCallback((id: string) => members.find((m) => m.id === id), [members]);
  const currency = group?.currency ?? "EUR";
  const money = useCallback((cents: number) => fmt(cents, currency), [currency]);

  return (
    <GroupContext.Provider
      value={{
        status,
        error,
        email,
        group,
        base: `/g/${groupId}`,
        me,
        members,
        expenses,
        splits,
        settlements,
        reload,
        memberById,
        money,
      }}
    >
      {children}
    </GroupContext.Provider>
  );
}

export function useGroup() {
  const ctx = useContext(GroupContext);
  if (!ctx) throw new Error("useGroup must be used inside GroupProvider");
  return ctx;
}

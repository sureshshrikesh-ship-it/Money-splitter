"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { safeNext } from "@/lib/next";

export default function LoginPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "info"; text: string } | null>(null);
  const [next, setNext] = useState("/");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setNext(safeNext(q.get("next")));
    if (q.get("mode") === "signup") setMode("signup");
    if (q.get("error") === "link") setMsg({ kind: "error", text: "That sign-in link didn't work. Try signing in again." });
  }, []);
  const invited = next.startsWith("/join/");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const supabase = createClient();
    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) {
        setMsg({ kind: "error", text: error.message });
        setBusy(false);
        return;
      }
      window.location.href = next;
    } else {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { name: name.trim() }, emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
      });
      if (error) {
        setMsg({ kind: "error", text: error.message });
        setBusy(false);
        return;
      }
      if (data.session) {
        window.location.href = next;
      } else {
        setMsg({ kind: "info", text: "Check your email and tap the link to confirm your account. It brings you straight back here." });
        setMode("signin");
        setBusy(false);
      }
    }
  }

  return (
    <main className="flex min-h-dvh flex-col justify-center px-6 py-10">
      <div className="text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-brand text-2xl font-bold text-white">
          €÷
        </div>
        <h1 className="mt-4 text-2xl font-bold">Splitter</h1>
        <p className="mt-1 text-stone-500">
          {invited ? "Sign in or create an account to join the group." : "Split costs with friends. Settle up at the end."}
        </p>
      </div>

      <form onSubmit={submit} className="mt-8 space-y-3">
        {mode === "signup" && (
          <input
            className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3 outline-none focus:border-brand"
            placeholder="Your first name"
            autoComplete="given-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        )}
        <input
          className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3 outline-none focus:border-brand"
          type="email"
          placeholder="Email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <input
          className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3 outline-none focus:border-brand"
          type="password"
          placeholder="Password (6+ characters)"
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {msg && (
          <p className={`rounded-lg px-3 py-2 text-sm ${msg.kind === "error" ? "bg-red-50 text-red-700" : "bg-blue-50 text-blue-800"}`}>
            {msg.text}
          </p>
        )}
        <button
          disabled={busy}
          className="w-full rounded-xl bg-brand py-3 font-semibold text-white active:bg-brand-dark disabled:opacity-60"
        >
          {busy ? "…" : mode === "signin" ? "Sign in" : "Create account"}
        </button>
      </form>

      <button
        onClick={() => {
          setMode(mode === "signin" ? "signup" : "signin");
          setMsg(null);
        }}
        className="mt-4 text-center text-sm text-stone-600"
      >
        {mode === "signin" ? "First time? Create an account" : "Already have an account? Sign in"}
      </button>
    </main>
  );
}

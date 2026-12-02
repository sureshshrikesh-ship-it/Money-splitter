import type { Member } from "@/lib/types";

const COLORS = ["bg-orange-100", "bg-sky-100", "bg-emerald-100", "bg-violet-100", "bg-amber-100", "bg-rose-100"];

export function Avatar({ member, size = "md", index = 0 }: { member?: Member; size?: "sm" | "md" | "lg"; index?: number }) {
  const s = size === "sm" ? "h-7 w-7 text-sm" : size === "lg" ? "h-12 w-12 text-2xl" : "h-9 w-9 text-lg";
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full ${COLORS[index % COLORS.length]} ${s}`}>
      {member?.emoji ?? "🙂"}
    </span>
  );
}

export function firstName(m?: Member, meId?: string) {
  if (!m) return "Someone";
  if (m.id === meId) return "You";
  return m.name.split(" ")[0];
}

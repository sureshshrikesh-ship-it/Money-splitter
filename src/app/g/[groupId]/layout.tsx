"use client";

import { use } from "react";
import { GroupProvider } from "@/components/GroupProvider";
import { GroupGate } from "@/components/GroupGate";

export default function GroupLayout({ children, params }: { children: React.ReactNode; params: Promise<{ groupId: string }> }) {
  const { groupId } = use(params);
  return (
    <GroupProvider groupId={groupId}>
      <GroupGate>{children}</GroupGate>
    </GroupProvider>
  );
}

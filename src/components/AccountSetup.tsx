"use client";

import { useSession } from "next-auth/react";
import NameUpdateDialog from "@/components/NameUpdateDialog";

export default function AccountSetup() {
    const { data: session, update } = useSession();
    const user = session?.user;
    if (!user || user.isNameSet) return null;
    return <NameUpdateDialog key={user.id} initialRole={user.role} onSave={async () => { await update(); }} />;
}

"use client";

import { useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { usePathname } from "@/i18n/navigation";
import { activityPage } from "@/lib/studentActivity";
import { recordStudentActivity } from "@/lib/recordStudentActivity";
import { isClubPlayer } from "@/lib/accountRoles";

export default function StudentActivityTracker() {
    const path = usePathname();
    const { data, status } = useSession();
    const user = data?.user;
    const last = useRef<string | null>(null);
    useEffect(() => {
        if (status === "loading") return;
        const visit = user?.id && isClubPlayer(user.role) && path ? JSON.stringify([user.id, path]) : null;
        if (visit === last.current) return;
        last.current = visit;
        if (visit && activityPage(path)) recordStudentActivity({ path });
    }, [path, status, user?.id, user?.role]);
    return null;
}

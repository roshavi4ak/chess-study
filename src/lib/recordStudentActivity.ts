"use client";

import type { StudentAction } from "./studentActivity";

export function recordStudentActivity(event: { path: string } | { action: StudentAction; subject: string }) {
    if (typeof globalThis.crypto?.randomUUID !== "function") return;
    const body = JSON.stringify({ ...event, id: crypto.randomUUID() });
    const send = () => fetch("/api/student-activity", {
        method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true,
    });
    // Retrying with the same id keeps the event count stable if a response gets lost.
    void send().catch(() => null).then(response => {
        if (!response || response.status >= 500) return send();
    }).catch(() => undefined);
}

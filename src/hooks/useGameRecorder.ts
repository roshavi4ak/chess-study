"use client";

import { useCallback, useRef, useState } from "react";
import type { RecordedGameSnapshot } from "@/lib/gameRecording";

async function sendSnapshot(snapshot: RecordedGameSnapshot) {
    const body = JSON.stringify(snapshot);
    return fetch("/api/game-records", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body, keepalive: body.length < 60_000,
    });
}

export function useGameRecorder() {
    const latest = useRef<RecordedGameSnapshot>(null);
    const [failed, setFailed] = useState<RecordedGameSnapshot | null>(null);

    const record = useCallback((snapshot: RecordedGameSnapshot) => {
        latest.current = snapshot;
        setFailed(null);
        void sendSnapshot(snapshot).catch(() => null).then(async response => {
            if ((!response || response.status >= 500) && latest.current === snapshot) {
                response = await sendSnapshot(snapshot).catch(() => null);
            }
            if (!response?.ok && latest.current === snapshot) setFailed(snapshot);
        });
    }, []);

    return { record, gameSaveFailed: !!failed, retryGameSave: () => { if (failed) record(failed); } };
}

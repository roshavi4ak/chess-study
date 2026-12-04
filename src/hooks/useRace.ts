"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RaceView } from "@/lib/raceState";

const POLL_MS = 1000;

// Polls a race about once a second. `now()` is the server's clock, so countdowns agree on every device.
export function useRace(code: string) {
    const [view, setView] = useState<RaceView | null>(null);
    const [missing, setMissing] = useState(false);
    const [, setTick] = useState(0);
    const offset = useRef(0);
    const previous = useRef<RaceView | null>(null);
    const inFlight = useRef(false);

    const refresh = useCallback(async () => {
        if (inFlight.current) return;
        inFlight.current = true;
        try {
            const last = previous.current;
            const cached = last?.code === code ? last.contest?.activities : null;
            const query = cached && last ? `?${new URLSearchParams({ deck: last.id, since: last.serverNow })}` : "";
            const response = await fetch(`/api/race/${encodeURIComponent(code)}${query}`, { cache: "no-store" });
            if (response.status === 404) {
                setMissing(true);
                return;
            }
            if (!response.ok) return;
            const data = (await response.json()) as RaceView;
            const changes = data.contest?.activityUpdates;
            if (data.id === last?.id && data.contest && cached && changes) {
                const tasks = changes.length ? [...cached] : cached;
                for (const { index, view } of changes) if (tasks[index] && view.revision >= tasks[index].revision) tasks[index] = view;
                data.contest.activities = tasks;
            }
            offset.current = new Date(data.serverNow).getTime() - Date.now();
            previous.current = data;
            setView(data);
        } catch {
            // A missed poll is fine; the next one catches up.
        } finally {
            inFlight.current = false;
        }
    }, [code]);

    useEffect(() => {
        const first = setTimeout(() => void refresh(), 0);
        const poll = setInterval(() => void refresh(), POLL_MS);
        // Re-render a few times a second so clocks move smoothly between polls.
        const tick = setInterval(() => setTick(value => value + 1), 250);
        return () => {
            clearTimeout(first);
            clearInterval(poll);
            clearInterval(tick);
        };
    }, [refresh]);

    // Server time, used for countdowns and the race clock.
    const now = () => Date.now() + offset.current;
    return { view, missing, refresh, now };
}

export function secondsUntil(iso: string | null, now: number) {
    return iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - now) / 1000)) : 0;
}

export const LEAGUE_TIERS = ["WOOD", "STONE", "BRONZE", "SILVER", "GOLD", "DIAMOND"] as const;
export type LeagueTierName = (typeof LEAGUE_TIERS)[number];

export const FIRST_LEAGUE_MONTH = "2026-12-01";
export const MIN_GROUP_SIZE = 4;
export const PROMOTE = 2;
export const MIN_PRACTICE_DAYS = 10;
export const MIN_PRACTICE_WEEKS = 4;

export const leagueMonthStart = (day: string) => `${day.slice(0, 7)}-01`;

export function nextLeagueMonth(monthStart: string) {
    const date = new Date(`${monthStart}T12:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() + 1);
    return date.toISOString().slice(0, 10);
}

export const nextTier = (tier: LeagueTierName): LeagueTierName =>
    LEAGUE_TIERS[Math.min(LEAGUE_TIERS.indexOf(tier) + 1, LEAGUE_TIERS.length - 1)];

interface LeagueMember {
    id: string;
    tier: LeagueTierName;
}

// Keep consecutive tiers together until both sides of a split have enough participants.
export function formGroups<T extends LeagueMember>(members: T[]) {
    const groups: { tier: LeagueTierName; members: T[] }[] = [];
    const sorted = [...members].sort((a, b) => LEAGUE_TIERS.indexOf(a.tier) - LEAGUE_TIERS.indexOf(b.tier) || a.id.localeCompare(b.id));
    let start = 0;
    for (let end = MIN_GROUP_SIZE; end <= sorted.length - MIN_GROUP_SIZE; end++) {
        if (end - start < MIN_GROUP_SIZE || sorted[end - 1].tier === sorted[end].tier) continue;
        groups.push({ tier: sorted[start].tier, members: sorted.slice(start, end) });
        start = end;
    }
    if (start < sorted.length) groups.push({ tier: sorted[start].tier, members: sorted.slice(start) });
    return groups;
}

interface LeagueResult extends LeagueMember {
    points: number;
    practiceDays: number;
    practiceWeeks: number;
}

function compareResults(a: LeagueResult, b: LeagueResult) {
    return b.points - a.points || b.practiceDays - a.practiceDays;
}

export function rankGroup<T extends LeagueResult>(members: T[], tier: LeagueTierName) {
    const ranked = [...members].sort((a, b) => compareResults(a, b) || a.id.localeCompare(b.id));
    // A student who already holds a higher tier waits for a group at that tier before advancing again.
    const eligible = ranked.filter(member => member.tier === tier && nextTier(tier) !== tier
        && member.practiceDays >= MIN_PRACTICE_DAYS && member.practiceWeeks >= MIN_PRACTICE_WEEKS);
    const promoted = new Set(eligible.slice(0, PROMOTE)
        .filter(member => !eligible[PROMOTE] || compareResults(member, eligible[PROMOTE]) !== 0)
        .map(member => member.id));
    let rank = 0;
    return ranked.map((member, index) => {
        if (index === 0 || compareResults(member, ranked[index - 1]) !== 0) rank = index + 1;
        return { ...member, rank, promotes: promoted.has(member.id) };
    });
}

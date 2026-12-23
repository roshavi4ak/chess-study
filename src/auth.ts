import NextAuth from "next-auth"
import { PrismaAdapter } from "@auth/prisma-adapter"
import type { Adapter } from "next-auth/adapters"
import type { OAuthConfig } from "next-auth/providers"
import { prisma } from "./lib/db"
import { AVATARS } from "./lib/avatars";
import { activeClubId } from "./lib/clubScope";
import { PARENTS_CLUB_ID } from "./lib/accountRoles";
import { startingPuzzleRating } from "./lib/puzzleDifficulty";
const NEXTAUTH_URL = process.env.NEXTAUTH_URL;
const NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET;
const LICHESS_CLIENT_ID = process.env.LICHESS_CLIENT_ID || "chess-study-app";

interface LichessProfile {
    id: string;
    username: string;
    email?: string;
    perfs?: Partial<Record<"puzzle" | "bullet" | "blitz" | "rapid" | "classical" | "correspondence", { rating: number; games?: number; prov?: boolean }>>;
}

if (!NEXTAUTH_SECRET) {
    console.error('[Auth] ERROR: NEXTAUTH_SECRET or AUTH_SECRET environment variable is not set');
}

if (!NEXTAUTH_URL) {
    console.error('[Auth] ERROR: NEXTAUTH_URL environment variable is not set');
}

console.log('[Auth] Configuration:', {
    hasSecret: !!NEXTAUTH_SECRET,
    nextAuthUrl: NEXTAUTH_URL,
    lichessClientId: LICHESS_CLIENT_ID,
    nodeEnv: process.env.NODE_ENV
});

const lichessProvider: OAuthConfig<LichessProfile> = {
    id: "lichess",
    name: "Lichess",
    type: "oauth",
    clientId: LICHESS_CLIENT_ID,
    authorization: {
        url: "https://lichess.org/oauth",
        params: {
            scope: "preference:read email:read challenge:write bot:play board:play",
        },
    },
    token: {
        url: `${NEXTAUTH_URL}/api/lichess-token`,
    },
    userinfo: "https://lichess.org/api/account",

    profile(profile: LichessProfile) {
        const randomAvatar = AVATARS[Math.floor(Math.random() * AVATARS.length)];
        return {
            id: profile.id,
            name: profile.username,
            email: profile.email,
            image: `/img/avatars/${randomAvatar}`,
            role: "STUDENT",
            lichessId: profile.id,
            isNameSet: false,
            ratingPuzzle: startingPuzzleRating(profile.perfs?.puzzle),
            ratingBullet: profile.perfs?.bullet?.rating,
            ratingBlitz: profile.perfs?.blitz?.rating,
            ratingRapid: profile.perfs?.rapid?.rating,
            ratingClassical: profile.perfs?.classical?.rating,
            ratingCorrespondence: profile.perfs?.correspondence?.rating,
        };
    },
    checks: ["pkce"],
};

const adapter = PrismaAdapter(prisma) as Adapter;

export const { handlers, auth, signIn, signOut } = NextAuth({
    adapter: {
        ...adapter,
        async linkAccount(account) {
            const user = await prisma.user.findUniqueOrThrow({
                where: { id: account.userId }, select: { lichessId: true },
            });
            if (account.provider !== "lichess" || account.providerAccountId !== user.lichessId) {
                throw new Error("The Lichess account does not match the signed-in user");
            }
            await adapter.linkAccount!(account);
        },
    },
    providers: [lichessProvider],
    secret: NEXTAUTH_SECRET,
    trustHost: true, // Critical for production with proxy/hosting environment
    basePath: '/api/auth',
    events: {
        // Auth.js links accounts once. Repeat sign-ins can issue a new token.
        async signIn({ user, account }) {
            if (!user.id || account?.provider !== "lichess" || !account.access_token) return;
            await prisma.account.updateMany({
                where: {
                    userId: user.id,
                    provider: "lichess",
                    providerAccountId: account.providerAccountId,
                },
                data: {
                    access_token: account.access_token,
                    expires_at: account.expires_at ?? null,
                    scope: account.scope ?? null,
                },
            });
        },
    },
    callbacks: {
        async session({ session, user }) {
            if (session.user && user) {
                session.user.id = user.id;
                session.user.role = user.role || "STUDENT";
                const memberships = await prisma.clubMembership.findMany({
                    where: { userId: user.id, clubId: user.role === "PARENT" ? PARENTS_CLUB_ID : { not: PARENTS_CLUB_ID } },
                    select: { chessnutEnabled: true, club: { select: { id: true, name: true } } },
                    orderBy: { club: { name: "asc" } },
                });
                session.user.clubs = memberships.map(membership => membership.club);
                session.user.clubId = activeClubId(user.clubId, session.user.clubs);
                session.user.chessnutEnabled = user.role === "PARENT" || memberships.some(m => m.club.id === session.user.clubId && m.chessnutEnabled);
                session.user.lichessId = user.lichessId || null;
                session.user.ratingPuzzle = user.ratingPuzzle || null;
                session.user.isNameSet = user.isNameSet || false;
                session.user.teacherRequested = user.teacherRequested || false;
            }
            return session;
        }
    }
})

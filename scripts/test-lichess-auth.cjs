/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Node regression test. */
const assert = require("node:assert/strict");
const ts = require("typescript");
require.extensions[".ts"] = (mod, file) => mod._compile(ts.transpileModule(
    require("node:fs").readFileSync(file, "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }
).outputText, file);
const { createLichessAIChallenge, streamLichessEvents } = require("../src/lib/lichessService.ts");

async function test() {
    // Load the real OAuth event with a stub adapter and an existing account.
    const writes = [];
    const links = [];
    const membershipQueries = [];
    const signedInUser = { id: "local", role: "PARENT", lichessId: "player" };
    const auth = new (require("node:module"))("auth");
    auth.require = name => ({
        "next-auth": { default: config => { auth.config = config; return { auth: async () => ({ user: signedInUser }) }; } },
        "@auth/prisma-adapter": { PrismaAdapter: () => ({
            linkAccount: async account => links.push(account),
        }) },
        "./lib/db": { prisma: {
            account: { updateMany: query => writes.push(query) },
            user: { findUniqueOrThrow: async () => signedInUser },
            clubMembership: { findMany: async query => {
                membershipQueries.push(query);
                return [{ club: { id: "system-parents", name: "Parents" } }];
            } },
        } },
        "./lib/avatars": { AVATARS: ["avatar.webp"] },
        "./lib/clubScope": { activeClubId: (preferred, clubs) => clubs.find(club => club.id === preferred)?.id ?? clubs[0]?.id ?? null },
        "./lib/accountRoles": { PARENTS_CLUB_ID: "system-parents" },
        "./lib/puzzleDifficulty": require("../src/lib/puzzleDifficulty.ts"),
    })[name];
    process.env.NEXTAUTH_SECRET = "test";
    process.env.NEXTAUTH_URL = "http://localhost";
    require.extensions[".ts"](auth, require.resolve("../src/auth.ts"));
    const user = { id: "local" };
    const account = { provider: "lichess", providerAccountId: "player" };
    await auth.config.events.signIn({ user, account });
    assert.equal(writes.length, 0);
    await auth.config.events.signIn({ user, account: { ...account, access_token: "fresh" } });
    assert.deepEqual(writes[0].where, { userId: user.id, ...account });
    assert.equal(writes[0].data.access_token, "fresh");

    const [regularProvider] = auth.config.providers;
    const profile = { id: "player", username: "Player" };
    assert.equal(regularProvider.profile(profile).role, "STUDENT");
    const signUpRating = puzzle => regularProvider.profile({ ...profile, perfs: { puzzle } }).ratingPuzzle;
    assert.equal(signUpRating(undefined), 800);
    assert.equal(signUpRating({ games: 0, rating: 1500, rd: 500, prov: true }), 800, "a brand-new Lichess account says nothing about the child");
    assert.equal(signUpRating({ games: 12, rating: 640, prov: true }), 640, "a low provisional rating stays low");
    assert.equal(signUpRating({ games: 420, rating: 1735 }), 1735, "an experienced child keeps their rating");
    await auth.config.adapter.linkAccount({ ...account, userId: user.id });
    assert.deepEqual(links[0], { ...account, userId: user.id });
    await assert.rejects(auth.config.adapter.linkAccount({ ...account, providerAccountId: "someone-else" }), /does not match/);
    const parentSession = await auth.config.callbacks.session({ session: { user: {} }, user: { ...signedInUser, clubId: "school" } });
    assert.equal(parentSession.user.role, "PARENT");
    assert.equal(parentSession.user.clubId, "system-parents");
    assert.deepEqual(membershipQueries[0].where, { userId: user.id, clubId: "system-parents" });

    global.fetch = async () => new Response("", { status: 401 });
    let unauthorized = false;
    const result = await createLichessAIChallenge("rejected", 3, () => { unauthorized = true; });
    assert.equal(result, null);
    assert.equal(unauthorized, true);
    const status = await new Promise(resolve => {
        streamLichessEvents("rejected", assert.fail, (_, code) => resolve(code));
    });
    assert.equal(status, 401);
    global.fetch = async (_, options) => {
        assert.equal(options.headers.Authorization, "Bearer fresh");
        return Response.json({ id: "game1234" });
    };
    assert.equal(await createLichessAIChallenge("fresh"), "game1234");
}
test();

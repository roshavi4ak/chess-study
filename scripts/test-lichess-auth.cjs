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
    const auth = new (require("node:module"))("auth");
    auth.require = name => ({
        "next-auth": { default: config => { auth.config = config; return {}; } },
        "@auth/prisma-adapter": { PrismaAdapter: () => ({}) },
        "./lib/db": { prisma: { account: { updateMany: query => writes.push(query) } } },
        "./lib/avatars": {},
        "./lib/clubScope": {},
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

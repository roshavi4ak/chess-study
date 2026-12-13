/* eslint-disable @typescript-eslint/no-require-imports -- Run access checks directly with Node. */
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { sourceLoader } = require("./test-support/chessnut.cjs");

function setup() {
    const rows = [];
    let coach = null;
    const prisma = {
        logicalChessUnlock: {
            findMany: async ({ where }) => rows.filter(row => where.clubId.in.includes(row.clubId)),
            createMany: async ({ data, skipDuplicates }) => {
                assert.equal(skipDuplicates, true);
                if (!rows.some(row => row.clubId === data.clubId && row.gameId === data.gameId)) rows.push(data);
            },
            deleteMany: async ({ where }) => {
                const i = rows.findIndex(row => row.clubId === where.clubId && row.gameId === where.gameId);
                if (i >= 0) rows.splice(i, 1);
            },
        },
    };
    const load = sourceLoader({
        "@/lib/db": { prisma },
        "@/lib/clubAccess": { getCoachContext: async () => coach },
        "next/cache": { revalidatePath: () => {} },
    });
    const { visibleLogicalChessLessons } = load("src/lib/logicalChessAccess.ts");
    const { setLogicalChessUnlock } = load("src/app/actions/logicalChess.ts");
    return {
        setCoach: clubId => { coach = { coachId: "coach", clubId }; },
        setLogicalChessUnlock,
        visibleIds: async viewer => (await visibleLogicalChessLessons(viewer)).map(({ id }) => id),
    };
}

const first = "von-scheve-teichmann";
const second = "liubarski-soultanbeieff";
const third = "colle-delvaux";
const fourth = "blackburne-blanchard";
const student = (...clubIds) => ({ role: "STUDENT", clubId: clubIds[0] ?? null, clubIds });

test("coaches can preview all games and only club releases are visible to students", async () => {
    const { setCoach, setLogicalChessUnlock, visibleIds } = setup();
    assert.deepEqual(await visibleIds(null), []);
    assert.deepEqual(await visibleIds(student()), []);
    assert.deepEqual(await visibleIds(student("alpha")), []);
    assert.deepEqual(await visibleIds({ role: "COACH", clubIds: [] }), [
        first, second, third, fourth,
        "ruger-gebhard", "zeissl-walthoffen", "spielmann-wahle", "przepiorka-prokes",
        "znosko-borovsky-mackenzie", "tarrasch-eckart", "flohr-pitschak", "pitschak-flohr",
    ]);

    setCoach("alpha");
    assert.equal(await setLogicalChessUnlock("alpha", first, true), true);
    assert.equal(await setLogicalChessUnlock("alpha", first, true), true);
    assert.deepEqual(await visibleIds(student("alpha")), [first]);
    assert.deepEqual(await visibleIds(student("beta")), []);
    assert.deepEqual(await visibleIds(student()), []);
    assert.deepEqual(await visibleIds(student("beta", "alpha")), [first]);

    setCoach("beta");
    await setLogicalChessUnlock("beta", second, true);
    assert.deepEqual(await visibleIds(student("alpha", "beta")), [first, second]);

    setCoach("alpha");
    assert.equal(await setLogicalChessUnlock("alpha", first, false), true);
    assert.equal(await setLogicalChessUnlock("alpha", first, false), true);
    assert.deepEqual(await visibleIds(student("alpha")), []);
    assert.deepEqual(await visibleIds(student("beta", "alpha")), [second]);
    assert.equal(await setLogicalChessUnlock("alpha", third, true), true);
    assert.deepEqual(await visibleIds(student("alpha")), [third]);
    assert.deepEqual(await visibleIds(student("beta")), [second]);
});

test("students, stale club controls, and invalid lesson identifiers cannot change releases", async () => {
    const { setCoach, setLogicalChessUnlock, visibleIds } = setup();
    assert.equal(await setLogicalChessUnlock("alpha", first, true), false);

    setCoach("beta");
    assert.equal(await setLogicalChessUnlock("alpha", first, true), false);
    assert.equal(await setLogicalChessUnlock("beta", "missing-game", true), false);
    assert.equal(await setLogicalChessUnlock("beta", first, "false"), false);
    assert.deepEqual(await visibleIds(student("alpha", "beta")), []);
});


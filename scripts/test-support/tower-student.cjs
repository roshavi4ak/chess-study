/* eslint-disable @typescript-eslint/no-require-imports -- A simulated student who climbs the monster tower with the real rules. */
const { Chess } = require('chess.js');

// Small repeatable random numbers.
const dice = seed => () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

// Plays one whole climb. `skill` is the chance to do a step right, `seconds` how long one move takes.
function climb(rules, kit, { level, skill = 1, seconds = 4, seed = 1, morePuzzles, onState = () => {}, limit = 6000, first = [] }) {
    const { towerReducer, newClimb, nextRooms, solution, targets, weakTo, taskSeconds, trickOf, TASK_TYPES, STREAK_MAX, offers, openingCards } = rules;
    const random = dice(seed), pick = list => list[Math.floor(random() * list.length)], good = () => random() < skill;
    let state = newClimb(level, kit), clock = 0;
    const log = { steps: 0, seconds: 0, ratings: [], kinds: [], screens: new Set(), sounds: new Set(), says: new Set(), notes: new Set(), saves: [], tasks: {}, monsters: [], falls: 0 };
    const send = action => {
        const before = state;
        state = towerReducer(state, action);
        log.steps++;
        if (state !== before) {
            log.screens.add(state.screen);
            log.says.add(state.say.key);
            if (state.cue) log.sounds.add(state.cue);
            if (state.task?.note) log.notes.add(state.task.note.key);
            const puzzle = state.task?.puzzle;
            if (puzzle && before.task?.puzzle !== puzzle) { log.ratings.push(puzzle.rating); log.kinds.push(puzzle.kind); }
            if (state.foe && !before.foe) log.monsters.push(state.foe.kind);
            const save = rules.saveOf(state);
            if (save) log.saves.push(save);
            if (state.kit.puzzles.length < 6 && morePuzzles) state = towerReducer(state, { type: 'puzzles', puzzles: morePuzzles(level, state.kit.puzzles.at(-1)?.rating ?? state.lastRating) });
            onState(state, action, before);
        }
        return state !== before;
    };
    const wait = seconds_ => { for (let n = 0; n < seconds_ && state.task && !state.next; n++) { send({ type: 'tick' }); clock++; } };
    while (state.screen !== 'win' && log.steps < limit) {
        if (state.next) { clock += state.next.ms / 1000; send(state.next.action); continue; }
        const { task, screen } = state;
        if (screen === 'map') { send({ type: 'enter', room: pick(nextRooms(state.room)) }); continue; }
        if (screen === 'fight' && !task) {
            const ready = TASK_TYPES.filter(type => type !== state.rests), weak = ready.filter(type => weakTo(state.foe, type));
            const type = first.length && ready.includes(first[0]) ? first.shift() : state.hearts < 5 && ready.includes('find') && random() < 0.5 ? 'find' : weak.length && random() < 0.6 ? pick(weak) : pick(ready);
            log.tasks[type] = (log.tasks[type] ?? 0) + 1;
            if (!send({ type: 'play', task: type })) throw new Error(`The card ${type} does nothing`);
            if (!state.task) throw new Error(`No task for ${type}: ${state.say.key}`);
            const wanted = taskSeconds(level, type, trickOf(level, state.foe.kind));
            if (state.task.limit !== wanted) throw new Error(`Wrong clock for ${type}`);
            continue;
        }
        if (task) {
            if (task.done) {
                if (task.type === 'streak') send(task.count < STREAK_MAX && good() && random() < 0.7 ? { type: 'another' } : { type: 'cash' });
                else if (task.study) send(state.book.phase === 'good' && state.book.line < 2 ? { type: 'nextLine' } : { type: 'leaveBook' });
                else throw new Error(`A finished ${task.type} waits for nothing`);
                continue;
            }
            if (task.waits) send({ type: 'touch' });
            wait(Math.round(seconds * (0.5 + random())));
            if (state.task !== task && (state.next || !state.task || state.task.done)) continue;
            const now = state.task;
            if (!now || now.done || state.next) continue;
            if (now.type === 'quiz') {
                if (now.picked !== null) { send({ type: 'nextAsk' }); continue; }
                const ask = now.asks[now.step];
                send({ type: 'answer', choice: good() ? ask.correct : (ask.correct + 1) % ask.choices.length });
                continue;
            }
            const best = solution(now);
            if (now.type === 'find') { send({ type: 'square', square: good() ? best.to : best.to === 'a1' ? 'h8' : 'a1' }); continue; }
            // After a wrong capture a solo puzzle can be lost, but not over: the student finds out by playing on.
            if (!best.from && now.type !== 'solo') throw new Error(`No solution in ${now.type}`);
            if (best.from && !targets(now, best.from).includes(best.to)) throw new Error(`The solution ${best.from}${best.to} is not allowed in ${now.type}`);
            if (best.from && good()) { send({ type: 'move', from: best.from, to: best.to }); continue; }
            if (random() < 0.4 && send({ type: 'hint' })) continue;
            const men = now.type === 'solo' ? now.men.map(man => man.square) : new Chess(now.fen).moves({ verbose: true }).map(move => move.from);
            const others = [...new Set(men)].flatMap(from => targets(now, from).map(to => ({ from, to }))).filter(move => move.from !== best.from || move.to !== best.to);
            send({ type: 'move', ...(others.length ? pick(others) : best) });
            continue;
        }
        if (screen === 'book') { if (state.book.phase === 'pick') send({ type: 'openBook', opening: pick(openingCards(level)).opening }); else throw new Error('The book is stuck'); continue; }
        if (screen === 'owl') {
            const riddle = state.kit.riddles[0];
            send(state.owl.picked === null ? { type: 'reply', choice: good() ? riddle.correct : (riddle.correct + 1) % riddle.options.length } : { type: 'nextRiddle' });
            continue;
        }
        if (screen === 'prize') { const friends = offers(state); send(friends.length ? { type: 'invite', helper: pick(friends) } : { type: 'takeHearts' }); continue; }
        if (screen === 'fire') { send({ type: state.hearts < 7 ? 'rest' : 'train' }); continue; }
        if (screen === 'chest') { send({ type: 'toMap' }); continue; }
        if (screen === 'above') { send({ type: 'climb' }); continue; }
        if (screen === 'tired') { log.falls++; send({ type: 'retry' }); if (!state.kit.puzzles.length && morePuzzles) send({ type: 'puzzles', puzzles: morePuzzles(level, state.lastRating) }); continue; }
        throw new Error(`Nothing to do on ${screen}`);
    }
    log.seconds = clock;
    return { state, log, won: state.screen === 'win' };
}

module.exports = { climb, dice };

/* eslint-disable @typescript-eslint/no-require-imports -- Offline Node data generation. */
// Rebuild with the local Lichess CC0 puzzle export. Opening names come from a pinned CC0 revision.
// https://database.lichess.org/#puzzles and https://github.com/lichess-org/chess-openings
const { Chess } = require('chess.js');
const { createHash } = require('node:crypto');
const { createReadStream, writeFileSync } = require('node:fs');
const { createInterface } = require('node:readline');
const { join } = require('node:path');

const levels = ['easy', 'medium', 'hard', 'very-hard', 'expert'];
const caps = { boardVision: 190, evaluation: 160, pawnStructure: 150, trades: 160, threat: 100, bestMove: 115,
    plan: 100, sacrifice: 70, rules: 85, endgames: 100, openings: 45 };
const value = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const names = { p: ['pawn', 'пешка'], n: ['knight', 'кон'], b: ['bishop', 'офицер'], r: ['rook', 'топ'], q: ['queen', 'дама'] };
const side = { w: ['White', 'белите'], b: ['Black', 'черните'] };
const goals = { plan: ['Which plan forces mate in {n}?', 'Кой план води до форсиран мат в {n}?'], bestMove: ['Which listed move forces mate in {n}?', 'Кой от предложените ходове води до мат в {n}?'], endgames: ['Which listed move forces mate in {n} in this endgame?', 'Кой от предложените ходове води до мат в {n} в този ендшпил?'] };
const text = value => [value, value];
// Answer options hide +/# so the notation itself never reveals which move checks or mates.
const plain = san => san.replace(/[+#]$/, '');
const opposite = color => color === 'w' ? 'b' : 'w';
const uci = move => move.from + move.to + (move.promotion || '');
const play = (game, move) => game.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
const band = rating => rating < 1250 ? 0 : rating < 1550 ? 1 : rating < 1850 ? 2 : rating < 2150 ? 3 : 4;
const positionKey = fen => fen.split(' ').slice(0, 4).join(' ');
const diagramKey = fen => fen.split(' ').slice(0, 2).join(' ');
const groups = Object.fromEntries(levels.map(level => [level, Object.fromEntries(Object.keys(caps).map(topic => [topic, []]))]));
const used = new Set();

function add(level, topic, game, prompt, right, wrong, explanation, moves) {
    const fen = game.fen();
    const key = positionKey(fen);
    const group = groups[levels[level]][topic];
    if (used.has(diagramKey(fen)) || group.length >= caps[topic]) return;
    const choices = [...new Map(wrong.filter(choice => choice[0] !== right[0] && choice[1] !== right[1]).map(choice => [choice[0], choice])).values()].slice(0, 3);
    if (choices.length !== 3 || new Set(choices.map(choice => choice[1])).size !== 3) return;
    const id = 'q-' + createHash('sha256').update(key).digest('hex').slice(0, 20);
    const correct = parseInt(id.slice(-2), 16) % 4;
    choices.splice(correct, 0, right);
    group.push({ id, topic, fen, prompt, choices, correct, explanation, ...(moves ? { moves } : {}) });
    used.add(diagramKey(fen));
}

function optionsForSide(color, delta) {
    if (delta === 0) return ['Neither side gains material', 'Никой не печели материал'];
    const winner = side[delta > 0 ? color : opposite(color)];
    const points = Math.abs(delta);
    return [`${winner[0]} gains ${points} ${points === 1 ? 'point' : 'points'}`, `${winner[1]} печелят ${points} т.`];
}

function continuation(game, line, length) {
    if (line.length < length) return null;
    const board = new Chess(game.fen());
    const moves = line.slice(0, length).map(move => play(board, move));
    return { board, moves, san: moves.map(move => move.san).join(' ') };
}

function material(level, game, pieces, line) {
    const future = level >= 2 ? continuation(game, line, level) : null;
    if (level >= 2 && !future) return;
    if (future) pieces = future.board.board().flat().filter(Boolean);
    const delta = pieces.reduce((sum, p) => sum + (p.color === 'w' ? 1 : -1) * value[p.type], 0);
    if (Math.abs(delta) > 10) return;
    const score = color => pieces.filter(p => p.color === color).reduce((sum, p) => sum + value[p.type], 0);
    const prompt = future
        ? [`What is the material balance after ${future.san}?`, `Какъв е материалният баланс след ${future.san}?`]
        : ['Using standard piece values, what is the material balance?', 'Какъв е материалният баланс при стандартните стойности на фигурите?'];
    const balance = delta => delta ? [`${side[delta > 0 ? 'w' : 'b'][0]} is ahead by ${Math.abs(delta)}`, `${side[delta > 0 ? 'w' : 'b'][1]} имат ${Math.abs(delta)} т. повече`] : ['Material is equal', 'Материалът е равен'];
    add(level, 'evaluation', game, prompt, balance(delta), [balance(-delta), balance(delta + 1), balance(delta - 2), balance(delta + 3)],
        [`White has ${score('w')} points of material and Black has ${score('b')}. Count Q=9, R=5, B=N=3, P=1.`, `Белите имат ${score('w')} т., а черните ${score('b')} т. Стойностите са Q=9, R=5, B=N=3, P=1.`]);
}

function vision(level, game, pieces, color) {
    const pieceChoice = piece => names[piece.type].map(name => `${name} · ${piece.square}`);
    const ours = pieces.filter(p => p.color === color && p.type !== 'k');
    const pinned = level > 0 && ours.find(p => {
        if (p.type === 'p' || game.moves({ square: p.square }).length > 0) return false;
        const probe = new Chess(game.fen());
        probe.remove(p.square);
        return probe.inCheck();
    });
    const defenders = ours.filter(p => game.attackers(p.square, color).length > 0);
    const loose = ours.find(p => !game.attackers(p.square, color).length);
    if (pinned && level > 0) {
        const board = new Chess(game.fen());
        const free = ours.filter(p => p.square !== pinned.square && board.moves({ square: p.square }).length > 0);
        if (free.length >= 3) add(level, 'boardVision', board, ['Which listed piece is pinned to its king?', 'Коя от предложените фигури е свързана към царя си?'], pieceChoice(pinned), free.map(pieceChoice),
            [`Moving the piece on ${pinned.square} away from the pin line would expose its king to check.`, `Ако фигурата на ${pinned.square} напусне линията на свръзката, царят ѝ ще остане в шах.`]);
    }
    if (loose) add(level, 'boardVision', game, ['Which listed piece has no friendly piece guarding its square?', 'Коя от предложените фигури не е защитена от своя фигура?'], pieceChoice(loose), defenders.map(pieceChoice),
        [`No friendly piece guards ${loose.square}. Each of the other listed squares is guarded.`, `Своя фигура не защитава ${loose.square}. Всяко от другите предложени полета е защитено.`]);
}

function pawnStructure(level, game, pieces, color) {
    if (level >= 3) {
        const ours = pieces.filter(p => p.type === 'p' && p.color === color);
        const theirs = pieces.filter(p => p.type === 'p' && p.color !== color);
        const passed = pawn => !theirs.some(enemy => Math.abs(enemy.square.charCodeAt(0) - pawn.square.charCodeAt(0)) <= 1 &&
            (color === 'w' ? enemy.square[1] > pawn.square[1] : enemy.square[1] < pawn.square[1]));
        const target = ours.find(passed);
        if (target) add(level, 'pawnStructure', game, [`Which listed ${side[color][0].toLowerCase()} pawn is passed?`, `Коя от предложените пешки на ${side[color][1]} е проходна?`], text(target.square),
            ours.filter(pawn => !passed(pawn)).map(pawn => text(pawn.square)),
            [`There is no opposing pawn ahead of ${target.square} on its file or either neighboring file.`, `Пред пешката на ${target.square} няма противникова пешка на същата или на съседна линия.`]);
        return;
    }
    const counts = Array.from('abcdefgh', file => pieces.filter(p => p.color === color && p.type === 'p' && p.square[0] === file).length);
    const target = counts.findIndex(count => count > 1);
    if (target < 0 || counts.filter(count => count === 1).length < 3) return;
    const files = 'abcdefgh';
    add(level, 'pawnStructure', game, [`On which listed file does ${side[color][0]} have doubled pawns?`, `По коя от предложените линии ${side[color][1]} имат сдвоени пешки?`], text(files[target]),
        counts.flatMap((count, index) => count === 1 ? [text(files[index])] : []),
        [`The pawns on ${pieces.filter(p => p.color === color && p.type === 'p' && p.square[0] === files[target]).map(p => p.square).sort().join(', ')} share the ${files[target]}-file.`, `Пешките на ${pieces.filter(p => p.color === color && p.type === 'p' && p.square[0] === files[target]).map(p => p.square).sort().join(', ')} са на една и съща линия.`]);
}

function trade(level, game, moves, line) {
    if (level >= 2) {
        const future = continuation(game, line, level + 1);
        if (!future) return;
        const captures = future.moves.filter(move => move.captured);
        if (captures.length < 2 || future.moves.some(move => move.promotion)) return;
        const color = game.turn();
        const gained = future.moves.reduce((sum, move) => sum + (move.captured ? value[move.captured] * (move.color === color ? 1 : -1) : 0), 0);
        add(level, 'trades', game, [`Who gains material in the sequence ${future.san}, and by how much?`, `Кой и с колко печели материал в разиграването ${future.san}?`],
            optionsForSide(color, gained), [optionsForSide(color, -gained), optionsForSide(color, 0), optionsForSide(color, gained + 2), optionsForSide(color, gained - 2)],
            [`Add the values of the captures for each side. ${optionsForSide(color, gained)[0]}.`, `Събери стойностите на взетите фигури за всяка страна. ${optionsForSide(color, gained)[1]}.`]);
        return;
    }
    for (const move of moves.filter(move => move.captured && !move.promotion)) {
        game.move(move);
        const reply = game.moves({ verbose: true }).find(reply => reply.to === move.to && reply.captured && !reply.promotion);
        game.undo();
        if (!reply) continue;
        const delta = value[move.captured] - value[reply.captured];
        const direction = side[delta >= 0 ? move.color : reply.color];
        add(level, 'trades', game, [`Count material only. Should ${side[move.color][0]} expect a gain after ${move.san} ${reply.san}?`, `Брой само материала. Печелят ли материал ${side[move.color][1]} след ${move.san} ${reply.san}?`],
            optionsForSide(move.color, delta), [optionsForSide(move.color, -delta), optionsForSide(move.color, 0), optionsForSide(move.color, delta + 2), optionsForSide(move.color, delta - 2)],
            [`The captures are worth ${value[move.captured]} and ${value[reply.captured]} points respectively. ${delta ? `${direction[0]} gains the difference.` : 'The exchange is even.'}`, `Взетите фигури струват съответно ${value[move.captured]} и ${value[reply.captured]} т. ${delta ? `Предимството е за ${direction[1]}.` : 'Размяната е равна.'}`]);
        return;
    }
}

function castling(level, game, moves, color) {
    const rights = game.getCastlingRights(color);
    if (!rights.k || !rights.q) return;
    const short = moves.some(move => move.san.startsWith('O-O') && !move.san.startsWith('O-O-O'));
    const long = moves.some(move => move.san.startsWith('O-O-O'));
    const choices = [['Neither side', 'Нито една'], ['Only kingside', 'Само къса'], ['Only queenside', 'Само дълга'], ['Both sides', 'И двете']];
    const answer = Number(short) + Number(long) * 2;
    if (!answer && level > 0 && !game.inCheck()) return;
    add(level, 'rules', game, [`${side[color][0]} has both castling rights. Which castling move is legal right now?`, `${side[color][1]} имат право на къса и дълга рокада. Коя рокада е разрешена в тази позиция?`], choices[answer], choices,
        [`${choices[answer][0]}. The king must start out of check, the route must be clear, and the king may not cross or land on an attacked square.`, `${choices[answer][1]}. Царят не трябва да е в шах, пътят трябва да е свободен, а царят не може да премине през или да стъпи на атакувано поле.`]);
}

// Exhaustive adversarial proof through the requested depth, using the Lichess line only to propose the first move.
function forcingMate(game, attacker, plies, budget) {
    if (--budget.nodes < 0) throw new RangeError('search budget');
    if (plies === 0) return game.turn() !== attacker && game.isCheckmate();
    const attack = game.turn() === attacker;
    const moves = game.moves({ verbose: true }).sort((a, b) => Number(/[+#]/.test(b.san)) - Number(/[+#]/.test(a.san)));
    if (!moves.length) return !attack && game.inCheck();
    if (game.isDrawByFiftyMoves() || game.isThreefoldRepetition() || game.isInsufficientMaterial()) return false;
    for (const move of moves) {
        game.move(move);
        let wins;
        try { wins = forcingMate(game, attacker, plies - 1, budget); } finally { game.undo(); }
        if (wins === attack) return attack;
    }
    return !attack;
}

function matesAfter(game, move, length, budget) {
    game.move(move);
    try { return forcingMate(game, move.color, 2 * length - 2, budget); }
    catch (error) { if (error instanceof RangeError) return null; throw error; }
    finally { game.undo(); }
}

function tactical(level, game, moves, line, themes) {
    const mateCount = Number(/\bmateIn([1-3])\b/.exec(themes)?.[1]);
    if (!mateCount || (level <= 1 && mateCount > 2) || (level >= 3 && mateCount < 2)) return;
    const solution = moves.find(move => uci(move) === line[0]);
    if (!solution) return;
    const topic = ['bestMove', 'plan', ...(themes.includes('endgame') ? ['endgames'] : []), ...(themes.includes('sacrifice') ? ['sacrifice'] : [])]
        .sort((a, b) => groups[levels[level]][a].length / caps[a] - groups[levels[level]][b].length / caps[b])
        .find(topic => groups[levels[level]][topic].length < caps[topic]);
    if (!topic) return;
    const budget = { nodes: 3000 };
    const proven = mateCount === 1 ? solution.san.endsWith('#') : matesAfter(game, solution, mateCount, budget) === true;
    if (!proven) return;
    const wrong = [];
    for (const move of moves) {
        if (move === solution) continue;
        if (mateCount === 1 ? !move.san.endsWith('#') : matesAfter(game, move, mateCount, budget) === false) wrong.push(move);
        if (wrong.length === 3 || budget.nodes <= 0) break;
    }
    const suffix = n => n === 1 ? ['one move', 'един ход'] : [`${n} moves`, `${n} хода`];
    if (topic === 'sacrifice') {
        const choices = [text(plain(solution.san)), ...wrong.map(move => text(plain(move.san)))];
        add(level, topic, game, [`This position contains a sacrificial tactic. Which move forces mate within ${suffix(mateCount)[0]}?`, `В позицията има комбинация с жертва. Кой ход води до форсиран мат в ${suffix(mateCount)[1]}?`], choices[0], choices.slice(1),
            [`${solution.san} forces mate against every reply within the stated number of moves.`, `${solution.san} води до мат в посочения брой ходове срещу всеки отговор.`]);
        return;
    }
    const choice = move => topic !== 'plan' ? text(plain(move.san)) : move.san.includes('+') || move.san.includes('#')
        ? [`Check with ${plain(move.san)}`, `Дай шах с ${plain(move.san)}`] : move.captured ? [`Capture with ${plain(move.san)}`, `Вземи с ${plain(move.san)}`] : [`Prepare with ${plain(move.san)}`, `Подготви с ${plain(move.san)}`];
    add(level, topic, game, goals[topic].map((prompt, i) => prompt.replace('{n}', suffix(mateCount)[i])), choice(solution), wrong.map(choice),
        [`${solution.san} is the only listed first move that forces mate within ${suffix(mateCount)[0]}.`, `${solution.san} е единственият предложен първи ход, който води до форсиран мат в ${suffix(mateCount)[1]}.`]);
}

function threat(level, game, color) {
    if (game.inCheck()) return;
    const other = opposite(color);
    const test = new Chess(game.fen());
    test.setTurn(other);
    const moves = test.moves({ verbose: true });
    const mates = moves.filter(move => move.san.endsWith('#'));
    if (mates.length !== 1) return;
    const right = mates[0];
    add(level, 'threat', game, [`If ${side[other][0]} could move now, what mate in one would they play?`, `Ако ${side[other][1]} можеха да играят сега, с кой ход биха дали мат?`], text(plain(right.san)),
        moves.filter(move => move !== right).sort((a, b) => Number(/[+x]/.test(b.san)) - Number(/[+x]/.test(a.san))).map(move => text(plain(move.san))),
        [`${right.san} would give checkmate. Use that threat to decide what your next move needs to prevent.`, `${right.san} би било мат. Прецени как следващият ти ход може да спре тази заплаха.`]);
}

const families = {
    'Sicilian Defense': 'Сицилианска защита', 'French Defense': 'Френска защита', 'Caro-Kann Defense': 'Защита Каро-Кан',
    'Italian Game': 'Италианска партия', 'Ruy Lopez': 'Испанска партия', 'Scotch Game': 'Шотландска партия',
    "Queen's Gambit Declined": 'Отказан дамски гамбит', "Queen's Gambit Accepted": 'Приет дамски гамбит',
    'Slav Defense': 'Славянска защита', 'English Opening': 'Английско начало', 'Dutch Defense': 'Холандска защита',
    "King's Indian Defense": 'Староиндийска защита', 'Nimzo-Indian Defense': 'Нимцоиндийска защита', 'Scandinavian Defense': 'Скандинавска защита',
    'Pirc Defense': 'Защита Пирц', 'Alekhine Defense': 'Защита Алехин', 'Vienna Game': 'Виенска партия', 'London System': 'Лондонска система',
};

async function openings() {
    const pin = '48a8c0e733facfdc9a3723fe882e51ec28014074';
    const raw = await Promise.all(['a', 'b', 'c', 'd', 'e'].map(async file => {
        const response = await fetch(`https://raw.githubusercontent.com/lichess-org/chess-openings/${pin}/${file}.tsv`);
        if (!response.ok) throw new Error(`Opening source HTTP ${response.status}`);
        return (await response.text()).trim().split(/\r?\n/).slice(1);
    }));
    const entries = raw.flat().map(line => {
        const [, name, moves] = line.split('\t');
        const family = name.split(':')[0];
        return { name, family, moves, length: moves.split(/\s+/).filter(token => !/\.$/.test(token)).length };
    }).filter(row => Object.hasOwn(families, row.family));
    for (const row of entries) {
        const level = row.length <= 6 ? 0 : row.length <= 9 ? 1 : row.length <= 12 ? 2 : row.length <= 16 ? 3 : 4;
        const game = new Chess();
        game.loadPgn(row.moves);
        const samePosition = entries.filter(entry => entry.moves === row.moves);
        if (new Set(samePosition.map(entry => entry.name)).size > 1) continue;
        if (level < 2) {
            const name = [row.family, families[row.family]];
            const other = Object.entries(families).filter(([family]) => family !== row.family);
            const start = row.moves.length % other.length;
            add(level, 'openings', game, ['Which opening family is shown by this move order?', 'Кой дебют е показан от този ред на ходовете?'], name, other.slice(start).concat(other.slice(0, start)),
                [`This move order belongs to the ${row.family}.`, `Този ред на ходовете принадлежи към ${families[row.family]}.`], row.moves);
        } else {
            const others = [...new Set(entries.filter(entry => entry.family === row.family && entry.name !== row.name).map(entry => entry.name))];
            const short = name => name.split(': ').slice(1).join(': ') || name;
            add(level, 'openings', game, [`Which named ${row.family} line matches this move order?`, `Кой вариант на „${families[row.family]}“ съответства на този ред на ходовете?`], text(short(row.name)), others.map(name => text(short(name))),
                [`This move order is catalogued as ${row.name}.`, `Този ред на ходовете е описан като „${row.name}“.`], row.moves);
        }
    }
}

async function main() {
    await openings();
    const input = createInterface({ input: createReadStream(process.argv[2] || join(__dirname, '../lichess_db_puzzle.csv')), crlfDelay: Infinity });
    let rows = 0;
    for await (const row of input) {
        const [id, fen, solution, rating, , popularity, , themes] = row.split(',');
        if (rows++ >= 350000) break;
        if (rows % 5000 === 0) process.stderr.write(`Read ${rows} rows; accepted ${used.size} questions\n`);
        if (!id || !Number.isFinite(Number(rating)) || Number(popularity) < 70) continue;
        const game = new Chess(fen);
        const line = solution.split(' ');
        play(game, line.shift());
        if (used.has(diagramKey(game.fen()))) continue;
        const level = band(Number(rating));
        const group = groups[levels[level]];
        const color = game.turn();
        const pieces = game.board().flat().filter(Boolean);
        const before = used.size;
        if (game.isGameOver()) continue;
        const moves = game.moves({ verbose: true });
        const tasks = {
            bestMove: () => tactical(level, game, moves, line, themes),
            threat: () => threat(level, game, color),
            rules: () => castling(level, game, moves, color),
            trades: () => trade(level, game, moves, line),
            boardVision: () => { if (!game.inCheck()) vision(level, new Chess(game.fen()), pieces, color); },
            evaluation: () => material(level, game, pieces, line),
            pawnStructure: () => pawnStructure(level, game, pieces, color),
        };
        const order = Object.keys(tasks).filter(topic => topic === 'bestMove' ? /\bmateIn[1-3]\b/.test(themes) : group[topic].length < caps[topic]);
        order.sort((a, b) => (a === 'bestMove' ? -1 : group[a].length / caps[a]) - (b === 'bestMove' ? -1 : group[b].length / caps[b]));
        for (const topic of order) {
            tasks[topic]();
            if (used.size !== before) break;
        }
        if (used.size >= 5350 && levels.every(level => Object.values(groups[level]).flat().length >= 900)) break;
    }
    const result = Object.fromEntries(levels.map(level => [level, Object.values(groups[level]).flat()]));
    const count = Object.values(result).flat().length;
    if (count < 5000) throw new Error(`Only ${count} questions generated`);
    const output = '{\n' + Object.entries(result).map(([level, rows]) => `  "${level}": [\n${rows.map(row => '    ' + JSON.stringify(row)).join(',\n')}\n  ]`).join(',\n') + '\n}\n';
    writeFileSync(join(__dirname, '../src/data/visual-quiz-bank.json'), output);
    for (const [level, topics] of Object.entries(groups)) console.log(level, Object.fromEntries(Object.entries(topics).map(([topic, rows]) => [topic, rows.length])));
    console.log(`Generated ${count} questions.`);
}

if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { forcingMate, matesAfter };

/* eslint-disable @typescript-eslint/no-require-imports -- Offline question generation. */
// node scripts/build-visual-quiz-calibrated.cjs [path-to-lichess_db_puzzle.csv]
// Positions come from the local Lichess CC0 puzzle export.
const { Chess } = require('chess.js');
const { createHash } = require('node:crypto');
const { createReadStream, writeFileSync } = require('node:fs');
const { dirname, join, resolve } = require('node:path');
const { createInterface } = require('node:readline');
const legacy = require('../src/data/visual-quiz-bank.json');

const levels = ['easy', 'medium', 'hard', 'very-hard', 'expert'];
const limits = { boardVision: 36, bestMove: 32, threat: 28, trades: 36, pawnStructure: 36, endgames: 24,
    plan: 24, evaluation: 24, rules: 18, sacrifice: 18 };
const names = { p: ['pawn', 'пешка'], n: ['knight', 'кон'], b: ['bishop', 'офицер'], r: ['rook', 'топ'], q: ['queen', 'дама'], k: ['king', 'цар'] };
const sides = { w: ['White', 'белите'], b: ['Black', 'черните'] };
const values = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const groups = levels.map(() => Object.fromEntries([...Object.keys(limits), 'openings'].map(topic => [topic, []])));
const diagram = fen => fen.split(' ').slice(0, 2).join(' ');
const used = new Set(Object.values(legacy).flat().map(question => diagram(question.fen)));
const other = side => side === 'w' ? 'b' : 'w';
const literal = value => [value, value];
const san = move => move.san.replace(/[+#]$/, '');
const moveKey = move => move.from + move.to + (move.promotion || '');
const legal = game => game.moves({ verbose: true });
const onBoard = game => game.board().flat().filter(Boolean);
const at = (game, square) => ({ ...game.get(square), square });
const label = piece => names[piece.type].map(name => name + ' · ' + piece.square);
const room = (level, topic) => groups[level][topic].length < limits[topic];
const points = (moves, color) => moves.reduce((total, move) =>
    total + (move.color === color ? 1 : -1) * ((values[move.captured] ?? 0) + (move.promotion ? values[move.promotion] - 1 : 0)), 0);

function play(game, uci) {
    return game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
}

function after(game, move, test) {
    game.move(move);
    try { return test(game); } finally { game.undo(); }
}

function add(level, topic, motif, game, prompt, answer, wrong, explanation, mate = false) {
    if (!room(level, topic) || used.has(diagram(game.fen()))) return false;
    const group = groups[level][topic];
    if (group.filter(question => question.motif === motif).length >= Math.ceil(limits[topic] * 0.65)) return false;
    const choices = wrong.filter((choice, index) => !choice.some((text, lang) => text === answer[lang] ||
        wrong.slice(0, index).some(earlier => earlier[lang] === text))).slice(0, 3);
    if (choices.length !== 3) return false;
    const fen = game.fen();
    const id = 'q2-' + createHash('sha256').update(JSON.stringify([fen, topic, prompt, answer, choices, explanation])).digest('hex').slice(0, 20);
    const correct = parseInt(id.slice(-2), 16) % 4;
    choices.splice(correct, 0, answer);
    group.push({ id, topic, motif, fen, prompt, choices, correct, explanation, ...(mate ? { mate: true } : {}) });
    used.add(diagram(fen));
    return true;
}

function formatLine(moves) {
    return moves.map((move, index) => {
        const number = move.before.split(' ')[5];
        return (move.color === 'w' ? number + '.' : index === 0 ? number + '...' : '') + move.san;
    }).join(' ');
}

function continuation(game, line, count) {
    if (line.length < count) return null;
    const board = new Chess(game.fen());
    const moves = line.slice(0, count).map(move => play(board, move));
    return { board, moves, text: formatLine(moves) };
}

function vision(level, game, line, pieces, actions) {
    if (level < 2) {
        const color = game.turn();
        const ours = pieces.filter(piece => piece.color === color && !['p', 'k'].includes(piece.type));
        const count = piece => game.attackers(piece.square, color).length;
        const pinned = piece => {
            if (game.inCheck() || actions.some(move => move.from === piece.square)) return false;
            const probe = new Chess(game.fen());
            probe.remove(piece.square);
            return probe.inCheck();
        };
        const prompts = [
            ['unguarded', piece => count(piece) === 0, ['Which listed piece is unguarded?', 'Коя от предложените фигури не е защитена?']],
            ['two-defenders', piece => count(piece) >= 2, ['Which listed piece has at least two defenders?', 'Коя от предложените фигури има поне двама защитници?']],
            ['absolute-pin', pinned, ['Which listed piece is pinned to its king and cannot move?', 'Коя от предложените фигури е свързана към царя и не може да се премести?']],
        ];
        for (const [motif, test, prompt] of prompts.slice(level, level + 2)) {
            const answer = ours.find(test);
            if (!answer) continue;
            const guards = game.attackers(answer.square, color).join(', ');
            const explanation = motif === 'absolute-pin'
                ? [`Moving the piece on ${answer.square} would expose its king to check.`, `Ако фигурата на ${answer.square} се премести, царят ѝ ще остане в шах.`]
                : guards ? [`The pieces on ${guards} guard ${answer.square}.`, `Фигурите на ${guards} защитават ${answer.square}.`]
                    : [`No friendly piece guards ${answer.square}.`, `Своя фигура не защитава ${answer.square}.`];
            if (add(level, 'boardVision', motif, game, prompt, label(answer), ours.filter(piece => !test(piece)).map(label), explanation)) return true;
        }
        return false;
    }
    const position = continuation(game, line, level - 1);
    if (!position) return false;
    const { board, moves, text } = position;
    const previous = moves.at(-1);
    const captures = legal(board).filter(move => move.captured && (level < 3 || move.to === previous.to));
    for (const capture of captures) {
        const candidates = onBoard(board).filter(piece => piece.color === board.turn() &&
            !captures.some(move => move.to === capture.to && move.from === piece.square));
        const geometric = board.attackers(capture.to, board.turn());
        const restricted = candidates.filter(piece => geometric.includes(piece.square));
        const wrong = [...restricted, ...candidates.filter(piece => !restricted.includes(piece))];
        if (add(level, 'boardVision', restricted.length ? 'restricted-capture' : previous.captured ? 'recapture' : 'new-attack', game,
            [`After ${text}, which listed piece can legally capture on ${capture.to}?`, `След ${text} коя от предложените фигури може законно да вземе на ${capture.to}?`],
            label(at(board, capture.from)), wrong.map(label), [
                `After the stated moves, ${capture.san} is legal.${restricted.length ? ` The apparent capture from ${restricted[0].square} leaves its king in check.` : ''}`,
                `След посочените ходове ${capture.san} е разрешен.${restricted.length ? ` Привидното вземане от ${restricted[0].square} оставя царя в шах.` : ''}`,
            ])) return true;
    }
    return false;
}

function pawnStatus(pieces, pawn, kind) {
    const file = pawn.square.charCodeAt(0);
    const ours = pieces.filter(piece => piece.color === pawn.color && piece.type === 'p');
    if (kind === 'doubled') return ours.filter(piece => piece.square.charCodeAt(0) === file).length > 1;
    if (kind === 'isolated') return !ours.some(piece => Math.abs(piece.square.charCodeAt(0) - file) === 1);
    return !pieces.some(piece => piece.type === 'p' && piece.color !== pawn.color && Math.abs(piece.square.charCodeAt(0) - file) <= 1 &&
        (pawn.color === 'w' ? piece.square[1] > pawn.square[1] : piece.square[1] < pawn.square[1]));
}

function pawns(level, game, actions, line, before) {
    const color = game.turn();
    const [en, bg] = sides[color];
    if (level >= 3) {
        const choices = actions.filter(move => move.piece === 'p' && !move.promotion);
        const tested = choices.map(move => after(game, move, board => {
            const passed = pawnStatus(onBoard(board), at(board, move.to), 'passed');
            const reply = passed ? legal(board).find(reply => reply.captured &&
                (reply.to === move.to || reply.isEnPassant() && reply.to[0] === move.to[0])) : undefined;
            return { move, passed, reply };
        }));
        const wrong = tested.filter(item => !item.passed || item.reply);
        const correct = tested.find(({ move, passed, reply }) => passed && !reply && !pawnStatus(before, at(game, move.from), 'passed'));
        if (correct && (level === 3 || wrong.some(item => item.passed && item.reply))) {
            const tempting = wrong.find(item => item.reply);
            const refutation = tempting ? ' ' + formatLine([tempting.move, tempting.reply]) + '.' : '';
            if (add(level, 'pawnStructure', 'safe-pawn-break', game,
                [`Which move leaves ${en} with a passed pawn on its destination that cannot be captured on the next move?`,
                    `След кой ход ${bg} имат проходна пешка на крайното поле, която не може да бъде взета веднага?`],
                literal(san(correct.move)), wrong.sort((a, b) => Number(!!b.reply) - Number(!!a.reply)).map(item => literal(san(item.move))),
                [`After ${correct.move.san}, no opposing pawn is ahead on its file or a neighboring file, and the passer cannot be taken immediately.${refutation}`,
                    `След ${correct.move.san} няма противникова пешка отпред на същата или съседна линия и проходната пешка не може да бъде взета веднага.${refutation}`])) return true;
        }
    }
    const position = level >= 2 ? continuation(game, line, level - 1) : null;
    if (level >= 2 && !position) return false;
    const pieces = position ? onBoard(position.board) : before;
    const ours = pieces.filter(piece => piece.color === color && piece.type === 'p');
    const kinds = { doubled: ['doubled', 'сдвоена', 'A friendly pawn shares its file.', 'На същата линия има и друга своя пешка.'],
        isolated: ['isolated', 'изолирана', 'There is no friendly pawn on either neighboring file.', 'На съседните линии няма своя пешка.'],
        passed: ['passed', 'проходна', 'No opposing pawn is ahead on its file or a neighboring file.', 'Няма противникова пешка отпред на същата или съседна линия.'] };
    for (const kind of (level === 0 ? ['doubled', 'isolated'] : level === 1 ? ['isolated', 'passed'] : ['passed', 'isolated', 'doubled'])) {
        const answer = ours.find(piece => pawnStatus(pieces, piece, kind) && (!position ||
            !before.some(original => original.square === piece.square && original.color === color && original.type === 'p' && pawnStatus(before, original, kind))));
        if (!answer) continue;
        const [term, bulgarian, reason, bgReason] = kinds[kind];
        if (add(level, 'pawnStructure', kind, game,
            [`${position ? 'After ' + position.text + ', which' : 'Which'} listed pawn belonging to ${en} is ${term}?`,
                `${position ? 'След ' + position.text + ' коя' : 'Коя'} от предложените пешки на ${bg} е ${bulgarian}?`],
            literal(answer.square), ours.filter(piece => !pawnStatus(pieces, piece, kind)).map(piece => literal(piece.square)),
            [`${answer.square}. ${reason}`, `${answer.square}. ${bgReason}`])) return true;
    }
    return false;
}

function balance(value) {
    return value === 0 ? ['Neither side', 'Нито една страна'] :
        [`${sides[value > 0 ? 'w' : 'b'][0]} by ${Math.abs(value)}`, `${sides[value > 0 ? 'w' : 'b'][1]} с ${Math.abs(value)} т.`];
}

function bestExchange(game, square, color) {
    const actions = legal(game);
    const recaptures = actions.filter(move => move.to === square && move.captured);
    const maximize = game.turn() === color;
    let best = !game.inCheck() || recaptures.length !== actions.length || !recaptures.length
        ? { gain: 0, moves: [] } : undefined;
    for (const move of recaptures) {
        const reply = after(game, move, board => bestExchange(board, square, color));
        const gain = points([move], color) + reply.gain;
        if (!best || (maximize ? gain > best.gain : gain < best.gain)) best = { gain, moves: [move, ...reply.moves] };
    }
    return best;
}

function compareExchanges(level, game, actions) {
    const color = game.turn();
    const captures = actions.filter(move => move.captured && !move.promotion && !/[+#]$/.test(move.san));
    if (captures.length < 4) return false;
    const lines = captures.map(move => {
        const reply = after(game, move, board => bestExchange(board, move.to, color));
        return { gain: points([move], color) + reply.gain, moves: [move, ...reply.moves] };
    }).sort((a, b) => b.gain - a.gain);
    // Keep tempting captures whose evaluation changes after the opponent responds.
    const answer = lines[0];
    const wrong = lines.filter(line => line.gain < answer.gain);
    const trap = wrong.find(line => line.moves.length >= (level === 4 ? 3 : 2) &&
        points([line.moves[0]], color) >= points([answer.moves[0]], color));
    if (!trap || answer.gain < 1) return false;
    const [en, bg] = sides[color];
    return add(level, 'trades', 'compare-exchanges', game,
        [`Which capture wins the most material for ${en} if both sides choose the best recaptures on that square?`,
            `Кое вземане печели най-много материал за ${bg}, ако и двете страни избират най-добрите ответни вземания на същото поле?`],
        literal(san(answer.moves[0])), [trap, ...wrong.filter(line => line !== trap)].map(line => literal(san(line.moves[0]))), [
            `${formatLine(answer.moves)} gains ${answer.gain} points. Compare ${formatLine(trap.moves)} (net gain ${trap.gain}). Only count captures on the original square.`,
            `${formatLine(answer.moves)} печели ${answer.gain} т. Сравни с ${formatLine(trap.moves)} (нетна печалба ${trap.gain}). Брой само вземанията на началното поле.`,
        ]);
}

function trades(level, game, actions, line) {
    if (level >= 3 && compareExchanges(level, game, actions)) return true;
    let moves;
    if (level <= 1) {
        for (const capture of actions.filter(move => move.captured && !move.promotion &&
            (level === 1 || move.piece !== 'q' || move.captured === 'q'))) {
            const reply = after(game, capture, board => legal(board).find(move => move.to === capture.to && move.captured && !move.promotion));
            if (!reply || (level === 0 && Math.abs(points([capture, reply], 'w')) > 4)) continue;
            moves = [capture, reply];
            break;
        }
    } else {
        const result = continuation(game, line, level + 1);
        if (!result || result.moves.filter(move => move.captured).length < (level === 2 ? 2 : 3) || result.moves.some(move => move.promotion)) return false;
        moves = result.moves;
    }
    if (!moves) return false;
    const delta = points(moves, 'w');
    const captures = moves.filter(move => move.captured);
    const motif = delta === 0 ? 'even-trade' : new Set(captures.map(move => move.to)).size === 1 ? 'single-square-exchange' : 'multiple-squares';
    const sequence = formatLine(moves);
    const captured = captures.map(move => move.san + ' (' + values[move.captured] + ')').join(', ');
    return add(level, 'trades', motif, game,
        [`Who gains material in ${sequence}, and by how many points?`, `Кой и с колко точки печели материал в разиграването ${sequence}?`],
        balance(delta), [0, -delta, delta + 1, delta - 2, delta + 3].map(balance), [
            `Count only these captures: ${captured}. Net gain: ${balance(delta)[0]}.`,
            `Брой само тези вземания: ${captured}. Нетна печалба: ${balance(delta)[1]}.`,
        ]);
}

function simpleDefense(level, game, pieces, actions) {
    if (game.inCheck()) return false;
    const color = game.turn();
    const probe = new Chess(game.fen());
    probe.setTurn(other(color));
    const captures = legal(probe).filter(move => move.captured);
    const ours = pieces.filter(piece => piece.color === color && !['k', 'p'].includes(piece.type));
    const target = ours.find(piece => captures.some(move => move.to === piece.square) && !game.attackers(piece.square, color).length);
    if (!target) return false;
    const capture = captures.find(move => move.to === target.square);
    const [en, bg] = names[target.type];
    if (level === 0) {
        return add(level, 'threat', capture.piece === 'n' ? 'knight-threat' : 'loose-piece-threat',
            game, ['If the opponent could move now, which listed piece could they capture?', 'Ако противникът можеше да играе сега, коя от предложените фигури може да вземе?'],
            label(target), ours.filter(piece => !captures.some(move => move.to === piece.square)).map(label),
            [`${capture.san} takes the ${en} on ${target.square}.`, `С ${capture.san} противникът взема фигурата на ${target.square}.`]);
    }
    const assessed = actions.map(move => {
        const square = move.from === target.square ? move.to : target.square;
        return { move, reply: after(game, move, board => legal(board).find(reply => reply.captured && reply.to === square)) };
    });
    const answer = assessed.find(item => !item.reply && !item.move.san.endsWith('#'));
    const wrong = assessed.filter(item => item.reply);
    if (!answer || wrong.length < 3) return false;
    const reply = formatLine([wrong[0].move, wrong[0].reply]);
    return add(level, 'threat', answer.move.from === target.square ? 'retreat' : 'block-or-remove-attacker', game,
        [`Which move keeps the ${en} on ${target.square} from being captured on the next move?`,
            `След кой ход фигурата (${bg}) на ${target.square} не може да бъде взета веднага?`],
        literal(san(answer.move)), wrong.map(item => literal(san(item.move))),
        [`After ${answer.move.san}, the opponent has no legal capture of that piece. Compare ${reply}.`,
            `След ${answer.move.san} противникът няма разрешено вземане на тази фигура. Сравни с ${reply}.`]);
}

function defendAfterMoves(level, game, line) {
    const position = continuation(game, line, level - 1);
    if (!position || position.board.inCheck() || position.board.isGameOver()) return false;
    const { board, text } = position;
    const color = board.turn();
    const probe = new Chess(board.fen());
    probe.setTurn(other(color));
    const attacked = legal(probe).filter(move => move.captured && values[move.captured] >= 3);
    const targets = [...new Set(attacked.map(move => move.to))].filter(square => !board.attackers(square, color).length);
    if (targets.length < (level === 4 ? 2 : 1)) return false;
    const squares = targets.slice(0, 2);
    const assessed = legal(board).map(move => {
        const remaining = squares.map(square => move.from === square ? move.to : square);
        const reply = after(board, move, test => legal(test).find(answer => answer.captured && remaining.includes(answer.to)));
        return { move, reply };
    });
    const answer = assessed.find(item => !item.reply && !/[+#]$/.test(item.move.san));
    const wrong = assessed.filter(item => item.reply);
    if (!answer || wrong.length < 3) return false;
    const pieces = squares.join(' and ');
    const bgPieces = squares.join(' и ');
    return add(level, 'threat', squares.length === 2 ? 'double-threat' : 'relocate-or-interpose', game,
        [`After ${text}, which listed move saves the threatened material on ${pieces} from immediate capture?`,
            `След ${text} кой от предложените ходове спасява фигурите на ${bgPieces} от незабавно вземане?`],
        literal(san(answer.move)), wrong.map(item => literal(san(item.move))), [
            `After ${answer.move.san}, the opponent cannot capture the targeted material. Compare ${formatLine([wrong[0].move, wrong[0].reply])}.`,
            `След ${answer.move.san} противникът не може веднага да вземе застрашените фигури. Сравни с ${formatLine([wrong[0].move, wrong[0].reply])}.`,
        ]);
}

function simpleSacrifice(game, actions) {
    const color = game.turn();
    const candidates = actions.filter(move => move.captured && !move.promotion && !/[+#]$/.test(move.san))
        .map(move => ({ move, reply: after(game, move, board => legal(board).find(reply => reply.captured && reply.to === move.to)) }));
    const eligible = candidates.filter(item => item.reply && !item.reply.promotion);
    const right = eligible.find(item => points([item.move, item.reply], color) > 0);
    if (!right) return false;
    const wrong = eligible.filter(item => points([item.move, item.reply], color) <= 0);
    const gain = points([right.move, right.reply], color);
    return add(0, 'sacrifice', right.move.piece === 'p' ? 'pawn-for-piece' : 'piece-for-heavier-piece', game,
        ['Which capture gives up the capturing piece on the recapture and still wins material?',
            'При кое вземане противникът взема фигурата обратно, но ти все пак печелиш материал?'],
        literal(san(right.move)), wrong.map(item => literal(san(item.move))), [
            `${formatLine([right.move, right.reply])} wins ${gain} material points.`,
            `${formatLine([right.move, right.reply])} печели ${gain} т. материал.`,
        ]);
}

function easyTactic(game, actions, pieces) {
    const mate = actions.find(move => move.san.endsWith('#'));
    const nonMate = actions.filter(move => !move.san.endsWith('#'));
    const suitable = (moves, answer) => [...moves].sort((a, b) => plausible(b, answer) - plausible(a, answer)).map(move => literal(san(move)));
    if (mate && add(0, 'bestMove', 'mate-in-one', game,
        ['Which of the listed moves gives checkmate?', 'Кой от предложените ходове дава мат?'],
        literal(san(mate)), suitable(nonMate, mate),
        [`${mate.san} is checkmate. The king has no legal reply.`, `${mate.san} е мат. Царят няма разрешен отговор.`], true)) return true;
    const fork = move => move.piece === 'n' && move.san.endsWith('+') && after(game, move, board =>
        onBoard(board).some(piece => piece.color === board.turn() && ['q', 'r'].includes(piece.type) && board.attackers(piece.square, move.color).includes(move.to)));
    const knightFork = actions.find(fork);
    if (knightFork && add(0, 'bestMove', 'knight-fork', game,
        ['Which knight move gives check and also attacks a queen or rook?', 'Кой ход на кон дава шах и същевременно напада дама или топ?'],
        literal(san(knightFork)), suitable(actions.filter(move => move.piece === 'n' && !fork(move) && !move.san.endsWith('#')), knightFork),
        [`${knightFork.san} attacks the king and a major piece at the same time.`, `${knightFork.san} напада царя и тежка фигура едновременно.`])) return true;
    const free = actions.filter(move => move.captured && values[move.captured] > 1 && !game.attackers(move.to, other(move.color)).length);
    const target = free[0];
    if (!target || pieces.length > 24) return false;
    return add(0, 'bestMove', 'free-capture', game,
        ['Which move takes an undefended rook, queen, bishop or knight?', 'Кой ход взема незащитен топ, дама, офицер или кон?'],
        literal(san(target)), suitable(nonMate.filter(move => !free.includes(move)), target),
        [`${target.san} takes the undefended ${names[target.captured][0]} on ${target.to}.`, `${target.san} взема незащитената фигура на ${target.to}.`]);
}

function evaluation(level, game, pieces, line) {
    if (level <= 1 && pieces.length > (level === 0 ? 16 : 24)) return false;
    const future = level >= 2 ? continuation(game, line, level) : null;
    if (level >= 2 && (!future || future.moves.filter(move => move.captured).length < 2)) return false;
    const position = future ? onBoard(future.board) : pieces;
    const score = color => position.filter(piece => piece.color === color).reduce((sum, piece) => sum + values[piece.type], 0);
    const a = score('w');
    const b = score('b');
    const delta = a - b;
    if (Math.abs(delta) > 8) return false;
    const material = value => value ? balance(value) : ['Equal material', 'Равен материал'];
    return add(level, 'evaluation', delta === 0 ? 'equal-material' : 'material-count', game,
        [`What is the material balance${future ? ' after ' + future.text : ''}? Q=9, R=5, B=N=3, P=1.`,
            `Какъв е материалният баланс${future ? ' след ' + future.text : ''}? Q=9, R=5, B=N=3, P=1.`],
        material(delta), [0, -delta, delta - 1, delta + 2, delta + 3].map(material),
        [`White has ${a} points and Black has ${b} points.`, `Белите имат ${a} точки, а черните ${b} точки.`]);
}

function planWithTempo(level, game, actions, pieces) {
    const color = game.turn();
    const home = color === 'w' ? '1' : '8';
    const develop = actions.filter(move => ['b', 'n'].includes(move.piece) && move.from[1] === home && !move.captured && move.to[1] !== home);
    if (!develop.length || game.inCheck()) return false;
    for (const target of pieces.filter(piece => piece.color !== color && ['q', 'r'].includes(piece.type))) {
        const matches = develop.filter(move => after(game, move, board => board.attackers(target.square, color).includes(move.to)));
        const answer = matches[0];
        if (!answer) continue;
        if (add(level, 'plan', 'development-with-tempo', game,
            [`Which move develops a bishop or knight with an attack on ${target.square}, without making a capture?`,
                `Кой ход развива офицер или кон с нападение на ${target.square}, без да взема фигура?`],
            literal(san(answer)), [...develop, ...actions].filter(move => !matches.includes(move)).map(move => literal(san(move))),
            [`${answer.san} brings the piece off its back rank and attacks ${target.square}.`, `${answer.san} извежда фигурата от първоначалния хоризонтал и атакува ${target.square}.`])) return true;
    }
    return false;
}

function endgamePromotion(level, game, actions, pieces) {
    if (pieces.length > 8) return false;
    for (const move of actions.filter(move => move.promotion === 'q')) {
        const [index, reply] = after(game, move, board => {
            if (board.isStalemate()) return [2];
            if (board.isCheckmate()) return [3];
            const capture = legal(board).find(reply => reply.captured && reply.to === move.to);
            return capture ? [1, capture] : [0];
        });
        const options = [['The queen is safe for at least one move', 'Дамата не може да бъде взета веднага'],
            ['The queen can be captured immediately', 'Дамата може да бъде взета веднага'], ['Stalemate', 'Пат'], ['Checkmate', 'Мат']];
        const reason = reply ? [`The opponent can play ${reply.san}.`, `Противникът може да играе ${reply.san}.`] : options[index];
        if (add(level, 'endgames', ['safe-promotion', 'unsafe-promotion', 'stalemate', 'promotion-mate'][index], game,
            [`What happens after ${san(move)}?`, `Какво става след ${san(move)}?`],
            options[index], options.filter((_, option) => option !== index), [
                `${move.san}. ${reason[0]}`, `${move.san}. ${reason[1]}`,
            ], index === 3)) return true;
    }
    const winsPawn = move => move.piece === 'k' && move.captured === 'p';
    const king = actions.find(winsPawn);
    return !!king && add(level, 'endgames', 'king-takes-pawn', game,
        ['Which king move captures an opposing pawn?', 'С кой ход царят взема противникова пешка?'],
        literal(san(king)), actions.filter(move => move.piece === 'k' && !winsPawn(move)).map(move => literal(san(move))),
        [`${king.san} takes the pawn on ${king.to} safely.`, `${king.san} взема безопасно пешката на ${king.to}.`]);
}

function rules(level, game, line) {
    const future = level >= 2 ? continuation(game, line, level - 1) : null;
    if (level >= 2 && !future) return false;
    const board = future?.board ?? game;
    const color = board.turn();
    const [en, bg] = sides[color];
    const rights = board.getCastlingRights(color);
    if (!rights.k || !rights.q) return false;
    const actions = legal(board);
    const short = actions.some(move => move.isKingsideCastle());
    const long = actions.some(move => move.isQueensideCastle());
    if (level >= 3 && !short && !long && !board.inCheck()) return false;
    const answer = Number(short) + Number(long) * 2;
    const options = [['Neither side', 'Нито една'], ['Only kingside', 'Само къса'], ['Only queenside', 'Само дълга'], ['Both sides', 'И двете']];
    return add(level, 'rules', ['both-blocked', 'kingside', 'queenside', 'both-legal'][answer], game,
        [`${future ? 'After ' + future.text + ', ' : ''}${en} has both castling rights. Which castling move is legal?`,
            `${future ? 'След ' + future.text + ' ' : ''}${bg} имат право на къса и дълга рокада. Коя рокада е разрешена?`],
        options[answer], options.filter((_, index) => index !== answer), [
            `${options[answer][0]}. The king must start out of check, the route must be clear, and the king cannot cross or reach an attacked square.`,
            `${options[answer][1]}. Царят не трябва да е в шах, пътят трябва да е свободен и царят не може да премине през или да стъпи на атакувано поле.`,
        ]);
}

async function engine() {
    // Load the bundled WASM file from the directory in which the engine resolves it.
    let listener;
    const cwd = process.cwd();
    const fetch = global.fetch;
    global.postMessage = message => listener?.(message);
    const send = data => global.onmessage({ data });
    try {
        process.chdir(dirname(require.resolve('stockfish.js')));
        global.fetch = undefined;
        require('stockfish.js');
        await new Promise(resolve => {
            listener = message => { if (message === 'readyok') resolve(); };
            send('isready');
        });
    } finally {
        process.chdir(cwd);
        global.fetch = fetch;
    }
    send('setoption name MultiPV value 4');
    send('setoption name Contempt value 0');
    return (game, moves, depth) => new Promise(resolve => {
        const lines = new Map();
        listener = message => {
            const info = /\bdepth (\d+).*?\bmultipv (\d+) score (cp|mate) (-?\d+) (?:.* )?pv (.+)$/.exec(message);
            if (info) {
                const [, searchDepth, index, type, raw, path] = info;
                const num = Number(raw);
                const score = type === 'cp' ? num : Math.sign(num) * (10000 - Math.abs(num));
                lines.set(Number(index), { depth: Number(searchDepth), score, mate: type === 'mate', path: path.split(' ') });
            }
            if (message.startsWith('bestmove')) {
                listener = undefined;
                // The engine is still unwinding this callback when it emits bestmove.
                setImmediate(() => resolve([...lines.values()].sort((a, b) => b.score - a.score)));
            }
        };
        send('setoption name Clear Hash');
        send('position fen ' + game.fen());
        send('go depth ' + depth + ' searchmoves ' + moves.map(moveKey).join(' '));
    });
}

const motifs = ['fork', 'pin', 'skewer', 'discoveredAttack', 'deflection', 'attraction', 'interference', 'trappedPiece',
    'hangingPiece', 'clearance', 'xRayAttack', 'promotion', 'zugzwang', 'defensiveMove', 'quietMove'];

function engineTopic(level, themes, pieces, solution) {
    if (level === 0) return null;
    if (level >= 2 && themes.has('defensiveMove')) return 'threat';
    if (themes.has('sacrifice')) return 'sacrifice';
    if (pieces.length <= (level === 4 ? 12 : 9) && themes.has('endgame')) return 'endgames';
    if (themes.has('quietMove') && !solution.captured && !/[+#]$/.test(solution.san)) return 'plan';
    if (motifs.some(motif => themes.has(motif))) return 'bestMove';
    return null;
}

function plausible(move, solution) {
    return (move.from === solution.from ? 3 : 0) + (move.captured ? 3 + values[move.captured] / 2 : 0) +
        (/[+#]$/.test(move.san) ? 3 : 0) + (move.promotion ? 3 : 0);
}

async function calculated(level, topic, game, actions, solution, themes, analyze) {
    if (level >= 3 && solution.san.endsWith('#')) return false;
    if (level >= 3 && topic === 'bestMove' && solution.captured && values[solution.captured] >= 3 &&
        !game.attackers(solution.to, other(solution.color)).length) return false;
    const alternatives = actions.filter(move => move !== solution &&
        (!move.promotion || move.promotion === 'q' || move.to === solution.to) &&
        (topic !== 'plan' || (!move.captured && !/[+#]$/.test(move.san))));
    alternatives.sort((a, b) => plausible(b, solution) - plausible(a, solution));
    const candidates = [solution, ...alternatives.slice(0, 3)];
    if (candidates.length !== 4 || (level >= 3 && plausible(candidates[1], solution) < 3)) return false;
    const defense = topic === 'threat';
    const endgame = topic === 'endgames';
    const viable = lines => {
        const [right, ...wrong] = lines;
        if (!right || wrong.length !== 3 || right.path[0] !== moveKey(solution) || (right.mate && topic === 'plan')) return false;
        const holds = endgame && !right.mate && right.score >= -55 && right.score <= 95;
        return right.score >= (defense || holds ? -55 : 200) && wrong.every(line => line.score <= (defense || holds ? -145 : 115)) &&
            right.score - wrong[0].score >= (level <= 1 ? 155 : 110);
    };
    const prelim = await analyze(game, candidates, level >= 3 ? 7 : 6);
    if (!viable(prelim)) return false;
    const depth = level >= 3 ? 11 : 9;
    const lines = await analyze(game, candidates, depth);
    if (!viable(lines) || lines.some(line => line.depth !== depth)) return false;
    const [right, comparison] = lines;
    const length = [2, 3, 3, 5, 7][level];
    const good = continuation(game, right.path, Math.min(length, right.path.length));
    const bad = continuation(game, comparison.path, Math.min(length, comparison.path.length));
    const mate = right.mate && right.score > 0;
    if (level >= 3 && (good.moves.length < 3 || (mate && right.path.length < 5))) return false;
    if (topic === 'sacrifice' && !good.moves.some((_, index) => points(good.moves.slice(0, index + 1), game.turn()) < 0)) return false;
    const gain = points(good.moves, game.turn());
    const comparisonGain = points(bad.moves, game.turn());
    const [en, bg] = sides[game.turn()];
    const motif = motifs.find(motif => themes.has(motif)) ?? (mate ? 'mate' : defense ? 'hold' : 'conversion');
    const hold = defense || (endgame && right.score <= 95);
    const prompt = hold ? [
        `Which listed move keeps ${en} out of a clearly losing position?`, `Кой от предложените ходове спасява ${bg} от явно загубена позиция?`,
    ] : topic === 'plan' ? [
        `Which quiet move keeps a winning advantage for ${en} after the best reply?`,
        `Кой тих ход запазва печелившото предимство на ${bg} срещу най-силния отговор?`,
    ] : topic === 'sacrifice' ? [
        `Which sacrifice leaves ${en} with a winning advantage?`, `Коя жертва дава на ${bg} печелившо предимство?`,
    ] : [`Which listed move gives ${en} a winning advantage?`, `Кой от предложените ходове дава на ${bg} печелившо предимство?`];
    return add(level, topic, motif, game, prompt, literal(san(solution)), candidates.slice(1).map(move => literal(san(move))), [
        `Best line: ${good.text}${gain > 0 ? ` (gains ${gain} material points in this line)` : ''}. Compare ${bad.text}${comparisonGain < 0 ? ` (loses ${-comparisonGain})` : ''}.`,
        `Най-силно разиграване: ${good.text}${gain > 0 ? ` (печели ${gain} т. материал в този вариант)` : ''}. Сравни с ${bad.text}${comparisonGain < 0 ? ` (губи ${-comparisonGain} т.)` : ''}.`,
    ], mate || (hold && lines.some(line => line.mate)));
}

function copyOpenings() {
    for (const [level, name] of levels.entries()) {
        for (const question of legacy[name].filter(question => question.topic === 'openings')) {
            const opening = question.explanation[0].match(/(?:the |as )([^:.]+)(?=[.:])/i)?.[1] ?? question.moves;
            groups[level].openings.push({ ...question, motif: opening });
        }
    }
}

async function main() {
    copyOpenings();
    const analyze = await engine();
    const input = createInterface({ input: createReadStream(resolve(process.argv[2] || join(__dirname, '../lichess_db_puzzle.csv'))), crlfDelay: Infinity });
    const minimum = [0, 1050, 1280, 1540, 1840];
    const maximum = [1249, 1549, 1849, 2199, Infinity];
    let rowCount = 0;
    for await (const row of input) {
        if (++rowCount > 30000) break;
        const [, fen, moves, rating, , popularity, , rawThemes] = row.split(',');
        if (!(Number(popularity) >= 80)) continue;
        const line = moves.split(' ');
        const game = new Chess(fen);
        play(game, line.shift());
        if (used.has(diagram(game.fen())) || game.isGameOver()) continue;
        const pieces = onBoard(game);
        const actions = legal(game);
        const solution = actions.find(move => moveKey(move) === line[0]);
        const themes = new Set(rawThemes.split(' '));
        // Mechanical questions rotate across tiers and use their own rules, independent of source rating.
        const attempts = levels.map((_, offset) => (rowCount + offset) % levels.length);
        const tasks = {
            boardVision: level => vision(level, game, line, pieces, actions),
            trades: level => trades(level, game, actions, line),
            pawnStructure: level => pawns(level, game, actions, line, pieces),
            rules: level => rules(level, game, line),
            evaluation: level => level <= 2 && evaluation(level, game, pieces, line),
            threat: level => level <= 1 ? simpleDefense(level, game, pieces, actions) : defendAfterMoves(level, game, line),
            plan: level => level <= 1 && planWithTempo(level, game, actions, pieces),
            bestMove: level => level === 0 && easyTactic(game, actions, pieces),
            endgames: level => level <= 1 && endgamePromotion(level, game, actions, pieces),
            sacrifice: level => level === 0 && simpleSacrifice(game, actions),
        };
        for (const level of attempts) {
            if (used.has(diagram(game.fen()))) break;
            const task = solution && Number(rating) >= minimum[level] && Number(rating) <= maximum[level] &&
                engineTopic(level, themes, pieces, solution);
            if (task && room(level, task) && (level < 3 || line.length >= 5 || task === 'threat' || task === 'endgames') &&
                await calculated(level, task, game, actions, solution, themes, analyze)) break;
        }
        for (const level of attempts) {
            if (used.has(diagram(game.fen()))) break;
            const order = Object.keys(tasks).filter(topic => room(level, topic)).sort((a, b) =>
                groups[level][a].length / limits[a] - groups[level][b].length / limits[b]);
            if (order.some(topic => tasks[topic](level))) break;
        }
        if (rowCount % 1000 === 0) process.stderr.write(`Read ${rowCount} positions: ${groups.map(group => Object.values(group).flat().length).join('/')}.\n`);
        if (groups.every(group => ['boardVision', 'bestMove', 'threat', 'trades', 'pawnStructure', 'endgames'].every(topic => group[topic].length >= 22) &&
            group.plan.length + group.evaluation.length >= 22 && group.sacrifice.length >= 10 && group.rules.length >= 10)) break;
    }
    for (const [index, group] of groups.entries()) console.log(levels[index], Object.fromEntries(Object.entries(group).map(([topic, rows]) => [topic, rows.length])));
    for (const [index, group] of groups.entries()) {
        for (const topic of ['boardVision', 'bestMove', 'threat', 'trades', 'pawnStructure', 'endgames']) {
            if (group[topic].length < 8 || !group[topic].some(question => !question.mate)) throw new Error(`${levels[index]} needs more ${topic}: ${group[topic].length}`);
        }
        if (group.plan.length + group.evaluation.length < 8 || group.openings.length < 3) throw new Error(`${levels[index]} has incomplete round coverage`);
    }
    const result = Object.fromEntries(levels.map((level, index) => [level, Object.values(groups[index]).flat()]));
    const output = '{\n' + Object.entries(result).map(([level, rows]) =>
        `  "${level}": [\n${rows.map(question => '    ' + JSON.stringify(question)).join(',\n')}\n  ]`).join(',\n') + '\n}\n';
    writeFileSync(process.argv[3] || join(__dirname, '../src/data/visual-quiz-calibrated.json'), output);
}

main().catch(error => { console.error(error); process.exitCode = 1; });

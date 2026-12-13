/* eslint-disable @typescript-eslint/no-require-imports -- This import tool runs directly with Node. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Chess } = require('chess.js');
const { assertBulgarian } = require('./prepare-bulgarian-openings.cjs');
const { positionNote } = require('./bulgarian-position-notes.cjs');
const { descriptionWithFirstMove } = require('./bulgarian-first-move.cjs');

const openingsDirectory = path.resolve(__dirname, '../openings');
const notesDirectory = path.join(openingsDirectory, 'bulgarian/saved-courses');
const entryPattern = />#(\d+)\s*(?:(?:<!---->)+\s*)?([^<>]*)<\/span>\s*<span[^>]*>([^<]+)<\/span>/g;
const pieceNames = { p: 'пешка', n: 'кон', b: 'офицер', r: 'топ', q: 'дама', k: 'цар' };

function readLines(course) {
  const html = fs.readFileSync(path.join(openingsDirectory, course.source), 'utf8');
  const lines = [...html.matchAll(entryPattern)].map(([, number, , pgn]) => {
    const board = new Chess();
    board.loadPgn(pgn.trim());
    const moves = board.history({ verbose: true });
    assert(moves.length, `${course.slug}: empty source line ${number}`);
    return { number: Number(number), moves };
  });
  assert.equal(lines.length, course.sourceLines, `${course.slug}: source line count`);
  assert.deepEqual(lines.map(line => line.number), Array.from({ length: lines.length }, (_, index) => index + 1));
  return lines;
}

function closingMove(move, playerColor) {
  const board = new Chess(move.after);
  const side = move.color === (playerColor === 'WHITE' ? 'w' : 'b') ? 'Вашият ход' : 'Отговорът на противника';
  if (board.isCheckmate()) return `${side} ${move.san} завършва с мат.`;
  if (move.isKingsideCastle() || move.isQueensideCastle()) {
    return `${side} ${move.san} извежда царя от центъра и включва топа в играта.`;
  }
  if (move.isPromotion()) return `${side} ${move.san} превръща пешката във фигура на ${move.to}.`;
  if (move.isCapture() || move.isEnPassant()) {
    return `${side} ${move.san} взема ${pieceNames[move.captured]}${board.isCheck() ? ' и дава шах' : ''}.`;
  }
  if (board.isCheck()) return `${side} ${move.san} дава шах.`;
  return `${side} ${move.san} поставя ${pieceNames[move.piece]} на ${move.to}.`;
}

function buildPractice(course) {
  assertBulgarian(course.name, `${course.slug}: name`);
  assertBulgarian(course.description, `${course.slug}: description`);
  assert(['BLACK', 'WHITE'].includes(course.playerColor), `${course.slug}: player color`);
  const sourceLines = readLines(course);
  const student = course.playerColor === 'WHITE' ? 'w' : 'b';
  const root = { fen: new Chess().fen(), children: new Map() };
  const paths = new Map();
  for (const line of sourceLines) {
    let node = root;
    const positions = [root];
    for (const move of line.moves) {
      if (!node.children.has(move.lan)) node.children.set(move.lan, { fen: move.after, move, children: new Map() });
      node = node.children.get(move.lan);
      assert.equal(node.fen, move.after);
      positions.push(node);
    }
    node.sourceLine ??= line;
    paths.set(line.number, positions);
  }

  const terminalLines = sourceLines.filter(line => {
    const node = paths.get(line.number).at(-1);
    return node.children.size === 0 && node.sourceLine === line;
  });
  assert.equal(terminalLines.length, course.terminalLines, `${course.slug}: terminal line count`);
  const lineNumbers = new Map(terminalLines.map((line, index) => [line.number, index + 1]));
  const sections = new Map();
  for (const [ply, move, title, explanation] of course.sections || []) {
    const key = `${ply} ${move}`;
    assert(!sections.has(key), `${course.slug}: repeated section ${key}`);
    assert(sourceLines.some(line => line.moves[ply - 1]?.san === move), `${course.slug}: unknown section ${key}`);
    assertBulgarian(title, `${course.slug}: section title`);
    assertBulgarian(explanation, `${course.slug}: section explanation`);
    sections.set(key, { title, explanation });
  }
  const closingNotes = new Map();
  for (const [line, title, explanation] of course.closings || []) {
    assert(lineNumbers.has(line) && !closingNotes.has(line), `${course.slug}: invalid closing line ${line}`);
    assertBulgarian(title, `${course.slug}: title for line ${line}`);
    if (explanation !== undefined) assertBulgarian(explanation, `${course.slug}: closing for line ${line}`);
    closingNotes.set(line, { title, explanation });
  }
  const hints = new Map();
  for (const [line, ply, san, note] of course.hints || []) {
    const position = paths.get(line)?.[ply - 1];
    const move = sourceLines[line - 1]?.moves[ply - 1];
    assert(position && move?.san === san && move.color === student, `${course.slug}: invalid hint at line ${line}, ply ${ply} (${san})`);
    assert(!hints.has(position), `${course.slug}: repeated hint at line ${line}, ply ${ply}`);
    hints.set(position, note);
  }

  let nodeCount = 0;
  let noteCount = 0;
  function serialize(node) {
    const id = `${course.slug}-${++nodeCount}`;
    const moves = [...node.children.values()].map(child => child.move);
    const lineNumber = moves.length ? null : lineNumbers.get(node.sourceLine.number);
    let notes = hints.get(node) || '';
    if (lineNumber) {
      const { sourceLine, move } = node;
      const reviewed = closingNotes.get(sourceLine.number);
      const section = sourceLine.moves.reduce((match, candidate, index) =>
        sections.get(`${index + 1} ${candidate.san}`) || match, null);
      const title = reviewed?.title || `${section?.title || course.shortName || course.name} — вариант ${lineNumber}`;
      const explanation = reviewed?.explanation || `${closingMove(move, course.playerColor)} ${section?.explanation || course.plan}`;
      assert(explanation.trim(), `${course.slug}: missing closing explanation for line ${lineNumber}`);
      notes = `${title}. ${explanation}`;
    } else if (node.fen.split(' ')[1] === student && !notes) {
      const continuations = new Map([[node.fen, moves]]);
      for (const child of node.children.values()) {
        continuations.set(child.fen, [...child.children.values()].map(reply => reply.move));
      }
      notes = positionNote(node.fen, continuations, student, '').text;
    }
    if (notes) {
      assertBulgarian(notes, `${course.slug}: ${id}`);
      noteCount++;
    }
    return {
      id,
      fen: node.fen,
      move: node.move?.lan || null,
      notes,
      lineNumber,
      children: [...node.children.values()].map(serialize),
    };
  }

  const tree = serialize(root);
  if (student === 'w') assert(tree.notes, `${course.slug}: missing starting hint`);
  for (const line of sourceLines) {
    let node = tree;
    for (const move of line.moves) {
      const child = node.children.find(candidate => candidate.move === move.lan);
      const board = new Chess(node.fen);
      board.move({ from: move.from, to: move.to, promotion: move.promotion });
      assert.equal(child?.fen, board.fen(), `${course.slug}: line ${line.number}, ${move.san}`);
      if (board.turn() === student && child.children.length) {
        assert(child.notes, `${course.slug}: missing hint after ${move.san} on line ${line.number}`);
      }
      node = child;
    }
    if (lineNumbers.has(line.number)) {
      assert.equal(node.lineNumber, lineNumbers.get(line.number));
      assert(node.notes, `${course.slug}: unannotated ending ${line.number}`);
    }
  }
  return {
    slug: course.slug,
    name: course.name,
    description: descriptionWithFirstMove(course.description, course.playerColor, tree),
    playerColor: course.playerColor,
    source: course.source,
    sourceLineCount: sourceLines.length,
    counts: { lines: terminalLines.length, nodes: nodeCount, notes: noteCount },
    tree,
  };
}

const [batch, output] = process.argv.slice(2);
assert(['slav', 'queue', 'next-ten', 'review-ten'].includes(batch) && output, 'Usage: node scripts/prepare-saved-opening-practices.cjs <slav|queue|next-ten|review-ten> <output.json>');
const courses = JSON.parse(fs.readFileSync(path.join(notesDirectory, `${batch}.json`), 'utf8'));
const practices = courses.map(buildPractice);
fs.writeFileSync(output, JSON.stringify({ formatVersion: 1, language: 'bg', coachLichessId: 'roshavi4ak', practices }) + '\n');
for (const { name, sourceLineCount, counts } of practices) {
  console.log(`${name}: ${counts.lines}/${sourceLineCount} numbered lines, ${counts.nodes} nodes, ${counts.notes} notes`);
}

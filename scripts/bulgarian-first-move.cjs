/* eslint-disable @typescript-eslint/no-require-imports -- Opening preparation runs directly with Node. */
const assert = require('node:assert/strict');
const { Chess } = require('chess.js');

function moveLabel(position, child) {
    const board = new Chess(position.fen);
    const prefix = `${board.moveNumber()}${board.turn() === 'w' ? '.' : '...'}`;
    const { move } = child;
    const played = board.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
    assert.equal(board.fen(), child.fen, `Invalid first-move position after ${played.san}`);
    return `${prefix} ${played.san}`;
}

function descriptionWithFirstMove(description, playerColor, tree) {
    assert(['WHITE', 'BLACK'].includes(playerColor), 'Expected the practice player color');
    const student = playerColor === 'WHITE' ? 'w' : 'b';
    const firstMoves = position => {
        assert(position.children.length, 'Expected a playable first move');
        return position.children.map(child => moveLabel(position, child)).join(' или ');
    };
    const instruction = new Chess(tree.fen).turn() === student
        ? `Започнете с ${firstMoves(tree)}.`
        : tree.children.map(reply => `След ${moveLabel(tree, reply)} играйте ${firstMoves(reply)}.`).join(' ');
    assert(instruction, 'Expected an opening position for the student');
    const prose = description?.trim() || '';
    if (prose === instruction || prose.startsWith(`${instruction} `)) return prose;
    return prose ? `${instruction} ${prose}` : instruction;
}

module.exports = { descriptionWithFirstMove };

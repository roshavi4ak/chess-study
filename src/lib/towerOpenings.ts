// The openings of the monster tower: three short lines each, with one tip for every move the child plays.
// Bulgarian and English stand side by side, like in the visual quiz.

export type TowerText = readonly [en: string, bg: string];

export interface TowerLine {
    name: TowerText;
    san: string; // The whole line, both sides
    tips: TowerText[]; // One for each of the child's own moves
}

export interface TowerOpening {
    id: string;
    name: TowerText;
    side: "w" | "b";
    lines: [TowerLine, TowerLine, TowerLine];
}

const T = {
    e4: ["Take the centre with the king's pawn.", "Заеми центъра с пешката пред царя."],
    d4: ["Take the centre with the queen's pawn.", "Заеми центъра с пешката пред царицата."],
    knightAttacks: ["Bring out a knight and attack the pawn.", "Развий кон и нападни пешката."],
    castle: ["Hide your king by castling.", "Скрий царя с рокада."],
    aimF7: ["Aim the bishop at the weak square f7.", "Насочи офицера към слабото поле f7."],
    supportCentre: ["Support the centre.", "Подкрепи центъра."],
    supportWithPawn: ["Support the centre with a pawn.", "Подкрепи центъра с пешка."],
    attackGuard: ["Attack the knight that guards the centre.", "Нападни коня, който пази центъра."],
    offerPawn: ["Offer a pawn to open the centre.", "Предложи пешка, за да отвориш центъра."],
    knightToCentre: ["Bring a knight towards the centre.", "Развий кон към центъра."],
    openCentre: ["Open the centre right away.", "Отвори центъра веднага."],
    knightTakes: ["Take the pawn with your knight.", "Вземи пешката с коня."],
    bishopOut: ["Bring the bishop out before you close it in.", "Изведи офицера, преди да го затвориш."],
    sideStrike: ["Attack the centre from the side.", "Нападни центъра отстрани."],
    sidePunch: ["Hit the centre from the side.", "Удари в центъра отстрани."],
    guardE5: ["Guard the square e5.", "Пази полето e5."],
    tradeWing: ["Trade off your wing pawn.", "Размени пешката от крилото."],
    prepareStrike: ["Get ready to hit the centre.", "Подготви удар в центъра."],
    attackWhitePawn: ["Attack the white pawn.", "Нападни бялата пешка."],
    pinKnight: ["Pin the knight with your bishop.", "Свържи коня с офицера."],
    stopE4: ["Bring out a knight and stop e4.", "Развий кон и спри e4."],
    roomG7: ["Make room for the bishop on g7.", "Направи място за офицера на g7."],
    longDiagonal: ["The bishop looks down the long diagonal.", "Офицерът гледа по дългия диагонал."],
    stopE5: ["Stop the white pawn from reaching e5.", "Спри бялата пешка на e5."],
    recapture: ["Take the pawn back.", "Вземи пешката обратно."],
    secondKnight: ["Bring out your second knight too.", "Развий и втория кон."],
    hitCentre: ["Hit the centre.", "Удари в центъра."],
} satisfies Record<string, TowerText>;

const line = (en: string, bg: string, san: string, ...tips: TowerText[]): TowerLine => ({ name: [en, bg], san, tips });

export const TOWER_OPENINGS: TowerOpening[] = [
    {
        id: "italian", name: ["Italian Game", "Италианска партия"], side: "w", lines: [
            line("Quiet Game", "Тиха игра", "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3", T.e4, T.knightAttacks, T.aimF7, ["Prepare the pawn move d4.", "Подготви пешката за d4."], T.supportCentre),
            line("Two Knights Defense", "Защита с два коня", "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O", T.e4, T.knightAttacks, T.aimF7, ["Protect the pawn on e4.", "Защити пешката на e4."], T.castle),
            line("Evans Gambit", "Гамбит Еванс", "e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3", T.e4, T.knightAttacks, T.aimF7, ["Give a pawn to win time.", "Подари пешка, за да спечелиш време."], ["Attack the bishop and prepare d4.", "Нападни офицера и подготви d4."]),
        ],
    },
    {
        id: "ruyLopez", name: ["Ruy Lopez", "Испанска партия"], side: "w", lines: [
            line("Main line", "Главен вариант", "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O", T.e4, T.knightAttacks, T.attackGuard, ["Keep the bishop and the pressure.", "Запази офицера и натиска."], T.castle),
            line("Exchange line", "Разменен вариант", "e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O", T.e4, T.knightAttacks, T.attackGuard, ["Trade your bishop for the knight.", "Размени офицера за коня."], T.castle),
            line("Berlin Defense", "Берлинска защита", "e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4", T.e4, T.knightAttacks, T.attackGuard, T.castle, ["Hit the centre. Black's king is still there.", "Удари в центъра. Черният цар още е там."]),
        ],
    },
    {
        id: "queensGambit", name: ["Queen's Gambit", "Дамски гамбит"], side: "w", lines: [
            line("Declined", "Отказан гамбит", "d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3", T.d4, T.offerPawn, T.knightToCentre, T.pinKnight, T.supportCentre),
            line("Accepted", "Приет гамбит", "d4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4", T.d4, T.offerPawn, ["Bring out a knight and stop e5.", "Развий кон и спри e5."], ["Open the bishop's path to c4.", "Отвори пътя на офицера към c4."], T.recapture),
            line("Slav Defense", "Славянска защита", "d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4", T.d4, T.offerPawn, T.knightToCentre, T.secondKnight, ["Stop the black pawn from reaching b5.", "Спри черната пешка на b5."]),
        ],
    },
    {
        id: "scotch", name: ["Scotch Game", "Шотландска партия"], side: "w", lines: [
            line("Classical line", "Класически вариант", "e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3", T.e4, T.knightAttacks, T.openCentre, T.knightTakes, ["Protect the knight in the centre.", "Защити коня в центъра."]),
            line("Four Knights line", "Вариант с четири коня", "e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nc3", T.e4, T.knightAttacks, T.openCentre, T.knightTakes, ["Bring out a knight and protect e4.", "Развий кон и защити e4."]),
            line("Scotch Gambit", "Шотландски гамбит", "e4 e5 Nf3 Nc6 d4 exd4 Bc4 Bc5 c3", T.e4, T.knightAttacks, T.openCentre, ["Bring out the bishop instead of taking the pawn.", "Развий офицера, вместо да вземеш пешката."], ["Offer one more pawn.", "Предложи още една пешка."]),
        ],
    },
    {
        id: "london", name: ["London System", "Лондонска система"], side: "w", lines: [
            line("Against c5", "Срещу c5", "d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2", T.d4, T.bishopOut, T.supportWithPawn, ["Build a strong pawn triangle.", "Направи здрав триъгълник от пешки."], ["Bring the knight out behind the pawns.", "Развий коня зад пешките."]),
            line("Against g6", "Срещу g6", "d4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O h3", T.d4, T.bishopOut, T.supportWithPawn, T.knightToCentre, ["Make a hiding place for the bishop.", "Направи скривалище за офицера."]),
            line("Against Bf5", "Срещу Bf5", "d4 d5 Bf4 Nf6 e3 Bf5 c4 e6 Nc3", T.d4, T.bishopOut, T.supportWithPawn, T.sidePunch, ["Bring out a knight and press on d5.", "Развий кон и натисни d5."]),
        ],
    },
    {
        id: "sicilian", name: ["Sicilian Defense", "Сицилианска защита"], side: "b", lines: [
            line("Najdorf", "Найдорф", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6", T.sideStrike, T.guardE5, T.tradeWing, T.knightAttacks, ["Keep the white pieces off b5.", "Не пускай белите фигури на b5."]),
            line("Dragon", "Дракон", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6", T.sideStrike, T.guardE5, T.tradeWing, T.knightAttacks, T.roomG7),
            line("Sveshnikov", "Свешников", "e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5", T.sideStrike, T.knightToCentre, T.tradeWing, T.knightAttacks, ["Chase the knight out of the centre.", "Прогони коня от центъра."]),
        ],
    },
    {
        id: "french", name: ["French Defense", "Френска защита"], side: "b", lines: [
            line("Classical line", "Класически вариант", "e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7", T.prepareStrike, T.attackWhitePawn, ["Attack the pawn once more.", "Нападни пешката още веднъж."], ["Free the knight from the pin.", "Освободи коня от свързването."], ["Step back and prepare c5.", "Отстъпи и подготви c5."]),
            line("Winawer line", "Вариант Винавер", "e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+", T.prepareStrike, T.attackWhitePawn, T.pinKnight, T.sidePunch, ["Trade your bishop for the knight.", "Размени офицера за коня."]),
            line("Line with e5", "Вариант с e5", "e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6", T.prepareStrike, T.attackWhitePawn, T.sidePunch, ["Bring out a knight and press on d4.", "Развий кон и натисни d4."], ["Press on d4 and b2 with your queen.", "Натисни d4 и b2 с царицата."]),
        ],
    },
    {
        id: "caroKann", name: ["Caro-Kann Defense", "Защита Каро-Кан"], side: "b", lines: [
            line("Classical line", "Класически вариант", "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6", T.prepareStrike, T.attackWhitePawn, ["Trade in the centre.", "Размени в центъра."], ["Bring out the bishop and attack the knight.", "Изведи офицера и нападни коня."], ["Keep the bishop on its diagonal.", "Запази офицера на диагонала."]),
            line("Line with e5", "Вариант с e5", "e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5", T.prepareStrike, T.attackWhitePawn, T.bishopOut, ["Make the centre solid.", "Затвърди центъра."], T.sidePunch),
            line("Exchange line", "Разменен вариант", "e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6", T.prepareStrike, T.attackWhitePawn, T.recapture, ["Bring out a knight and attack d4.", "Развий кон и нападни d4."], T.secondKnight),
        ],
    },
    {
        id: "kingsIndian", name: ["King's Indian Defense", "Староиндийска защита"], side: "b", lines: [
            line("Classical line", "Класически вариант", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O", T.stopE4, T.roomG7, T.longDiagonal, T.stopE5, T.castle),
            line("Sämisch line", "Вариант Земиш", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 e5", T.stopE4, T.roomG7, T.longDiagonal, T.stopE5, T.castle, T.hitCentre),
            line("Four Pawns Attack", "Атака на четирите пешки", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 O-O Nf3 c5", T.stopE4, T.roomG7, T.longDiagonal, T.stopE5, T.castle, T.sidePunch),
        ],
    },
];

export const findTowerOpening = (id: string) => TOWER_OPENINGS.find(opening => opening.id === id);

// "1. e4 c5 2. Nf3": the move number never separates from White's move at the end of a row.
export const numberedLine = (san: string) => san.split(" ").map((move, index) => index % 2 ? move : `${index / 2 + 1}.\u00a0${move}`).join(" ");

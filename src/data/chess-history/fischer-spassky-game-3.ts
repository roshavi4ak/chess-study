import type { AnnotatedGameSource } from "../../lib/annotatedGame";
import type { HistoryReplay } from "../../lib/chessHistory";

const notes: Record<number, AnnotatedGameSource["positions"][number]> = {
    0: {
        en: ["Spassky leads the match 2–0 and has White. Fischer chooses the Modern Benoni, an opening that gives both players chances to attack."],
        bg: ["Спаски води с 2:0 и играе с белите. Фишер избира Модерния Бенони — защита, която дава шансове за атака и на двамата."],
    },
    22: {
        en: ["Look at the bishop on e2. It can take the knight on h5. Play the next two half-moves to see what Fischer gets in return."],
        bg: ["Погледни офицера на e2. Той може да вземе коня на h5. Направи следващите два полухода, за да видиш какво получава Фишер в замяна."],
    },
    24: {
        en: ["Fischer has two pawns on the h-file, but the g-file is now clear of his own pawns. He also still has both bishops."],
        bg: ["Фишер има две пешки по линията h, но по линията g вече няма черна пешка. Освен това той запазва и двата си офицера."],
    },
    28: {
        en: ["The queen comes to h4. The knight move to h5 helped clear the diagonal from d8 to h4, bringing the queen close to the white king."],
        bg: ["Дамата идва на h4. Ходът на коня към h5 помага да се освободи диагоналът от d8 до h4, по който дамата се приближава до белия цар."],
    },
    52: {
        en: ["The pawn on c4 is passed because no white pawn can stop it from its own file or a neighboring file. The pawn on b5 protects it."],
        bg: ["Пешката на c4 е проходна. Няма бяла пешка, която да я спре по същата или по съседна линия. Пешката на b5 я пази."],
    },
    68: {
        en: ["Both pairs of rooks have come off the board. Fischer still has the passed c-pawn, and his queen is active in the center."],
        bg: ["И четирите топа са разменени. Фишер запазва проходната пешка по линията c, а дамата му заема активна позиция в центъра."],
    },
    82: {
        en: ["The bishop gives check and the queen attacks b4. Spassky resigned here. Fischer had beaten him for the first time, and Spassky’s match lead was down to 2–1."],
        bg: ["Офицерът дава шах, а дамата напада пешката на b4. Спаски се предава. Фишер го побеждава за пръв път и намалява преднината му на 2:1."],
    },
};

export const fischerSpasskyGame3: HistoryReplay = {
    id: "game-3",
    title: { en: "Game 3 · The back-room game", bg: "Партия 3 · Двубоят в малката зала" },
    intro: {
        en: "See how Fischer won with Black in the room behind the main hall. Start with the knight on h5, then follow how he created a passed pawn and used it to keep Spassky under pressure.",
        bg: "Виж как Фишер печели с черните в малката зала зад основната. Започни с хода на коня към h5 и проследи как Фишер създава проходна пешка и поддържа натиска върху Спаски.",
    },
    whitePlayer: 1,
    game: {
        pgn: `[Event "World Chess Championship"]
[Site "Reykjavík"]
[Date "1972.07.16"]
[Round "3"]
[White "Boris Spassky"]
[Black "Bobby Fischer"]
[Result "0-1"]

1. d4 Nf6 2. c4 e6 3. Nf3 c5 4. d5 exd5 5. cxd5 d6 6. Nc3 g6
7. Nd2 Nbd7 8. e4 Bg7 9. Be2 O-O 10. O-O Re8 11. Qc2 Nh5
12. Bxh5 gxh5 13. Nc4 Ne5 14. Ne3 Qh4 15. Bd2 Ng4 16. Nxg4 hxg4
17. Bf4 Qf6 18. g3 Bd7 19. a4 b6 20. Rfe1 a6 21. Re2 b5
22. Rae1 Qg6 23. b3 Re7 24. Qd3 Rb8 25. axb5 axb5 26. b4 c4
27. Qd2 Rbe8 28. Re3 h5 29. R3e2 Kh7 30. Re3 Kg8 31. R3e2 Bxc3
32. Qxc3 Rxe4 33. Rxe4 Rxe4 34. Rxe4 Qxe4 35. Bh6 Qg6 36. Bc1 Qb1
37. Kf1 Bf5 38. Ke2 Qe4+ 39. Qe3 Qc2+ 40. Qd2 Qb3 41. Qd4 Bd3+ 0-1`,
        positions: Array.from({ length: 83 }, (_, ply) => notes[ply] ?? { en: [], bg: [] }),
    },
    keyMoves: [
        { ply: 22, label: { en: "11...Nh5 · The surprise", bg: "11...Nh5 · Изненадата" } },
        { ply: 52, label: { en: "26...c4 · The passed pawn", bg: "26...c4 · Проходната пешка" } },
        { ply: 82, label: { en: "41...Bd3+ · The final check", bg: "41...Bd3+ · Последният шах" } },
    ],
};

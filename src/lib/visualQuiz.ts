import { Chess } from "chess.js";
import type { VisualQuizLevel, VisualQuizTopic } from "./visualQuizLevels";

export type QuizText = readonly [en: string, bg: string];
type Text = QuizText;
type Choices = readonly [Text, Text, Text, Text];
export interface QuizQuestion {
    topic: VisualQuizTopic;
    fen: string;
    prompt: Text;
    choices: Choices;
    correct: 0 | 1 | 2 | 3;
    explanation: Text;
    moves?: string;
}
export type QuizQuestionView = Omit<QuizQuestion, "correct" | "explanation">;

function notation(value: string): Text { return [value, value]; }

function opening(
    line: string,
    choices: Choices,
    correct: QuizQuestion["correct"],
    explanation: Text,
): QuizQuestion {
    const game = new Chess();
    game.loadPgn(line);
    return { topic: "openings", fen: game.fen(), moves: line, prompt: ["Which opening is shown?", "Кой дебют е показан?"], choices, correct, explanation };
}

const italian: Text = ["Italian Game", "Италианска партия"];
const french: Text = ["French Defense", "Френска защита"];
const sicilian: Text = ["Sicilian Defense", "Сицилианска защита"];
const spanish: Text = ["Ruy Lopez (Spanish Game)", "Испанска партия"];
const caroKann: Text = ["Caro-Kann Defense", "Защита Каро-Кан"];
const whiteWins: Text = ["White can force a win", "Белите могат да спечелят форсирано"];
const blackWins: Text = ["Black can force a win", "Черните могат да спечелят форсирано"];
const draw: Text = ["Draw", "Реми"];
const stalemate: Text = ["Stalemate", "Пат"];

export const VISUAL_QUIZ_QUESTIONS: Record<VisualQuizLevel, readonly QuizQuestion[]> = {
    easy: [
        {
            topic: "boardVision", fen: "6k1/8/8/8/2B5/1P3N2/6PP/R5K1 w - - 0 1",
            prompt: ["Which of these white pieces is unguarded?", "Коя от тези бели фигури е незащитена?"],
            choices: [["Bishop on c4", "Офицерът на c4"], ["Rook on a1", "Топът на a1"], ["Knight on f3", "Конят на f3"], ["Pawn on h2", "Пешката на h2"]], correct: 1,
            explanation: ["Nothing guards the rook. The b3-pawn guards c4, the g2-pawn guards f3, and the king guards h2.", "Топът е незащитен. Пешката на b3 пази c4, пешката на g2 пази f3, а царят пази h2."],
        },
        {
            topic: "boardVision", fen: "4r1k1/8/8/8/8/2B5/4NPPP/R3K3 w - - 0 1",
            prompt: ["Which white piece is pinned to its king?", "Коя бяла фигура е свързана към царя си?"],
            choices: [["Rook on a1", "Топът на a1"], ["Bishop on c3", "Офицерът на c3"], ["Pawn on f2", "Пешката на f2"], ["Knight on e2", "Конят на e2"]], correct: 3,
            explanation: ["Moving the knight would expose the white king to the black rook along the e-file.", "Ако конят се премести, черният топ ще даде шах на белия цар по линията e."],
        },
        opening("1. e4 c5", [sicilian, french, italian, caroKann], 0, ["Black's 1...c5 against 1.e4 starts the Sicilian Defense.", "Ходът 1...c5 срещу 1.e4 е началото на Сицилианската защита."]),
        {
            topic: "evaluation", fen: "6k1/5pp1/8/8/8/8/5PP1/3Q2K1 w - - 0 1",
            prompt: ["Who is ahead in material, and by how much?", "Кой има материално предимство и с колко?"],
            choices: [["Black by a pawn", "Черните с една пешка"], ["Both have equal material", "Материалът е равен"], ["White by a queen", "Белите с една дама"], ["White by a bishop", "Белите с един офицер"]], correct: 2,
            explanation: ["Both sides have two pawns. White also has a queen.", "И двете страни имат по две пешки. Белите имат и дама."],
        },
    ],
    medium: [
        {
            topic: "rules", fen: "4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1",
            prompt: ["White's king and rooks have never moved. Which castling move is legal?", "Белият цар и двата бели топа не са местени. Коя рокада е разрешена?"],
            choices: [["Only kingside", "Само къса"], ["Only queenside", "Само дълга"], ["Both sides", "И двете"], ["Neither side", "Нито една"]], correct: 1,
            explanation: ["The black rook attacks f1, so the white king cannot cross it. The queenside route is safe.", "Черният топ атакува f1 и царят не може да премине през това поле. Дългата рокада е разрешена."],
        },
        {
            topic: "bestMove", fen: "7k/5Q2/6K1/8/8/8/8/8 w - - 0 1",
            prompt: ["Which of these moves gives mate in one?", "Кой от тези ходове дава мат в един ход?"],
            choices: [notation("Qe7"), notation("Qc7"), notation("Qb7"), notation("Qg7")], correct: 3,
            explanation: ["Qg7 is checkmate. The white king protects the queen and the black king has no escape.", "Qg7 е мат. Белият цар пази дамата, а черният цар няма свободно поле."],
        },
        {
            topic: "rules", fen: "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1",
            prompt: ["Black has the move. What is the result?", "Черните са на ход. Какъв е резултатът?"],
            choices: [stalemate, ["Checkmate", "Мат"], ["Black can move to g8", "Черните могат да играят Kg8"], ["Black can move to h7", "Черните могат да играят Kh7"]], correct: 0,
            explanation: ["Black has no legal move and the king on h8 is not in check. That is stalemate.", "Черните нямат разрешен ход, а царят на h8 не е в шах. Това е пат."],
        },
        opening("1. e4 e5 2. Nf3 Nc6 3. Bb5", [italian, french, spanish, sicilian], 2, ["3.Bb5 identifies the Ruy Lopez. The Italian Game starts with 3.Bc4 instead.", "3.Bb5 е Испанска партия. Италианската партия започва с 3.Bc4." ]),
        {
            topic: "threat", fen: "4r1k1/5ppp/8/8/8/8/5PPP/RN4K1 w - - 0 1",
            prompt: ["If White ignores the threat, which checkmate is Black planning?", "Ако белите пренебрегнат заплахата, какъв мат подготвят черните?"],
            choices: [notation("...Re3"), notation("...Re7"), notation("...Re1"), notation("...Rd8")], correct: 2,
            explanation: ["...Re1# would trap the king on the back rank. White can prepare an escape square before the rook arrives.", "...Re1# е мат на последния хоризонтал. Белите могат предварително да освободят поле за царя."],
        },
    ],
    hard: [
        {
            topic: "sacrifice", fen: "5r1k/6pp/4Q2N/8/8/8/8/K7 w - - 0 1",
            prompt: ["Is 1.Qg8+ a sound queen sacrifice?", "Правилна ли е жертвата на дама с 1.Qg8+?"],
            choices: [["No, Black can take with the king", "Не, черният цар може да вземе"], ["Yes, it forces mate", "Да, води до форсиран мат"], ["No, the rook escapes with check", "Не, топът се измъква с шах"], ["It leads to stalemate", "Води до пат"]], correct: 1,
            explanation: ["After 1.Qg8+ the knight guards g8. Black must play 1...Rxg8 and 2.Nf7# is smothered mate.", "След 1.Qg8+ конят пази g8. Черните са принудени да играят 1...Rxg8 и следва задушен мат с 2.Nf7#."],
        },
        {
            topic: "rules", fen: "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2",
            prompt: ["Black just played …d7–d5. Which capture is legal now?", "Черните току-що играха …d7–d5. Кое вземане е разрешено сега?"],
            choices: [notation("exd5"), notation("exf6"), ["No capture", "Няма вземане"], notation("exd6")], correct: 3,
            explanation: ["White can capture en passant on d6 only on the move immediately following …d7–d5.", "Белите могат да вземат ан пасан на d6 само непосредствено след …d7–d5."],
        },
        {
            topic: "bestMove", fen: "4r1k1/5ppp/8/8/8/8/5PPP/3QR1K1 w - - 0 1",
            prompt: ["White considered 1.h3. Which listed move gives the fastest win?", "Белите обмислят 1.h3. Кой от предложените ходове печели най-бързо?"],
            choices: [notation("Rxe8"), notation("Re3"), notation("h3"), notation("Qd2")], correct: 0,
            explanation: ["1.Rxe8# is back-rank mate. Black's own pawns block the king's escape.", "1.Rxe8# е мат на последния хоризонтал. Собствените пешки на черните пречат на царя да избяга."],
        },
        {
            topic: "pawnStructure", fen: "6k1/5ppp/8/8/2P5/2P5/P4PPP/6K1 w - - 0 1",
            prompt: ["How would you describe White’s pawns on the c-file?", "Какви са белите пешки по линията c?"],
            choices: [["Connected", "Свързани"], ["Isolated but not doubled", "Изолирани, но не сдвоени"], ["Doubled and isolated", "Сдвоени и изолирани"], ["Doubled and supported by a b-pawn", "Сдвоени и подкрепени от пешка по b"]], correct: 2,
            explanation: ["They share a file, and White has no pawn on either neighboring file to support them.", "Те са на една и съща линия, а белите нямат пешки на съседните линии, които да ги подкрепят."],
        },
        {
            topic: "sacrifice", fen: "r2r2k1/5ppp/8/3Q4/8/8/8/6K1 w - - 0 1",
            prompt: ["White wants to play 1.Qxd8+. Is it a sound sacrifice?", "Белите искат да играят 1.Qxd8+. Правилна ли е жертвата?"],
            choices: [["Yes, it is checkmate", "Да, това е мат"], ["Yes, it wins both rooks", "Да, печели и двата топа"], ["No, Black trades a rook for the queen", "Не, черните разменят топ за дамата"], ["No, White is in check", "Не, белият цар е в шах"]], correct: 2,
            explanation: ["After 1.Qxd8+ Rxd8, Black still has a rook and White has only a king.", "След 1.Qxd8+ Rxd8 черните все още имат топ, а белите остават само с цар."],
        },
        {
            topic: "trades", fen: "r1q3k1/5ppp/8/8/8/1N6/2Q1RPPP/6K1 w - - 0 1",
            prompt: ["Should White trade queens with Qxc8+ to simplify a material lead?", "Да разменят ли белите дамите с Qxc8+, за да опростят позицията при материално предимство?"],
            choices: [["Yes, White keeps the extra knight after Rxc8", "Да, след Rxc8 белите запазват коня в повече"], ["No, Black recaptures with the king", "Не, черният цар взема обратно"], ["No, White loses a rook in the exchange", "Не, белите губят топ при размяната"], ["Yes, White wins the queen outright", "Да, белите печелят дамата чисто"]], correct: 0,
            explanation: ["After Qxc8+ Rxc8, both queens are off the board and White still has a knight more.", "След Qxc8+ Rxc8 и двете дами напускат дъската, а белите запазват коня в повече."],
        },
    ],
    "very-hard": [
        {
            topic: "endgames", fen: "8/4k3/8/4K3/4P3/8/8/8 w - - 0 1",
            prompt: ["How does the result change if Black has the first move instead?", "Как ще се промени резултатът, ако черните са първи на ход?"],
            choices: [["Draw in both cases", "Реми и в двата случая"], ["White wins in both cases", "Белите печелят и в двата случая"], ["White wins only when White moves first", "Белите печелят само ако са първи на ход"], ["White wins only when Black moves first", "Белите печелят само ако черните са първи на ход"]], correct: 3,
            explanation: ["With White to move, Black can hold the opposition and draw. If Black moves first, White can enter on the other side.", "Ако белите са на ход, черните могат да запазят опозицията и да направят реми. Ако черните са първи, белият цар може да проникне от другата страна."],
        },
        opening("1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6", [["Sicilian Najdorf", "Сицилианска защита, вариант Найдорф"], ["Sicilian Dragon", "Сицилианска защита, вариант Дракон"], ["Sicilian Scheveningen", "Сицилианска защита, вариант Схевенинген"], ["Sicilian Sveshnikov", "Сицилианска защита, вариант Свешников"]], 0, ["5...a6 marks the Najdorf move order. 5...g6 would lead to the Dragon.", "5...a6 определя вариант Найдорф. С 5...g6 се получава вариант Дракон."]),
        {
            topic: "evaluation", fen: "k7/8/PK6/8/8/8/8/2B5 w - - 0 1",
            prompt: ["White is a bishop and a pawn up. What is the result with best play?", "Белите имат офицер и пешка повече. Какъв е резултатът при най-добра игра?"],
            choices: [whiteWins, draw, blackWins, stalemate], correct: 1,
            explanation: ["Black can stay in the a8 corner. White's bishop cannot control the promotion square for the rook pawn.", "Черният цар може да остане в ъгъла a8. Белият офицер не може да контролира полето за произвеждане на крайната пешка."],
        },
        {
            topic: "plan", fen: "7k/8/8/8/8/8/3R2K1/8 w - - 0 1",
            prompt: ["Which long-term plan can force checkmate from here?", "Кой дългосрочен план води до форсиран мат от тази позиция?"],
            choices: [["Bring the king closer and use the rook to restrict the black king", "Приближи царя и ограничи черния цар с топа"], ["Give checks with the rook while the king stays on g2", "Давай шахове с топа, докато царят стои на g2"], ["Bring the kings into adjacent squares", "Приближи царете на съседни полета"], ["Trade the rook for a lone king endgame", "Размени топа и остани само с цар"]], correct: 0,
            explanation: ["The rook confines the enemy king. White's king must help take away escape squares so the rook can give the final check.", "Топът ограничава противниковия цар. Белият цар помага да се отнемат полетата за бягство, за да може топът да даде последния шах."],
        },
        {
            topic: "rules", fen: "4k3/8/8/4KPpr/8/8/8/8 w - g6 0 2",
            prompt: ["Black just played …g7–g5. What happens if White tries fxg6 en passant?", "Черните току-що играха …g7–g5. Какво става, ако белите опитат fxg6 ан пасан?"],
            choices: [["Legal, and it gives check", "Разрешено е и дава шах"], ["Legal, because the rook is blocked", "Разрешено е, защото топът е блокиран"], ["Illegal, because it exposes White's king", "Забранено е, защото белият цар остава в шах"], ["Illegal, because Black moved only one square", "Забранено е, защото черните са местили само с едно поле"]], correct: 2,
            explanation: ["Both pawns disappear from the fifth rank on that capture. The rook on h5 would then attack the king on e5.", "При това вземане и двете пешки напускат петия хоризонтал. Топът на h5 би атакувал царя на e5."],
        },
    ],
    expert: [
        {
            topic: "endgames", fen: "8/2P5/8/8/3r4/8/2K5/k7 w - - 0 1",
            prompt: ["In Saavedra’s study, which promotion preserves the win?", "Кое произвеждане запазва победата в етюда на Сааведра?"],
            choices: [notation("c8=Q"), notation("c8=N"), notation("c8=R"), notation("c8=B")], correct: 2,
            explanation: ["After 1.c8=Q Rc4+ 2.Qxc4 Black is stalemated. 1.c8=R threatens Ra8#; after 1...Ra4, 2.Kb3 threatens both mate and the rook.", "След 1.c8=Q Rc4+ 2.Qxc4 черните са в пат. 1.c8=R заплашва Ra8#; след 1...Ra4 ходът 2.Kb3 заплашва и мат, и топа."],
        },
        {
            topic: "bestMove", fen: "7K/8/k1P5/7p/8/8/8/8 w - - 0 1",
            prompt: ["In Réti’s study, which move is the only one that saves a draw?", "Кой е единственият ход, който спасява ремито в етюда на Рети?"],
            choices: [notation("Kg7"), notation("c7"), notation("Kg8"), notation("Kh7")], correct: 0,
            explanation: ["1.Kg7 moves diagonally toward both pawns. The king can still help its own pawn or catch Black's pawn, depending on Black's reply.", "1.Kg7 приближава царя по диагонал и до двете пешки. Според отговора на черните царят може да помогне на своята пешка или да настигне черната."],
        },
        {
            topic: "evaluation", fen: "2K5/2P1k3/8/8/8/8/r7/5R2 w - - 0 1",
            prompt: ["Which listed move keeps the win in this Lucena-style position?", "Кой от предложените ходове запазва победата в тази позиция от типа Лусена?"],
            choices: [notation("Rf6"), notation("Rf7+"), notation("Rf8"), notation("Rf4")], correct: 3,
            explanation: ["Rf4 keeps the win and prepares to use the rook to shield the king from lateral checks. Each of the other listed moves gives up the win.", "Rf4 запазва победата и подготвя прикритие с топа срещу страничните шахове. Всеки от останалите предложени ходове изпуска победата."],
        },
        {
            topic: "endgames", fen: "7k/8/8/8/8/8/4P3/4K3 w - - 0 1",
            prompt: ["Black's king is far away. Which listed first move still lets White force promotion against best play?", "Черният цар е далеч. Кой от предложените първи ходове позволява на белите да форсират произвеждане при най-добра защита?"],
            choices: [notation("e4"), notation("Kd2"), notation("e3"), notation("Kf1")], correct: 1,
            explanation: ["1.Kd2 gains ground with the king before the pawn advances. After 1.e4 Kg7, Black can reach the stopping squares and draw.", "С 1.Kd2 белият цар напредва преди пешката. След 1.e4 Kg7 черният цар може да стигне до полетата за спиране на пешката и да направи реми."],
        },
    ],
};

export function scoreVisualQuiz(level: VisualQuizLevel, answers: unknown) {
    return scoreQuizQuestions(VISUAL_QUIZ_QUESTIONS[level], answers);
}

export function scoreQuizQuestions(questions: readonly QuizQuestion[], answers: unknown) {
    if (!Array.isArray(answers) || answers.length !== questions.length ||
        questions.some((_, index) => !Number.isInteger(answers[index]) || answers[index] < 0 || answers[index] > 3)) return null;
    return questions.reduce((score, question, index) => score + Number(question.correct === answers[index]), 0);
}

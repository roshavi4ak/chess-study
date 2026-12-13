import type { HistoryLesson, HistoryReplay } from "../../lib/chessHistory";
import type { AnnotatedGameSource } from "../../lib/annotatedGame";
import { fischerSpasskyGame3 } from "./fischer-spassky-game-3";

const notes: Record<number, AnnotatedGameSource["positions"][number]> = {
    0: {
        en: ["The match was tied 2½–2½ before Game 6. Watch how Fischer switches from pressure in the center to an attack on the king."],
        bg: ["Преди шестата партия резултатът в мача е 2½:2½. Проследи как Фишер преминава от натиск в центъра към атака срещу царя."],
    },
    1: {
        en: ["Fischer usually opened with 1.e4. Starting with 1.c4 steered the game away from the positions Spassky was most likely to expect."],
        bg: ["Фишер обикновено започва с 1.e4. С 1.c4 той отклонява партията от позициите, които Спаски най-вероятно очаква."],
    },
    5: {
        en: ["White now has pawns on c4 and d4. Although Fischer started with the English Opening, the game has reached a Queen’s Gambit Declined position."],
        bg: ["Белите вече имат пешки на c4 и d4. Фишер започва с Английско начало, но чрез размяна на реда на ходовете се стига до позиция от Отказания дамски гамбит."],
    },
    51: {
        en: ["Fischer pushes the f-pawn. After the exchange on f5, a white rook can use the f-file to attack near the black king."],
        bg: ["Фишер придвижва пешката по линията f. След размяната на f5 белият топ може да използва тази линия за атака срещу черния цар."],
    },
    55: {
        en: ["Both white rooks are now on the f-file. The rook on f1 supports the one on f5, so Fischer can use them together."],
        bg: ["И двата бели топа са на линията f. Топът на f1 пази топа на f5 и двата могат да действат заедно."],
    },
    61: {
        en: ["The pawn on e6 controls d7 and f7. Notice how far into Black’s position it has advanced."],
        bg: ["Пешката на e6 контролира d7 и f7. Виж колко навътре в позицията на черните е стигнала."],
    },
    75: {
        en: ["Fischer gives up a rook for a knight. Step forward twice to see the g-pawn take on f6 and the second white rook recapture. The black king has lost part of its pawn cover."],
        bg: ["Фишер жертва топ за кон. Премини два полухода напред. Пешката от g7 взема на f6, а вторият бял топ взема обратно. Черният цар губи част от пешечното си прикритие."],
    },
    81: {
        en: ["The queen supports the rook on f6 and attacks the pawn on h6. Spassky resigned here, giving Fischer his first lead in the match, 3½–2½."],
        bg: ["Дамата пази топа на f6 и напада пешката на h6. Спаски се предава и Фишер за пръв път повежда в мача с 3½:2½."],
    },
};

const game6: HistoryReplay = {
    id: "game-6",
    title: { en: "Game 6 · Fischer takes the lead", bg: "Партия 6 · Фишер повежда" },
    intro: {
        en: "Follow all 41 moves of Game 6, or jump to the opening surprise, the two rooks on the f-file, and the sacrifice that broke open Spassky’s defenses.",
        bg: "Разгледай всичките 41 хода от шестата партия или премини направо към изненадата в дебюта, двата топа по линията f и жертвата, която разкрива черния цар.",
    },
    whitePlayer: 0,
    game: {
        pgn: `[Event "World Chess Championship"]
[Site "Reykjavík"]
[Date "1972.07.23"]
[Round "6"]
[White "Bobby Fischer"]
[Black "Boris Spassky"]
[Result "1-0"]

1. c4 e6 2. Nf3 d5 3. d4 Nf6 4. Nc3 Be7 5. Bg5 O-O 6. e3 h6
7. Bh4 b6 8. cxd5 Nxd5 9. Bxe7 Qxe7 10. Nxd5 exd5 11. Rc1 Be6
12. Qa4 c5 13. Qa3 Rc8 14. Bb5 a6 15. dxc5 bxc5 16. O-O Ra7
17. Be2 Nd7 18. Nd4 Qf8 19. Nxe6 fxe6 20. e4 d4 21. f4 Qe7
22. e5 Rb8 23. Bc4 Kh8 24. Qh3 Nf8 25. b3 a5 26. f5 exf5 27. Rxf5 Nh7
28. Rcf1 Qd8 29. Qg3 Re7 30. h4 Rbb7 31. e6 Rbc7 32. Qe5 Qe8
33. a4 Qd8 34. R1f2 Qe8 35. R2f3 Qd8 36. Bd3 Qe8 37. Qe4 Nf6
38. Rxf6 gxf6 39. Rxf6 Kg8 40. Bc4 Kh8 41. Qf4 1-0`,
        positions: Array.from({ length: 82 }, (_, ply) => notes[ply] ?? { en: [], bg: [] }),
    },
    keyMoves: [
        { ply: 1, label: { en: "1.c4 · Opening surprise", bg: "1.c4 · Изненада в дебюта" } },
        { ply: 55, label: { en: "28.Rcf1 · Two rooks on the f-file", bg: "28.Rcf1 · Два топа по линията f" } },
        { ply: 75, label: { en: "38.Rxf6 · The sacrifice", bg: "38.Rxf6 · Жертвата" } },
    ],
};

export const fischerSpassky1972: HistoryLesson = {
    id: "fischer-spassky-1972",
    title: { en: "Fischer–Spassky: The Match of the Century", bg: "Фишер–Спаски. Мачът на века" },
    subtitle: { en: "Reykjavík, Iceland · 1972 World Championship", bg: "Рейкявик, Исландия · Световно първенство, 1972 г." },
    intro: {
        en: "How did a chess match in Iceland become news around the world? Follow the champion and his challenger from a dispute over cameras to a resignation by phone, then replay two games that turned the match.",
        bg: "Как един шахматен мач в Исландия става световна новина? Проследи историята на шампиона и претендента от спора за камерите до предаването по телефона и разгледай две партии, които променят хода на мача.",
    },
    players: [
        {
            name: { en: "Bobby Fischer", bg: "Боби Фишер" },
            role: { en: "Challenger · United States", bg: "Претендент · САЩ" },
            bio: {
                en: "Fischer grew up in Brooklyn and won his first U.S. championship at fourteen. On his way to the 1972 title match he beat Mark Taimanov and Bent Larsen 6–0 each, then defeated former world champion Tigran Petrosian.",
                bg: "Фишер израства в Бруклин и става шампион на САЩ за пръв път на 14 години. По пътя към мача за титлата през 1972 г. побеждава Марк Тайманов и Бент Ларсен с по 6:0, а след тях и бившия световен шампион Тигран Петросян.",
            },
            portrait: "/img/chess-history/fischer.webp",
            portraitPosition: "50% 24%",
        },
        {
            name: { en: "Boris Spassky", bg: "Борис Спаски" },
            role: { en: "Defending champion · Soviet Union", bg: "Действащ шампион · СССР" },
            bio: {
                en: "Spassky was born in Leningrad and became world junior champion in 1955. He lost his first title match against Petrosian in 1966, then won their rematch in 1969. He arrived in Reykjavík to defend that title.",
                bg: "Спаски е роден в Ленинград и става световен шампион за юноши през 1955 г. През 1966 г. губи първия си мач за титлата срещу Петросян, но печели реванша през 1969 г. В Рейкявик той защитава титлата си.",
            },
            portrait: "/img/chess-history/spassky.webp",
            portraitPosition: "50% 25%",
        },
    ],
    sections: [
        {
            title: { en: "Why the world was watching", bg: "Защо светът следи мача" },
            text: {
                en: "During the Cold War, much of the press framed the meeting between an American challenger and a Soviet champion as part of a larger rivalry. Television, newspapers, and magazines brought the match to people who rarely followed chess. In the United States, US Chess membership rose from about 31,000 in 1972 to about 59,000 the next year.",
                bg: "По време на Студената война много медии представят срещата между американския претендент и съветския шампион като част от по-голямо съперничество. Телевизията, вестниците и списанията запознават с мача и хора, които рядко следят шахмат. Членовете на шахматната федерация на САЩ нарастват от около 31 000 през 1972 г. до около 59 000 на следващата година.",
            },
        },
        {
            title: { en: "How a move crossed the Atlantic", bg: "Как един ход прекосява Атлантика" },
            text: {
                en: "The U.S. public television team received moves from Iceland by teletype and phoned them to the studio in Albany, New York. Commentator Shelby Lyman showed them on a large demonstration board and explained the position while waiting for the next move. Newspapers printed diagrams too. Open the report from July 24 and see if you can find the Game 6 position and the match score.",
                bg: "Екипът на американската обществена телевизия получава ходовете от Исландия по телетайп и ги предава по телефона до студиото в Олбани, щата Ню Йорк. Коментаторът Шелби Лаймън ги показва на голяма демонстрационна дъска и обяснява позицията, докато чака следващия ход. Вестниците също публикуват диаграми. Отвори репортажа от 24 юли и открий финалната позиция от шестата партия и резултата в мача.",
            },
            source: {
                label: { en: "Read the July 24, 1972 newspaper report (English PDF)", bg: "Виж репортажа от 24 юли 1972 г. (PDF на английски)" },
                href: "https://www.digifind-it.com/redbank/data/newspapers/register/reg-1970-1991/1972/1972-07-24.pdf#page=3",
            },
        },
    ],
    matchTimeline: [
        {
            period: { en: "Before the first game", bg: "Преди първата партия" },
            title: { en: "A delayed start and a doubled prize fund", bg: "Отложено начало и удвоен награден фонд" },
            text: {
                en: "Fischer missed the opening ceremony while the terms of the match were still in dispute. The start was delayed. British financier Jim Slater offered an additional $125,000, doubling the prize fund to $250,000. The first game finally began on July 11.",
                bg: "Фишер пропуска откриването, докато спорът за условията на мача още не е решен. Началото е отложено. Британският финансист Джим Слейтър добавя 125 000 долара и удвоява наградния фонд до 250 000. Първата партия започва на 11 юли.",
            },
        },
        {
            period: { en: "Games 1–2", bg: "Партии 1–2" },
            title: { en: "Spassky leads 2–0", bg: "Спаски повежда с 2:0" },
            text: {
                en: "In Game 1 Fischer took a pawn on h2 with his bishop. Spassky trapped the bishop and went on to win. Fischer complained that the cameras distracted him. When he failed to appear for Game 2, Spassky was awarded another point.",
                bg: "В първата партия Фишер взема пешката на h2 с офицера си. Спаски хваща офицера в капан и печели партията. Фишер се оплаква, че камерите го разсейват. Когато не се явява за втората партия, Спаски получава още една точка служебно.",
            },
        },
        {
            period: { en: "Games 3–5", bg: "Партии 3–5" },
            title: { en: "The game behind the main hall", bg: "Партията зад основната зала" },
            text: {
                en: "Spassky agreed to play Game 3 in a small room away from the spectators. A single fixed camera relayed the game to screens elsewhere in the building. Fischer won with Black, his first victory over Spassky. They drew Game 4, then Fischer won Game 5 to make the score 2½–2½.",
                bg: "Спаски се съгласява третата партия да се играе в малка зала без публика. Една неподвижна камера предава картината към екрани в сградата. Фишер печели с черните и за пръв път побеждава Спаски. Четвъртата партия завършва реми, а в петата Фишер печели и изравнява до 2½:2½.",
            },
            source: {
                label: { en: "See the Game 3 board signed by both players", bg: "Виж дъската от третата партия с подписите на двамата играчи" },
                href: "https://worldchesshof.org/program/2012-03-09-u-s-and-world-chess-halls-of-fame-and-highlights-from-the-permanent-collection-part-ii/",
            },
        },
        {
            period: { en: "Games 6–11", bg: "Партии 6–11" },
            title: { en: "Fischer goes ahead, then Spassky strikes back", bg: "Фишер повежда, но Спаски отвръща" },
            text: {
                en: "Fischer opened Game 6 with 1.c4 and took his first lead, 3½–2½. He stretched it to three points with wins in Games 8 and 10. In Game 11, Spassky caught Fischer’s queen in the Poisoned Pawn variation of the Sicilian Defense, won the game, and cut the lead to two points.",
                bg: "В шестата партия Фишер започва с 1.c4, печели и за пръв път повежда в мача с 3½:2½. С победи в осмата и десетата партия той увеличава преднината си на три точки. В единадесетата Спаски хваща дамата на Фишер в капан във варианта „Отровна пешка“ на Сицилианската защита, печели и стопява преднината му до две точки.",
            },
        },
        {
            period: { en: "Game 21 · September 1", bg: "Партия 21 · 1 септември" },
            title: { en: "The sealed move and the phone call", bg: "Запечатаният ход и телефонното обаждане" },
            text: {
                en: "After 40 moves the players paused Game 21 until the next day. Under the adjournment rules, Spassky wrote his next move in secret and handed it to the arbiter in a sealed envelope. Before play resumed, he called arbiter Lothar Schmid to resign. Fischer reached 12½ points to Spassky’s 8½, enough to win the title in a match scheduled for up to 24 games.",
                bg: "След 40 хода играчите прекъсват 21-вата партия до следващия ден. Според тогавашните правила Спаски записва тайно следващия си ход и го предава на съдията в запечатан плик. Преди подновяването на играта той се обажда на съдията Лотар Шмид, за да се предаде. Фишер достига 12½ точки срещу 8½ за Спаски и печели титлата в мача, предвиден за най-много 24 партии.",
            },
        },
        {
            period: { en: "1992", bg: "1992 г." },
            title: { en: "The rematch, twenty years later", bg: "Реваншът двайсет години по-късно" },
            text: {
                en: "Fischer and Spassky met again in Yugoslavia for an unofficial rematch. The first player to win ten games would win the match. Fischer won ten, Spassky won five, and fifteen games were drawn.",
                bg: "Фишер и Спаски се срещат отново в Югославия за неофициален реванш. Победител е първият с десет спечелени партии. Фишер печели десет партии, Спаски — пет, а петнайсет завършват реми.",
            },
        },
    ],
    gameEvent: { en: "World Chess Championship", bg: "Световно първенство по шахмат" },
    gameSite: { en: "Reykjavík", bg: "Рейкявик" },
    replays: [game6, fischerSpasskyGame3],
    quiz: [
        {
            prompt: { en: "Who held the world title when the match began?", bg: "Кой е световният шампион в началото на мача?" },
            options: [
                { en: "Bobby Fischer", bg: "Боби Фишер" },
                { en: "Boris Spassky", bg: "Борис Спаски" },
                { en: "Tigran Petrosian", bg: "Тигран Петросян" },
            ],
            correctOption: 1,
            explanation: { en: "Spassky had won the world title from Petrosian in their 1969 rematch.", bg: "Спаски е спечелил титлата от Петросян в реванша им през 1969 г." },
        },
        {
            prompt: { en: "What helped people outside chess clubs follow the match?", bg: "Как хората извън шахматните клубове научават за мача и го следят?" },
            options: [
                { en: "Online game streams", bg: "Онлайн излъчвания на партиите" },
                { en: "Postcards sent between the players", bg: "Пощенски картички между играчите" },
                { en: "Television and newspaper coverage", bg: "Предавания по телевизията и публикации във вестниците" },
            ],
            correctOption: 2,
            explanation: { en: "TV and the press brought the match to a wider audience during the Cold War.", bg: "По време на Студената война телевизията и печатът представят мача пред широка публика." },
        },
        {
            prompt: { en: "Which pawn did Fischer move first in Game 6?", bg: "Коя пешка мести Фишер с първия си ход в шестата партия?" },
            options: [
                { en: "The c-pawn to c4", bg: "Пешката по линията c на c4" },
                { en: "The d-pawn to d4", bg: "Пешката по линията d на d4" },
                { en: "The e-pawn to e4", bg: "Пешката по линията e на e4" },
            ],
            correctOption: 0,
            explanation: { en: "Fischer played 1.c4 instead of his usual 1.e4.", bg: "Фишер играе 1.c4 вместо обичайния си ход 1.e4." },
        },
        {
            prompt: { en: "Jump to 38.Rxf6 and watch the next two moves. What does Fischer’s sacrifice achieve?", bg: "Премини към 38.Rxf6 и виж следващите два полухода. Какво постига Фишер с жертвата?" },
            options: [
                { en: "It immediately checkmates the black king.", bg: "Матира черния цар веднага." },
                { en: "It pulls the g-pawn away from the black king.", bg: "Отклонява пешката от g7 и отслабва прикритието на черния цар." },
                { en: "It trades the queens.", bg: "Разменя дамите." },
            ],
            correctOption: 1,
            explanation: { en: "Black’s g-pawn takes on f6, where Fischer’s second rook captures it. The king loses one of its defenders.", bg: "Черната пешка взема на f6, където вторият топ на Фишер я взема обратно. Черният цар остава без една от пешките, които го прикриват." },
        },
        {
            prompt: { en: "Why did Game 3 take place in a small room behind the main hall?", bg: "Защо третата партия се играе в малка зала зад основната?" },
            options: [
                { en: "To resume the match away from the spectators", bg: "За да продължи мачът без публика в залата" },
                { en: "To replay an unfinished Game 2", bg: "За да се доиграе втората партия" },
                { en: "To let the players take turns by telephone", bg: "За да си предават играчите ходовете по телефона" },
            ],
            correctOption: 0,
            explanation: { en: "After the camera dispute and the forfeit, Spassky agreed to move Game 3 out of the main hall. Fischer won his first game against him there.", bg: "След спора за камерите и служебната загуба на Фишер Спаски се съгласява третата партия да бъде преместена. Там Фишер го побеждава за пръв път." },
        },
        {
            prompt: { en: "Why did Spassky seal his next move in Game 21?", bg: "Защо Спаски запечатва следващия си ход в 21-вата партия?" },
            options: [
                { en: "To ask for a different opponent", bg: "За да поиска друг съперник" },
                { en: "To show that he had already resigned", bg: "За да покаже, че вече се е предал" },
                { en: "To commit to a move before the overnight break", bg: "За да запише окончателно хода си преди прекъсването до следващия ден" },
            ],
            correctOption: 2,
            explanation: { en: "An adjournment paused the game. The sealed move was meant to be played when the game resumed. Spassky resigned by phone before play restarted.", bg: "Партията е прекъсната. При подновяването ѝ записаният ход трябва да бъде изигран, но Спаски се предава по телефона преди това." },
        },
    ],
    sources: [
        {
            label: { en: "World Chess Hall of Fame · The 1972 match and its influence", bg: "Световна зала на шахматната слава · Мачът от 1972 г. и неговото влияние" },
            href: "https://worldchesshof.org/program/2022-08-18-1972-fischer-spassky-the-match-its-origin-and-influence/",
        },
        {
            label: { en: "World Chess Hall of Fame · World champion biographies", bg: "Световна зала на шахматната слава · Биографии на световните шампиони" },
            href: "https://worldchesshof.org/wp-content/uploads/2025/02/FIDE-ChampBios.pdf",
        },
        {
            label: { en: "Chess Life & Review · Game 6 score, September 1972", bg: "Chess Life & Review · Запис на шестата партия, септември 1972 г." },
            href: "https://uscf1-nyc1.aodhosting.com/CL-AND-CR-ALL/CL-ALL/1972/1972_09.pdf",
        },
        {
            label: { en: "ChessBase · The back-room game and Game 3 score", bg: "ChessBase · История и запис на третата партия" },
            href: "https://en.chessbase.com/post/bobby-fischer-in-iceland-50-years-ago-4",
        },
        {
            label: { en: "Chess Life · Shelby Lyman and the television coverage", bg: "Chess Life · Шелби Лаймън и телевизионното отразяване" },
            href: "https://uscf1-nyc1.aodhosting.com/CL-AND-CR-ALL/CL-ALL/2012/2012_07.pdf#page=16",
        },
        {
            label: { en: "TIME · The dispute before the match and Slater’s offer, July 1972", bg: "TIME · Спорът преди мача и предложението на Слейтър, юли 1972 г." },
            href: "https://content.time.com/time/subscriber/article/0,33009,877898,00.html",
        },
        {
            label: { en: "OlimpBase · The result of each game", bg: "OlimpBase · Резултатите от всички партии" },
            href: "https://www.olimpbase.org/ind-wcc/wc1972-wch.html",
        },
        {
            label: { en: "The Guardian · Spassky’s resignation, September 1972", bg: "The Guardian · Спаски се предава, септември 1972 г." },
            href: "https://www.theguardian.com/theguardian/1972/sep/02/fromthearchive",
        },
        {
            label: { en: "UPI · The 1992 rematch", bg: "UPI · Реваншът от 1992 г." },
            href: "https://www.upi.com/Archives/1992/11/05/Fischer-defeats-Spassky-in-5-million-chess-re-match/1897720939600/",
        },
        {
            label: { en: "Fischer portrait, 1972 · Bert Verhoeff / Anefo (CC0)", bg: "Снимка на Фишер, 1972 г. · Берт Верхуф / Anefo (CC0)" },
            href: "https://commons.wikimedia.org/wiki/File:Bobby_Fischer_1972.jpg",
        },
        {
            label: { en: "Spassky portrait, 1973 · Rob Croes / Anefo (CC0)", bg: "Снимка на Спаски, 1973 г. · Роб Крус / Anefo (CC0)" },
            href: "https://commons.wikimedia.org/wiki/File:Eerste_ronde_IBM-schaaktoernooi,_Boris_Spasski,_Bestanddeelnr_926-5523.jpg",
        },
    ],
};

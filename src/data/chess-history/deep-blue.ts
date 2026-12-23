export type Language = "en" | "bg";
export const translate = (language: Language) => (en: string, bg: string) => language === "bg" ? bg : en;

type Guide = {
    arrows: Record<number, [string, string][]>;
    pause: number;
    question: string;
    choices: string[];
    notes: Record<number, string>;
};

export function guides(language: Language): Record<string, Guide | undefined> {
    const t = translate(language);
    return {
        "1996-1": {
            arrows: { 3: [["d2","d4"]], 71: [["c7","g7"],["g5","h7"]], 73: [["g5","h7"]] },
            pause: 70,
            question: t("White to move. Can you give a discovered check from the rook on c7 and guard h7?", "Белите са на ход. Можеш ли да откриеш шах от топа на c7 и да защитиш h7?"),
            choices: ["Nd6+", "Ng5+", "Ne5+"],
            notes: {
                3: t("The c-pawn prepares d4. Deep Blue wants two pawns in the centre.", "Пешката на c3 подготвя d4. Deep Blue иска две пешки в центъра."),
                36: t("Look at f6 and f7. Black has doubled pawns, but the g-file is open for a rook.", "Виж f6 и f7. Черните имат сдвоени пешки, но линията g е отворена за топ."),
                45: t("The isolated pawn charges forward. Once the rooks trade, the white queen can reach b6.", "Изолираната пешка тръгва напред. След размяната на топовете бялата дама може да стигне до b6."),
                64: t("Both rooks are racing towards the enemy king. Count the checks before grabbing a pawn!", "И двата топа бързат към противниковия цар. Преброй шаховете, преди да вземеш пешка!"),
                71: t("The knight leaves f7, opening the seventh rank. The rook on c7 now gives check and the knight guards h7.", "Конят напуска f7. Топът на c7 дава шах по седмия хоризонтал, а конят пази h7."),
                73: t("The rook takes h7 with check. Kasparov resigned. The knight on g5 protects the rook.", "Топът взема на h7 с шах. Каспаров се предава. Конят на g5 пази топа."),
            },
        },
        "1996-6": {
            arrows: { 25: [["b1","h7"]], 43: [["c5","d6"]], 59: [["b6","c7"]], 77: [["f6","g7"]], 85: [["b4","h4"]] },
            pause: 58,
            question: t("White to move. Which pawn push chases the bishop on c7?", "Белите са на ход. С коя пешка ще прогониш офицера от c7?"),
            choices: ["g4", "b6", "c6"],
            notes: {
                25: t("The bishop retreats but keeps an eye on h7 along a long diagonal.", "Офицерът отстъпва, но продължава да гледа към h7 по дългия диагонал."),
                43: t("The c-pawn gains space and shuts the bishop out of d6.", "Пешката на c5 печели пространство и отнема полето d6 на офицера."),
                59: t("The bishop has to move. Look how little room Black has behind those white pawns.", "Офицерът трябва да отстъпи. Виж колко малко място имат черните зад белите пешки."),
                77: t("Now the attack switches wings. A bishop gives check right beside the king.", "Атаката се прехвърля на другия фланг. Офицерът дава шах до самия цар."),
                85: t("Follow the rook from e2 to b2 to b4. It can swing over to the kingside. Deep Blue’s team resigned.", "Проследи топа от e2 през b2 до b4. Оттам може да се включи в атаката на царския фланг. Екипът на Deep Blue се предава."),
            },
        },
        "1997-2": {
            arrows: { 5: [["b5","c6"],["c6","e5"]], 57: [["a4","b5"]], 73: [["d6","e5"]], 89: [["b6","e3"]] },
            pause: 72,
            question: t("White to move. Can you stop …e4 and keep the bishop on d6 trapped behind its own pawn?", "Белите са на ход. Можеш ли да предотвратиш …e4, за да остане пешката пред черния офицер на d6?"),
            choices: ["Qb6", "Be4", "Kh1"],
            notes: {
                5: t("The Spanish Opening. The bishop attacks the knight defending e5.", "Испанска партия. Офицерът напада коня, който пази e5."),
                31: t("The centre closes. Where can White open a file for the rooks?", "Центърът се затваря. Къде белите могат да отворят линия за топовете?"),
                57: t("Both rooks wait on the a-file. White is ready to open it by exchanging pawns.", "И двата бели топа чакат по линията a. Белите могат да я отворят с размяна на пешки."),
                73: t("Be4 blocks the e-pawn. It stays on e5, blocking its own bishop’s diagonal. That quiet choice astonished Kasparov.", "Офицерът на e4 блокира пешката на e5. Така тя остава на пътя на собствения си офицер. Този тих ход изумява Каспаров."),
                89: t("Kasparov resigned here. Analysts later explored 45…Qe3! 46.Qxd6 Re8, with threats of perpetual check. Those moves were never played.", "Тук Каспаров се предава. По-късно анализатори откриват 45…Qe3! 46.Qxd6 Re8 със заплаха за вечен шах. Тези ходове не са играни."),
            },
        },
        "1997-6": {
            arrows: { 2: [["d7","d5"]], 15: [["e6","d8"],["f7","e6"]], 19: [["g6","e8"]], 27: [["g3","b8"]], 37: [["c4","d5"]] },
            pause: 14,
            question: t("The h-pawn attacks your knight on g5. Can you give it up to open the king’s shelter?", "Пешката на h6 напада коня ти на g5. Можеш ли да го жертваш, за да разкриеш царя?"),
            choices: ["Ne4", "Nh3", "Nxe6"],
            notes: {
                2: t("The Caro-Kann. Black prepares to challenge e4 with a pawn on d5.", "Защита Каро-Кан. Черните се готвят да атакуват e4 с пешка на d5."),
                14: t("Black attacks the knight before castling. Look at e6 and the king behind it.", "Черните нападат коня преди рокадата. Виж e6 и царя зад тази пешка."),
                15: t("The knight takes on e6 and attacks the queen! If the f-pawn takes it, the diagonal to the king opens.", "Конят взема на e6 и напада дамата! Ако пешката от f7 го вземе, диагоналът към царя се отваря."),
                19: t("Check through f7. Rather than give up the queen on f7, Black moved the king and lost the right to castle.", "Шах през f7. За да не жертват дамата на f7, черните местят царя и губят правото на рокада."),
                27: t("The bishop steps back to g3. It still watches b8, a possible escape square.", "Офицерът отстъпва на g3. Той продължава да следи b8, възможно поле за бягство."),
                35: t("The rook takes the queen. Compare the safety of the two kings.", "Топът взема дамата. Сравни колко добре са защитени двата царя."),
                37: t("The pawn attacks the knight on d5. Kasparov resigned here, before checkmate. A six-game match had turned on nineteen moves.", "Пешката напада коня на d5. Каспаров се предава преди мат. Деветнадесет хода решават мача от шест партии."),
            },
        },
    };
}

import { translate, type Language } from "./deep-blue";
import type { HistoryQuizQuestion } from "@/lib/chessHistory";

export function deepBlueQuiz(locale: Language): HistoryQuizQuestion[] {
    const t = translate(locale);
    function q(prompt: string, options: string[], correctOption: number, explanation: string) {
        return { prompt, options, correctOption, explanation };
    }
    const garry = t("Kasparov","Каспаров");
    const blue = "Deep Blue";
    const draw = t("Draw","Равенство");
    const cities = [t("Baku","Баку"), t("Philadelphia","Филаделфия"), t("New York","Ню Йорк")];
    return [
        q(t("Where did young Garry grow up?","Къде израства малкият Гари?"), cities, 0,
            t("He grew up in Baku, Azerbaijan.","Той израства в Баку, Азербайджан.")),
        q(t("Whom did Kasparov beat for the world title in 1985?","Кого побеждава Каспаров за световната титла през 1985 г.?"),
            [t("Fischer","Фишер"),t("Karpov","Карпов"),t("Spassky","Спаски")],1,
            t("He was just 22 when he beat Anatoly Karpov.","Той е само на 22 години, когато побеждава Анатолий Карпов.")),
        q(t("Which machine faced Kasparov in 1989?","Коя машина среща Каспаров през 1989 г.?"),[blue,"Stockfish","Deep Thought"],2,
            t("Deep Thought lost both games. Its builders kept working.","Deep Thought губи и двете партии. Създателите му продължават да работят.")),
        q(t("Who moved the computer’s pieces?","Кой мести фигурите на компютъра?"),
            [t("An operator","Оператор"),garry,t("A robot arm","Роботизирана ръка")],0,
            t("The operator played the move shown by the machine.","Операторът изпълнява хода, показан от машината.")),
        q(t("Where was the 1996 match?","Къде е мачът през 1996 г.?"),cities,1,
            t("Philadelphia hosted the first six games.","Първите шест партии са във Филаделфия.")),
        q(t("Who won the very first game in 1996?","Кой печели първата партия през 1996 г.?"),[garry,blue,draw],1,
            t("Deep Blue finished with a rook check on h7.","Deep Blue завършва с шах с топ на h7.")),
        q(t("Who won the whole 1996 match?","Кой печели целия мач през 1996 г.?"),[garry,blue,draw],0,
            t("Kasparov fought back to win 4–2.","Каспаров обръща резултата и печели с 4–2.")),
        q(t("How many points for a draw per player?","Колко точки получава всеки при реми?"),["0","1","½"],2,
            t("The players share one point equally.","Играчите си поделят една точка поравно.")),
        q(t("How many paths after one move each from the start?","Колко варианта има след по един ход от началната позиция?"),["20","400","64"],1,
            t("20 first moves × 20 replies = 400.","20 първи хода × 20 отговора = 400.")),
        q(t("At 200 million positions per second, how many in five seconds?","При 200 милиона позиции в секунда колко са за пет секунди?"),
            [t("One million","Един милион"),t("One billion","Един милиард"),t("Five billion","Пет милиарда")],1,
            t("Five lots of 200 million make 1,000 million.","Пет пъти по 200 милиона прави 1000 милиона.")),
        q(t("Which job does evaluation do?","За какво служи оценката на позицията?"),
            [t("Starts the clock","Пуска часовника"),t("Moves the pieces","Мести фигурите"),t("Compares positions","Сравнява позиции")],2,
            t("King safety can count as well as material.","Освен материалното предимство е важна и безопасността на царя.")),
        q(t("Where was the rematch?","Къде е реваншът?"),cities,2,
            t("The teams met in New York in May 1997.","Срещата е в Ню Йорк през май 1997 г.")),
        q(t("Who won the first game of the rematch?","Кой печели първата партия от реванша?"),[blue,draw,garry],2,
            t("Kasparov took the lead before Deep Blue equalised.","Каспаров повежда, преди Deep Blue да изравни.")),
        q(t("Which quiet move surprised Kasparov in Game 2?","Кой тих ход изненадва Каспаров във втората партия?"),["37.Be4","8.Nxe6","19.c4"],0,
            t("The bishop blocked the e-pawn.","Офицерът блокира пешката по линията e.")),
        q(t("Was 45…Qe3 played in that game?","Изигран ли е ходът 45…Qe3 в тази партия?"),
            [t("Yes","Да"),t("No","Не")],1,
            t("It appeared in analysis after Kasparov resigned.","Той се появява в анализите след предаването на Каспаров.")),
        q(t("What was the score before the last game in 1997?","Какъв е резултатът преди последната партия през 1997 г.?"),["2½–2½","3–2","4–1"],0,
            t("Each side had one win and three draws.","Всяка страна има една победа и три ремита.")),
        q(t("What did White sacrifice on e6?","Какво жертват белите на e6?"),
            [t("Queen","Дама"),t("Rook","Топ"),t("Knight","Кон")],2,
            t("8.Nxe6 helped expose the black king.","8.Nxe6 помага да се разкрие черният цар.")),
        q(t("How did Game 6 in 1997 end?","Как завършва шестата партия през 1997 г.?"),
            [t("Checkmate","Мат"),t("Resignation","Предаване"),t("Time ran out","Времето изтича")],1,
            t("Kasparov resigned after 19.c4.","Каспаров се предава след 19.c4.")),
        q(t("Who won the 1997 match?","Кой печели мача през 1997 г.?"),[blue,garry,draw],0,
            t("Deep Blue won 3½–2½ under standard tournament time controls.","Deep Blue печели с 3½–2½ при класическа контрола.")),
        q(t("Which is the best evidence for what was played?","Кое е най-надеждното свидетелство за изиграните ходове?"),
            [t("A TV scene","Телевизионна сцена"),t("A prediction","Прогноза"),t("The game score","Записът на партията")],2,
            t("A drama can invent dialogue. The game score records the moves.","В сериала може да има измислен диалог. Записът на партията пази ходовете.")),
    ];
}

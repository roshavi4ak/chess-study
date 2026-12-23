import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { deepBlue } from "@/lib/chessHistory";
import { translate, type Language } from "@/data/chess-history/deep-blue";
import { deepBlueQuiz } from "@/data/chess-history/deep-blue-quiz";
import ChessHistoryQuiz from "./ChessHistoryQuiz";
import DeepBlueLab from "./DeepBlueLab";
import DeepBlueReplay from "./DeepBlueReplay";

const photos = [
    "Say_hello_to_Deep_Blue_(2586059148).jpg",
    "One_of_Deep_Blue's_processors_(2586060990).jpg",
    "Schaakvierkamp_Optiebeurs_Amsterdam_Kasparov_tegen_Karpov_(links),_Bestanddeelnr_934-2551.jpg"
];
const links = "text-blue-700 underline underline-offset-4 dark:text-sky-300";

export default function DeepBlueLesson({ locale }: { locale: Language }) {
    const t = translate(locale);
    function chapter(n: number, title: string, ...paragraphs: string[]) {
        return <section className="space-y-3">
            <h2 className="font-serif text-3xl font-semibold leading-tight">
                <span className="mr-3 font-mono text-lg text-blue-700 dark:text-cyan-300">0{n}</span>{title}
            </h2>
            {paragraphs.map(p => <p key={p} className="max-w-prose leading-7">{p}</p>)}
        </section>;
    }
    function photo(index: number, caption: string) {
        return <figure>
            <Image src={`/img/chess-history/blue${index}.webp`} alt={caption} width={900} height={index===2 ? 597 : 1200}
                className="mx-auto max-h-96 w-auto rounded-2xl" />
            <figcaption className="mt-2 text-center text-sm">{caption} · <a className="underline" href={"https://commons.wikimedia.org/wiki/File:"+photos[index]}>
                {index===2 ? "Rob Bogaerts / Anefo · CC0" : "Erik Pitti"}</a>
                {index!==2 && <> · <a className="underline" href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a> ({index===0 ? t("rotated, resized","завъртяна, преоразмерена") : t("resized","преоразмерена")})</>}
            </figcaption>
        </figure>;
    }
    return <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 text-stone-900 sm:px-6 dark:text-stone-100">
        <Link href="/fun/history" className={links}>← {t("Chess History","История на шахмата")}</Link>
        <header className="mt-5 grid items-center gap-6 rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-blue-800 p-6 text-white sm:p-9 md:grid-cols-[1.3fr_1fr]">
            <div className="space-y-5">
                <p className="font-medium text-cyan-200">{deepBlue.subtitle[locale]} · 25–35 {t("min","мин")}</p>
                <h1 className="font-serif text-4xl font-semibold sm:text-6xl">{deepBlue.title[locale]}</h1>
                <p className="leading-7">{deepBlue.intro[locale]}</p>
                <nav className="flex flex-wrap gap-3 text-sm font-semibold">
                    {[["search",t("Search lab","Лаборатория")],["game-replays",t("12 games","12 партии")],["screen",t("Rematch on TV","Сериалът")],["history-quiz",t("Quiz","Викторина")]].map(([id,label])=>
                        <a key={id} href={"#"+id} className="rounded-full bg-white/15 px-4 py-3 hover:bg-white/25">{label} ↓</a>)}
                </nav>
            </div>
            {photo(2,t("Karpov and Kasparov (right), Amsterdam, 1988","Карпов и Каспаров (вдясно), Амстердам, 1988 г."))}
        </header>
        <div className="grid gap-8 md:grid-cols-2">
            {chapter(1,t("A puzzle in Baku","Задача в Баку"),
                t("Imagine watching your parents struggle with a chess puzzle. You barely know the rules, but you spot the answer. That’s how Garry Kasparov remembered getting started in Baku, Azerbaijan.","Представи си как родителите ти се мъчат над шахматна задача. Едва знаеш правилата, но виждаш решението. Така Гари Каспаров си спомня първите си стъпки в шаха в Баку, Азербайджан."),
                t("Born in 1963, Garry trained at Mikhail Botvinnik’s chess school. In 1985, at just 22, he beat Anatoly Karpov to become world champion. He loved to attack. Against a human, he could also watch for a nervous glance at the clock.","Гари е роден през 1963 г. и тренира в шахматната школа на Михаил Ботвиник. През 1985 г., едва на 22 години, побеждава Анатолий Карпов и става световен шампион. Обича да атакува. Срещу човек може да забележи и тревожен поглед към часовника."))}
            {chapter(2,t("An opponent with no face","Съперник без лице"),
                t("In 1950 Claude Shannon described how a computer might explore possible moves. Decades later, Feng-hsiung Hsu and colleagues at Carnegie Mellon built special chess hardware. In 1989 Kasparov beat their Deep Thought twice.","През 1950 г. Клод Шанън описва как компютър би могъл да изследва възможни ходове. Десетилетия по-късно Фънсюн Сю и колегите му в университета „Карнеги Мелън“ създават специализиран хардуер за шах. През 1989 г. Каспаров побеждава техния Deep Thought два пъти."),
                t("At IBM, Hsu and Murray Campbell helped build Deep Blue. At the board an operator entered Kasparov’s move and played the machine’s reply. Imagine trying to read your opponent’s face when the person opposite you didn’t choose the move!","В IBM Сю и Мъри Кембъл участват в създаването на Deep Blue. На дъската оператор въвежда хода на Каспаров и мести фигурите според отговора на машината. Как да разчетеш изражението на съперника, когато човекът срещу теб не е избрал хода?"))}
        </div>
        <div className="grid items-center gap-6 md:grid-cols-[1fr_2fr]">
            {photo(0,t("Deep Blue at the Computer History Museum","Deep Blue в Музея на компютърната история"))}
            {chapter(3,t("Philadelphia, February 1996","Филаделфия, февруари 1996 г."),
                t("On 10 February, Deep Blue’s rook swept across the seventh rank. Check! Kasparov resigned. For the first time, a computer had beaten a reigning world chess champion in a game at standard tournament time controls.","На 10 февруари топът на Deep Blue прекосява седмия хоризонтал. Шах! Каспаров се предава. За първи път компютър побеждава действащ световен шампион в партия с класическа контрола."),
                t("But the match lasted six games. A win earned one point and a draw half a point each. Kasparov won the very next game in 73 moves. After two draws he won twice more. In Game 6 he squeezed the black pieces back with a wall of pawns. Find that wall on move 30. Final score: 4–2 to Kasparov.","Но мачът е от шест партии. Победата носи точка, а ремито дава по половин точка на всеки. Каспаров печели още следващата партия за 73 хода. След две ремита печели още два пъти. В шестата партия притиска черните фигури със стена от пешки. Открий стената на 30-ия ход. Каспаров печели с 4–2."))}
        </div>
        <div className="grid items-center gap-6 md:grid-cols-[2fr_1fr]">
            {chapter(4,t("What did the engineers change?","Какво променят инженерите?"),
                t("If you could teach a machine one chess trick, what would it be? IBM brought in grandmasters, improved its library of endgames and changed how Deep Blue scored positions. Special chips helped it examine about 200 million positions a second.","Ако можеше да научиш машината на един шахматен трик, какъв би бил той? IBM привлича гросмайстори, обогатява библиотеката с ендшпили и променя оценката на позициите. Специални чипове позволяват на Deep Blue да разглежда около 200 милиона позиции в секунда."),
                t("You might recognise a dangerous open file at a glance. Deep Blue searched branches of replies, skipping some that couldn’t improve its choice. Its evaluation gave points for things like extra material and a safe king. A tempting pawn could cost more than it was worth.","Ти може веднага да разпознаеш опасна открита линия. Deep Blue проверява разклонения от ходове и пропуска някои, които не могат да подобрят избора му. При оценката дава точки за материално предимство и защитен цар. Една примамлива пешка може да струва твърде скъпо."))}
            {photo(1,t("One of Deep Blue’s processors","Един от процесорите на Deep Blue"))}
        </div>
        <DeepBlueLab locale={locale} />
        <div className="grid gap-8 md:grid-cols-2">
            {chapter(5,t("New York, May 1997","Ню Йорк, май 1997 г."),
                t("The rematch opened with a win for Kasparov. Near the end of that game Deep Blue made a puzzling rook move, 44…Rd1. Campbell later described a software bug that could produce a random move. Did that affect Kasparov’s confidence? We can’t tell from the moves.","Реваншът започва с победа за Каспаров. Към края на тази партия Deep Blue прави загадъчен ход с топ, 44…Rd1. По-късно Кембъл разказва за програмна грешка, която можела да доведе до случаен ход. Дали това е разколебало Каспаров? Записът на партията не може да ни каже."),
                t("Game 2 brought a different surprise. Instead of rushing into an attack, the machine quietly blocked a pawn with its bishop. Kasparov suspected human help. IBM denied it. A surprising move alone can’t prove who chose it.","Втората партия носи друга изненада. Вместо да се втурне в атака, машината тихо блокира пешка с офицера си. Каспаров подозира човешка намеса. IBM отрича. Сам по себе си един изненадващ ход не доказва кой го е избрал."))}
            {chapter(6,t("Would you resign?","Би ли се предал?"),
                t("After White’s 45th move in Game 2, Kasparov stopped the clock. Later analysis suggested a possible escape with 45…Qe3! The queen might keep checking until the same position appeared three times. That could allow a draw claim. Try spotting the queen’s route from b6.","След 45-ия ход на белите във втората партия Каспаров спира часовника. По-късно анализът показва възможно спасение с 45…Qe3! Дамата може да дава шахове, докато една и съща позиция се появи три пъти. Тогава може да се поиска реми. Проследи пътя на дамата от b6."),
                t("The score was level. Three more draws followed. With the match tied 2½–2½, the next winner would take it all.","Резултатът е изравнен. Следват още три ремита. При 2½–2½ победителят в следващата партия ще спечели и мача."))}
        </div>
        <div className="rounded-3xl border border-amber-400 bg-amber-50 p-6 dark:bg-amber-950/30">
            {chapter(7,t("The nineteen-move finale","Финал в деветнадесет хода"),
                t("11 May. Kasparov plays the Caro-Kann Defence. His h-pawn threatens a white knight. Retreat or sacrifice? Choose 1997 ★6 below and try the move before opening the result.","11 май. Каспаров играе защита Каро-Кан. Пешката му по линията h заплашва бял кон. Отстъпление или жертва? Избери 1997 ★6 по-долу и опитай хода, преди да отвориш резултата."))}
            <details className="mt-3"><summary className="cursor-pointer font-semibold">{t("Reveal the finish","Покажи развръзката")}</summary>
                <p className="mt-3 max-w-prose">{t("8.Nxe6! The sacrifice was already known to human players. An opening book lets a computer consult prepared moves. With his king stranded, Kasparov resigned after 19.c4. Deep Blue won 3½–2½, the first computer to beat a reigning world champion in a match at standard tournament speed.","8.Nxe6! Жертвата вече е позната на шахматистите. Дебютната книга позволява на компютъра да ползва предварително подготвени ходове. С цар в опасност Каспаров се предава след 19.c4. Deep Blue печели с 3½–2½ и става първият компютър, победил действащ световен шампион в мач с класическа контрола.")}</p>
            </details>
        </div>
        <DeepBlueReplay locale={locale} />
        {chapter(8,t("Where is Deep Blue now?","Къде е Deep Blue днес?"),
            t("Kasparov wanted another match. IBM retired the machine instead. Parts went to the Smithsonian and the Computer History Museum. Kasparov later explored advanced chess, where a human and a computer play as a team.","Каспаров иска още един мач. IBM прекратява участията на машината. Части от нея отиват в Смитсъновия институт и в Музея на компютърната история. По-късно Каспаров изпробва шах, в който човек и компютър играят в един отбор."),
            t("Today Stockfish combines search with a neural network that evaluates positions. AlphaZero learned by playing against itself. Try using an engine as a coach. First write down your move and why you like it. Then compare the engine’s reply. What did you miss?","Днес Stockfish съчетава търсене на варианти с невронна мрежа за оценка на позиции. AlphaZero се учи, като играе срещу себе си. Пробвай да използваш шахматна програма като треньор. Първо запиши своя ход и защо го харесваш. После сравни с отговора на програмата. Какво пропусна?"))}
        <section id="screen" className="space-y-4 rounded-2xl bg-slate-100 p-6 dark:bg-slate-800">
            <h2 className="font-serif text-3xl font-semibold">{t("Rematch • History on screen","Rematch • История на екрана")}</h2>
            <p>{t("The six-part 2024 drama Rematch puts the 1997 contest on screen. The match and its result are historical. Private conversations and the timing of events can change for dramatic effect.","Сериалът Rematch от 2024 г. разказва за реванша от 1997 г. в шест епизода. Мачът и резултатът са исторически факти. Личните разговори и редът на събитията може да са променени заради сюжета.")}</p>
            <details><summary className="cursor-pointer font-bold">{t("Coach’s viewing guide and discussion","За треньора • гледане и дискусия")}</summary>
                <p className="my-3">{t("Preview the trailer for age suitability. Show a short board scene without sound. Ask students to separate what they see from what they imagine the players feel. Compare with the game record and a team interview. Then replay with sound. Did the music change their view?","Прегледайте трейлъра предварително според възрастта на групата. Покажете кратка сцена с дъската без звук. Нека учениците отделят видяното от предположенията за чувствата на играчите. Сравнете със записа на партията и интервю с екипа. Пуснете сцената със звук. Промени ли музиката впечатлението им?")}</p>
                <p>{t("Debate in pairs. Should engineers be allowed to improve a program between games if the human can study overnight? What rules would make a third match fair?","Дискусия по двойки. Ако човекът може да се подготвя вечер, трябва ли инженерите да променят програмата между партиите? Какви правила биха направили трети мач честен?")}</p>
                <div className="mt-3 flex flex-wrap gap-4">
                    <a className={links} href="https://www.youtube.com/watch?v=Dn9goeL3JsI">{t("Official trailer","Официален трейлър")}</a>
                    <a className={links} href="https://federationstudios.com/is/rematch/">{t("Series guide","За сериала")}</a>
                    <a className={links} href="https://archive.computerhistory.org/resources/access/text/2013/05/102657914-05-01-acc.pdf">{t("Campbell interview (PDF)","Интервю с Кембъл (PDF)")}</a>
                </div>
            </details>
        </section>
        <ChessHistoryQuiz questions={deepBlueQuiz(locale)} draw={{size:10,start:t("Draw 10 of 20 questions","Изтегли 10 от 20 въпроса")}} />
        <details><summary className="cursor-pointer font-semibold">{t("Explore the archives","Разгледай архивите")}</summary>
            <ul className="mt-3 space-y-2">{[
                [t("Kasparov interview","Интервю с Каспаров"),"https://www.aljazeera.com/video/the-frost-interview/2013/8/24/garry-kasparov-a-game-designed-for-me"],
                ["IBM • Deep Blue","https://www.ibm.com/history/deep-blue"],
                [t("Records of all twelve games","Записи на дванадесетте партии"),"https://en.wikipedia.org/wiki/Deep_Blue_versus_Garry_Kasparov"],
                [t("Original 1996 match programme (PDF)","Програма на мача от 1996 г. (PDF)"),"https://s3data.computerhistory.org/chess/acm-brochure-1996-kasparov-vs-deep-blue.062303049.pdf#page=15"],
                [t("Museum photograph of the team","Музейна снимка на екипа"),"https://www.computerhistory.org/chess/stl-431e1a07a3881/"],
                [t("The software bug story","Историята за програмната грешка"),"https://www.wired.com/story/deep-blue-bug/"],
                [t("Reporting before the final game","Репортаж преди последната партия"),"https://www.latimes.com/archives/la-xpm-1997-05-11-mn-57867-story.html"],
            ].map(([label,url])=><li key={url}><a className={links} href={url}>{label}</a></li>)}</ul>
        </details>
    </main>;
}

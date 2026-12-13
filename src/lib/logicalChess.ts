export const logicalChessLessons = [
    { id: "von-scheve-teichmann", number: 1, load: () => import("../data/logical-chess/von-scheve-teichmann.json") },
    { id: "liubarski-soultanbeieff", number: 2, load: () => import("../data/logical-chess/liubarski-soultanbeieff.json") },
    { id: "colle-delvaux", number: 3, load: () => import("../data/logical-chess/colle-delvaux.json") },
    { id: "blackburne-blanchard", number: 4, load: () => import("../data/logical-chess/blackburne-blanchard.json") },
    { id: "ruger-gebhard", number: 5, load: () => import("../data/logical-chess/ruger-gebhard.json") },
    { id: "zeissl-walthoffen", number: 6, load: () => import("../data/logical-chess/zeissl-walthoffen.json") },
    { id: "spielmann-wahle", number: 7, load: () => import("../data/logical-chess/spielmann-wahle.json") },
    { id: "przepiorka-prokes", number: 8, load: () => import("../data/logical-chess/przepiorka-prokes.json") },
    { id: "znosko-borovsky-mackenzie", number: 9, load: () => import("../data/logical-chess/znosko-borovsky-mackenzie.json") },
    { id: "tarrasch-eckart", number: 10, load: () => import("../data/logical-chess/tarrasch-eckart.json") },
    { id: "flohr-pitschak", number: 11, load: () => import("../data/logical-chess/flohr-pitschak.json") },
    { id: "pitschak-flohr", number: 12, load: () => import("../data/logical-chess/pitschak-flohr.json") },
] as const;

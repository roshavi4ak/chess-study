import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { defaultPieces } from "react-chessboard";
import { promotionPieces, type usePromotionChoice } from "@/hooks/useLegalMoves";

type PromotionPickerProps = NonNullable<ReturnType<typeof usePromotionChoice>["promotionChoice"]>;

export default function PromotionPicker({ color, onChoose, onCancel }: PromotionPickerProps) {
    const t = useTranslations("Promotion");
    const firstPiece = useRef<HTMLButtonElement>(null);
    useEffect(() => { firstPiece.current?.focus(); }, []);

    return (
        <div
            role="group"
            aria-label={t("title")}
            onKeyDown={event => {
                if (event.key === "Escape") {
                    event.preventDefault();
                    onCancel();
                }
            }}
            className="absolute inset-0 z-10 grid place-items-center bg-black/45 p-2"
        >
            <div className="w-full max-w-sm space-y-2 rounded-xl bg-white p-2 text-center text-gray-900 shadow-xl dark:bg-gray-800 dark:text-white sm:p-4">
                <p className="font-bold">{t("title")}</p>
                <div className="grid grid-cols-4 gap-1 sm:gap-2">
                    {promotionPieces.map(piece => {
                        const Piece = defaultPieces[color + piece.toUpperCase()];
                        return (
                            <button
                                key={piece}
                                ref={piece === "q" ? firstPiece : undefined}
                                type="button"
                                onClick={() => onChoose(piece)}
                                className="flex min-w-0 flex-col items-center rounded-lg bg-gray-100 px-1 py-1 text-xs font-semibold hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-blue-500 dark:bg-gray-700 dark:hover:bg-blue-900 sm:text-sm"
                            >
                                <span aria-hidden="true" className="block aspect-square w-full max-w-14"><Piece /></span>
                                {t(piece)}
                            </button>
                        );
                    })}
                </div>
                <button type="button" onClick={onCancel} className="rounded-md px-3 py-1 text-sm underline">
                    {t("cancel")}
                </button>
            </div>
        </div>
    );
}

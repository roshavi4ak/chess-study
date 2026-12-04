import { notFound, redirect } from "next/navigation";
import { logicalChessLessons } from "@/lib/logicalChess";

export default async function WatchLogicalChessRedirect({ params }: {
    params: Promise<{ locale: string; game: string }>;
}) {
    const { locale, game } = await params;
    if (!logicalChessLessons.some(lesson => lesson.id === game)) notFound();
    redirect(`/${locale}/fun/logical-chess/${game}`);
}

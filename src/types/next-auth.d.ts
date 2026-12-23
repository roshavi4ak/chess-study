import { Role } from "@prisma/client"
import { DefaultSession } from "next-auth"

declare module "next-auth" {
    interface Session {
        user: {
            role: Role
            chessnutEnabled: boolean
            clubId: string | null
            clubs: { id: string; name: string }[]
            lichessId: string | null
            ratingPuzzle: number | null
            isNameSet: boolean
            teacherRequested: boolean
        } & DefaultSession["user"]
    }

    interface User {
        role: Role
        clubId?: string | null
        lichessId: string | null
        isNameSet: boolean
        teacherRequested?: boolean
        ratingPuzzle?: number | null
        ratingBullet?: number | null
        ratingBlitz?: number | null
        ratingRapid?: number | null
        ratingClassical?: number | null
        ratingCorrespondence?: number | null
    }
}

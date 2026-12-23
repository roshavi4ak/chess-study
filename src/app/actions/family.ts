"use server";

import { revalidatePath } from "next/cache";
import { requireSiteAdmin } from "@/lib/clubAccess";
import { prisma } from "@/lib/db";
import {
    approveFamilyLink, cancelFamilyInvite, connectFamilyAsOwner, createFamilyInvite,
    getFamilyViewer, redeemFamilyInvite, removeFamilyLink,
} from "@/lib/familyLinks";

export type FamilyFormState = {
    message?: "invalidCode" | "requestSent" | "unavailable" | "connected" | "removed" | "codeCancelled";
    code?: string;
};

function field(form: FormData, key: string, maxLength: number) {
    const value = form.get(key);
    return typeof value === "string" && value.length <= maxLength ? value.trim() : "";
}

function refreshFamilyPages() {
    revalidatePath("/[locale]/family", "page");
    revalidatePath("/[locale]/family/[id]", "page");
    revalidatePath("/[locale]/admin/family", "page");
}

export async function updateFamily(_state: FamilyFormState, form: FormData): Promise<FamilyFormState> {
    const viewer = await getFamilyViewer();
    if (!viewer) return { message: "unavailable" };
    const linkId = field(form, "linkId", 200);
    let result: FamilyFormState;

    switch (form.get("intent")) {
        case "createCode": {
            const code = await createFamilyInvite(viewer);
            result = code ? { code } : { message: "unavailable" };
            break;
        }
        case "cancelCode":
            await cancelFamilyInvite(viewer);
            result = { message: "codeCancelled" };
            break;
        case "redeem":
            result = { message: await redeemFamilyInvite(viewer, field(form, "code", 80)) ? "requestSent" : "invalidCode" };
            break;
        case "approve":
            result = { message: linkId && (await approveFamilyLink(viewer, linkId)).count ? "connected" : "unavailable" };
            break;
        case "remove":
            result = { message: linkId && (await removeFamilyLink(viewer, linkId)).count ? "removed" : "unavailable" };
            break;
        default:
            return { message: "unavailable" };
    }

    refreshFamilyPages();
    return result;
}

export async function updateFamilyAsOwner(_state: FamilyFormState, form: FormData): Promise<FamilyFormState> {
    const owner = await requireSiteAdmin();
    const intent = form.get("intent");
    if (intent === "connect") {
        const parentId = field(form, "parentId", 200);
        const studentId = field(form, "studentId", 200);
        if (!parentId || !studentId || !(await connectFamilyAsOwner(owner.id, parentId, studentId))) {
            return { message: "unavailable" };
        }
        refreshFamilyPages();
        return { message: "connected" };
    }
    if (intent === "remove") {
        const id = field(form, "linkId", 200);
        if (!id || !(await prisma.familyLink.deleteMany({ where: { id } })).count) return { message: "unavailable" };
        refreshFamilyPages();
        return { message: "removed" };
    }
    return { message: "unavailable" };
}

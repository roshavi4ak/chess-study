import { randomInt } from "crypto";

// No 0/O, 1/I/L, so a code read aloud or copied from a whiteboard is typed correctly.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const JOIN_CODE_LENGTH = 8;
const JOIN_CODE = new RegExp(`^[${ALPHABET}]{${JOIN_CODE_LENGTH}}$`);

export function newJoinCode() {
    return Array.from({ length: JOIN_CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
}

// Accepts a pasted invite link or a typed code with spaces/dashes and any case; null when it cannot be a code.
export function normalizeJoinCode(input: unknown): string | null {
    if (typeof input !== "string" || input.length > 300) return null;
    const last = input.trim().split("/").filter(Boolean).pop() ?? "";
    const code = last.replace(/[\s-]/g, "").toUpperCase();
    return JOIN_CODE.test(code) ? code : null;
}

export const cleanClubName = (name: unknown) => typeof name === "string" ? name.trim().replace(/\s+/g, " ").slice(0, 80) : "";

"use client";

import { signIn } from "next-auth/react";

export default function SignInButton({ callbackUrl, label }: { callbackUrl?: string; label: string }) {
    return (
        <button type="button" onClick={() => signIn("lichess", { callbackUrl })}
            className="px-6 py-3 rounded-xl bg-blue-600 text-white font-bold hover:bg-blue-700">
            {label}
        </button>
    );
}

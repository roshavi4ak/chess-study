"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSession, signIn, signOut } from "next-auth/react";
import { ChevronDown, LogOut, Menu, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { isClubPlayer } from "@/lib/accountRoles";
import LanguageSwitcher from "./LanguageSwitcher";
import ClubSwitcher from "./ClubSwitcher";
import EffectsMenu from "./EffectsMenu";

const groups = [
    { label: "train", links: [{ href: "/puzzles", label: "puzzles" }, { href: "/openings", label: "openings" }] },
    { label: "playGroup", links: [{ href: "/play", label: "playChess" }, { href: "/fun", label: "fun" }] },
    { label: "progress", links: [{ href: "/leaderboard", label: "leaderboard" }, { href: "/cards", label: "cards" }] },
] as const;

const controlClass = "flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500";
const inactiveClass = "text-gray-700 hover:bg-gray-100 hover:text-gray-950 dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-white";
const activeClass = "bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200";

export default function Navbar() {
    const t = useTranslations("Navigation");
    const locale = useLocale();
    const pathname = usePathname();
    const { data: session } = useSession();
    const parent = session?.user?.role === "PARENT";
    const [mobileOpen, setMobileOpen] = useState(false);
    const [openGroup, setOpenGroup] = useState<(typeof groups)[number]["label"] | null>(null);
    const menuId = useId();
    const nav = useRef<HTMLElement>(null);
    const mobileToggle = useRef<HTMLButtonElement>(null);
    const groupToggle = useRef<HTMLButtonElement>(null);

    const closeMenus = useCallback(() => {
        setMobileOpen(false);
        setOpenGroup(null);
    }, []);

    useEffect(() => {
        if (!mobileOpen && !openGroup) return;
        const dismissOutside = (event: PointerEvent) => {
            if (event.target instanceof Node && !nav.current?.contains(event.target)) closeMenus();
        };
        document.addEventListener("pointerdown", dismissOutside);
        return () => document.removeEventListener("pointerdown", dismissOutside);
    }, [closeMenus, mobileOpen, openGroup]);

    const handleEscape = (event: KeyboardEvent<HTMLElement>) => {
        if (event.key !== "Escape") return;
        if (openGroup && groupToggle.current?.getClientRects().length) {
            event.preventDefault();
            groupToggle.current.focus();
            setOpenGroup(null);
        } else if (mobileOpen && mobileToggle.current?.getClientRects().length) {
            event.preventDefault();
            closeMenus();
            mobileToggle.current.focus();
        }
    };

    const inSection = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

    const navLink = (href: string, label: string, section = href) => (
        <Link
            href={href}
            prefetch={href === "/homework" || href === "/family" ? false : undefined}
            className={cn(controlClass, inSection(section) ? activeClass : inactiveClass)}
            aria-current={pathname === href ? "page" : undefined}
            onNavigate={closeMenus}
        >
            {label}
        </Link>
    );

    return (
        <nav ref={nav} aria-label={t("mainNavigation")} onKeyDown={handleEscape} className="bg-white shadow-md dark:bg-gray-900">
            <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-x-4 px-4 sm:px-6 lg:flex-nowrap lg:px-8">
                <Link href="/" onNavigate={closeMenus} className="shrink-0 text-xl font-bold text-blue-600 dark:text-blue-400">
                    ChessStudy
                </Link>
                <button
                    ref={mobileToggle}
                    type="button"
                    aria-label={t("menu")}
                    aria-controls={menuId}
                    aria-expanded={mobileOpen}
                    onClick={() => { setOpenGroup(null); setMobileOpen(open => !open); }}
                    className={cn(controlClass, inactiveClass, "my-2.5 lg:hidden")}
                >
                    {mobileOpen ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
                </button>
                <div id={menuId} className={cn("min-w-0 basis-full flex-col pb-3 lg:flex lg:flex-1 lg:flex-row lg:items-center lg:justify-between lg:gap-4 lg:pb-0", mobileOpen ? "flex" : "hidden")}>
                    <ul className="space-y-1 lg:flex lg:items-center lg:gap-1 lg:space-y-0 lg:whitespace-nowrap">
                        <li>{navLink(session ? "/dashboard" : "/", t("home"))}</li>
                        {isClubPlayer(session?.user?.role) && <li>{navLink("/homework", t("homework"))}</li>}
                        {session && groups.map(({ label, links }) => {
                            const expanded = openGroup === label;
                            const active = links.some(({ href }) => inSection(href));
                            const groupId = `${menuId}-${label}`;
                            return (
                                <li key={label} className="relative" onBlur={event => {
                                    if (expanded && !event.currentTarget.contains(event.relatedTarget)) setOpenGroup(null);
                                }}>
                                    <button
                                        ref={expanded ? groupToggle : undefined}
                                        type="button"
                                        aria-expanded={expanded}
                                        aria-controls={groupId}
                                        onClick={() => setOpenGroup(expanded ? null : label)}
                                        className={cn(controlClass, active ? activeClass : inactiveClass, "hidden lg:flex")}
                                    >
                                        {t(label)}
                                        <ChevronDown aria-hidden="true" className={cn("size-4", expanded && "rotate-180")} />
                                    </button>
                                    <p className="px-3 pt-2 text-xs font-semibold text-gray-500 lg:hidden dark:text-gray-400">{t(label)}</p>
                                    <ul
                                        id={groupId}
                                        aria-label={t(label)}
                                        className={cn("ml-3 border-l border-gray-200 pl-2 lg:absolute lg:left-0 lg:top-full lg:z-20 lg:ml-0 lg:mt-1 lg:min-w-44 lg:rounded-xl lg:border lg:bg-white lg:p-1 lg:shadow-lg dark:border-gray-700 lg:dark:bg-gray-900", !expanded && "lg:hidden")}
                                    >
                                        {links.map(({ href, label }) => <li key={href}>{navLink(href, t(label))}</li>)}
                                    </ul>
                                </li>
                            );
                        })}
                        {!session && <li>{navLink("/fun", t("fun"))}</li>}
                        {(!session || parent || session.user.role === "STUDENT") && (
                            <li>{navLink("/family", t(session?.user?.role === "STUDENT" ? "family" : "parentDashboard"))}</li>
                        )}
                        {session?.user?.role === "COACH" && (
                            <li>{navLink("/coach/dashboard", t("coachDashboard"), "/coach")}</li>
                        )}
                    </ul>
                    <div className="relative mt-2 flex min-w-0 items-center gap-2 border-t border-gray-200 px-3 pt-2 lg:mt-0 lg:border-0 lg:px-0 lg:pt-0 dark:border-gray-700">
                        <label className="shrink-0">
                            <span className="sr-only">{t("language")}</span>
                            <LanguageSwitcher />
                        </label>
                        <EffectsMenu className={cn(controlClass, inactiveClass, "shrink-0 lg:px-2")} />
                        {session ? (
                            <>
                                <span className="min-w-0 max-w-40 truncate text-sm text-gray-700 dark:text-gray-200">
                                    {session.user?.name}
                                </span>
                                <button
                                    type="button"
                                    aria-label={t("logout")}
                                    onClick={() => { closeMenus(); void signOut(); }}
                                    className={cn(controlClass, inactiveClass, "shrink-0 lg:px-2")}
                                >
                                    <LogOut className="size-5" aria-hidden="true" />
                                </button>
                            </>
                        ) : (
                            <button
                                type="button"
                                onClick={() => { closeMenus(); void signIn("lichess", { callbackUrl: `/${locale}/dashboard` }); }}
                                className={cn(controlClass, "bg-blue-600 text-white hover:bg-blue-700")}
                            >
                                {t("login")}
                            </button>
                        )}
                    </div>
                </div>
            </div>
            <ClubSwitcher />
        </nav>
    );
}

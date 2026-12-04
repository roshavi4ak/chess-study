"use client";

import { useState, useEffect, type ComponentProps } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import OpeningCard from "@/components/OpeningCard";
import PracticeCard from "@/components/PracticeCard";
import { Link as LocalizedLink } from "@/i18n/navigation";

type OpeningSummary = ComponentProps<typeof OpeningCard>["opening"] & { createdBy: string };
type PracticeSummary = ComponentProps<typeof PracticeCard>["practice"] & { createdBy: string };

// API function to fetch openings
async function fetchOpenings(): Promise<OpeningSummary[]> {
    const response = await fetch("/api/openings", {
        method: "GET",
        headers: {
            "Content-Type": "application/json",
        },
    });
    
    if (!response.ok) {
        throw new Error(`Failed to fetch openings: ${response.status}`);
    }
    
    return response.json();
}

// API function to fetch practices
async function fetchPractices(): Promise<PracticeSummary[]> {
    const response = await fetch("/api/practices", {
        method: "GET",
        headers: {
            "Content-Type": "application/json",
        },
    });
    
    if (!response.ok) {
        throw new Error(`Failed to fetch practices: ${response.status}`);
    }
    
    return response.json();
}

export default function OpeningsPage() {
    const { data: session } = useSession();
    const navigationT = useTranslations("Navigation");
    const openingsT = useTranslations("Openings");
    const commonT = useTranslations("Common");
    const lessonsT = useTranslations("LogicalChess");
    
    const [openings, setOpenings] = useState<OpeningSummary[]>([]);
    const [practices, setPractices] = useState<PracticeSummary[]>([]);
    const [error, setError] = useState<Error | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const loadData = async () => {
            try {
                setLoading(true);
                const [fetchedOpenings, fetchedPractices] = await Promise.all([
                    fetchOpenings(),
                    fetchPractices()
                ]);
                setOpenings(fetchedOpenings);
                setPractices(fetchedPractices);
            } catch (err) {
                console.error('[Openings] Error fetching data:', err);
                setError(err as Error);
            } finally {
                setLoading(false);
            }
        };

        loadData();
    }, []);

    const isCoach = session?.user?.role === "COACH";
    const userId = session?.user?.id;

    // If there's an error, show it to the user
    if (error) {
        return (
            <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
                <div className="px-4 py-6 sm:px-0">
                    <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
                        <h2 className="font-bold text-xl mb-2">{commonT("errorLoading", { name: navigationT("openings") })}</h2>
                        <p className="mb-2">{commonT("tryAgainLater", { name: navigationT("openings").toLowerCase() })}</p>
                        <details className="mt-2">
                            <summary className="cursor-pointer font-semibold">{commonT("technicalDetails")}</summary>
                            <pre className="mt-2 text-xs overflow-auto bg-red-50 p-2 rounded">
                                {error.message}
                            </pre>
                        </details>
                    </div>
                </div>
            </main>
        );
    }

    // Loading state
    if (loading) {
        return (
            <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
                <div className="px-4 py-6 sm:px-0">
                    <div className="flex min-h-screen items-center justify-center">
                        <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-blue-600"></div>
                    </div>
                </div>
            </main>
        );
    }

    return (
        <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
            <div className="px-4 py-6 sm:px-0 space-y-12">
                {/* Opening Studies Section */}
                <section>
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
                            {navigationT("openings")}
                        </h1>
                        <div className="flex flex-wrap items-center gap-3">
                            <LocalizedLink href="/fun/logical-chess" className="rounded-md bg-blue-50 px-4 py-2 font-medium text-blue-800 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-200">
                                {lessonsT("title")}
                            </LocalizedLink>
                            {isCoach && (
                                <Link
                                    href="/openings/create"
                                    className="bg-green-600 text-white px-4 py-2 rounded-md hover:bg-green-700"
                                >
                                    {openingsT("createOpening")}
                                </Link>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {openings.length === 0 ? (
                            <p className="text-gray-500">{openingsT("noOpeningsFound")}</p>
                        ) : (
                            openings.map((opening) => (
                                <OpeningCard
                                    key={opening.id}
                                    opening={opening}
                                    isCreator={userId === opening.createdBy}
                                />
                            ))
                        )}
                    </div>
                </section>

                {/* Practice Openings Section */}
                <section>
                    <div className="flex justify-between items-center mb-6">
                        <div>
                            <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
                                {openingsT("practiceOpenings")}
                            </h2>
                            <p className="text-sm text-gray-500 mt-1">
                                {openingsT("practiceOpeningsDesc")}
                            </p>
                        </div>
                        {isCoach && (
                            <Link
                                href="/practices/create"
                                className="bg-purple-600 text-white px-4 py-2 rounded-md hover:bg-purple-700"
                            >
                                {openingsT("createPractice")}
                            </Link>
                        )}
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {practices.length === 0 ? (
                            <p className="text-gray-500">{openingsT("noPracticesFound")}</p>
                        ) : (
                            practices.map((practice) => (
                                <PracticeCard
                                    key={practice.id}
                                    practice={practice}
                                    isCreator={userId === practice.createdBy}
                                />
                            ))
                        )}
                    </div>
                </section>
            </div>
        </main>
    );
}

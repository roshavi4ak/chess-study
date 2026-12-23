"use client";

import { useTranslations } from 'next-intl';
import { signIn, useSession } from 'next-auth/react';
import { useRouter, useParams } from 'next/navigation';
import { useEffect } from 'react';
import { Link } from '@/i18n/navigation';
import Character from '@/components/Character';

export default function Home() {
  const t = useTranslations('HomePage');
  const { status } = useSession();
  const router = useRouter();
  const params = useParams();
  const locale = params.locale as string;

  useEffect(() => {
    if (status === 'authenticated') {
      router.replace(`/${locale}/dashboard`);
    }
  }, [status, locale, router]);

  if (status === 'loading' || status === 'authenticated') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 dark:bg-gray-950">
        <div className="relative">
          <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-blue-600"></div>
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="h-8 w-8 bg-blue-600 rounded-full animate-pulse"></div>
          </div>
        </div>
      </div>
    );
  }

  const titleWords = t('title').split(' ');
  const firstPart = titleWords.length <= 2 ? titleWords.join(' ') : titleWords.slice(0, 2).join(' ');
  const secondPart = titleWords.length <= 2 ? '' : titleWords.slice(2).join(' ');

  return (
    <main className="relative flex min-h-[calc(100svh-4rem)] flex-col items-center justify-center overflow-hidden bg-white px-4 py-10 sm:px-6 sm:py-16 dark:bg-gray-900">
      {/* Background Decorative Elements */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden z-0 pointer-events-none">
        <div className="absolute -top-[10%] -left-[10%] w-[40%] h-[40%] bg-blue-100 dark:bg-blue-900/20 rounded-full blur-3xl opacity-50 animate-pulse"></div>
        <div className="absolute -bottom-[10%] -right-[10%] w-[40%] h-[40%] bg-indigo-100 dark:bg-indigo-900/20 rounded-full blur-3xl opacity-50 animate-pulse" style={{ animationDelay: '2s' }}></div>
      </div>

      <div className="relative z-10 w-full max-w-4xl text-center">
        <h1 className="mb-5 text-balance wrap-break-word text-[clamp(2rem,10vw,3.75rem)] leading-tight font-black tracking-tight sm:mb-8 md:text-7xl">
          <span className="block text-gray-900 dark:text-white">
            {firstPart}
          </span>
          {secondPart && (
            <span className="bg-clip-text text-transparent bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-400 dark:to-indigo-400">
              {secondPart}
            </span>
          )}
        </h1>

        <p className="mx-auto mb-7 max-w-2xl text-pretty text-base leading-relaxed text-gray-600 sm:mb-10 sm:text-xl md:text-2xl dark:text-gray-400">
          {t('subtitle')}
        </p>

        <div className="mb-7 flex flex-col items-center gap-4 sm:mb-10">
          <p className="relative rounded-2xl border border-gray-200 bg-white px-5 py-3 text-lg font-bold text-gray-900 shadow-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white">{t('hello')}</p>
          <div className="flex items-end justify-center gap-8 sm:gap-12">
            <Character who="sloth" mood="wave" className="h-20 w-20 sm:h-28 sm:w-28" />
            <Character who="rook" mood="wave" className="h-24 w-24 sm:h-32 sm:w-32" />
            <Character who="lion" mood="wave" className="h-20 w-20 sm:h-28 sm:w-28" />
          </div>
        </div>

        <div className="mx-auto flex max-w-xs flex-col justify-center gap-3 sm:max-w-none sm:flex-row">
          <Link
            href="/fun/visual-quiz"
            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-blue-600 px-6 py-3 text-lg font-bold text-white shadow-sm hover:bg-blue-700"
          >
            {t('tryPuzzle')}
          </Link>
          <button
            type="button"
            onClick={() => signIn('lichess', { callbackUrl: `/${locale}/dashboard` })}
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-gray-300 bg-white px-6 py-3 text-lg font-semibold text-gray-900 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-white dark:hover:bg-gray-700"
          >
            {t('login')}
          </button>
        </div>
      </div>
    </main>
  );
}

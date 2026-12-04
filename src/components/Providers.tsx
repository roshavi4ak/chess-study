"use client";

import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl';
import { SessionProvider } from "next-auth/react";
import StudentActivityTracker from "./StudentActivityTracker";

export default function Providers({
  children,
  messages,
  locale
}: {
  children: React.ReactNode;
  messages: AbstractIntlMessages;
  locale: string;
}) {
  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <SessionProvider>
        <StudentActivityTracker />
        {children}
      </SessionProvider>
    </NextIntlClientProvider>
  );
}

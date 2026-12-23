"use client";

import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl';
import { SessionProvider } from "next-auth/react";
import StudentActivityTracker from "./StudentActivityTracker";
import AccountSetup from "./AccountSetup";
import { EffectsRoot } from "./EffectsMenu";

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
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="Europe/Sofia">
      <SessionProvider>
        <EffectsRoot />
        <AccountSetup />
        <StudentActivityTracker />
        {children}
      </SessionProvider>
    </NextIntlClientProvider>
  );
}

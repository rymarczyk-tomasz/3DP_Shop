"use client";

import { User } from "lucide-react";
import Link from "next/link";
import { authContent } from "@/content/pl/auth";
import { layoutContent } from "@/content/pl/layout";
import { useSignedIn } from "@/lib/auth/use-session-state";

// A client island: the layout stays static and reads no cookies. The server HTML shows
// "Zaloguj się"; the session check in the browser switches it to "Moje konto".
export function AccountLink() {
  const signedIn = useSignedIn();

  return (
    <Link
      href={signedIn ? "/konto" : "/logowanie"}
      className="inline-flex h-tap items-center gap-2 rounded-full bg-surface px-4 font-semibold hover:bg-surface-2"
    >
      <User aria-hidden className="size-5" />
      {signedIn ? authContent.header.account : layoutContent.header.login}
    </Link>
  );
}

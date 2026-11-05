"use client";

import Link from "next/link";
import { layoutContent } from "@/content/pl/layout";
import { authClient } from "@/lib/auth/client";

const { account } = layoutContent.footer;

// A client island like AccountLink: the shop layout stays static and reads no cookies. The
// server HTML lists "Zaloguj się"; once the browser knows the customer is signed in, the link
// goes ("Moje zamówienia" already leads to the account).
export function FooterAccountLinks({ className }: { className: string }) {
  const { data } = authClient.useSession();
  const signedIn = Boolean(data?.user);
  const links = signedIn
    ? account.links.filter((link) => link.href !== account.signInHref)
    : account.links;

  return links.map((link) => (
    <li key={link.href}>
      <Link href={link.href} className={className}>
        {link.label}
      </Link>
    </li>
  ));
}

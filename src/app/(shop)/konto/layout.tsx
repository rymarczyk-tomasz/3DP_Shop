import type { ReactNode } from "react";
import { AccountNav } from "@/components/account/AccountNav";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { Role } from "@/generated/prisma/enums";
import { requireUser } from "@/lib/auth/session";

// The account sits inside the shop layout (full header and footer). Each page checks the session
// again; this layout only needs it for the admin link.
export default async function AccountLayout({ children }: { children: ReactNode }) {
  const { user } = await requireUser("/konto");

  return (
    // minmax(0, 1fr): an "auto" column would grow to the width of the nav's pill row (its
    // min-content), widening the whole page on a phone instead of letting the row scroll.
    <div className="page-shell grid grid-cols-[minmax(0,1fr)] items-start gap-5 py-8 lg:grid-cols-[272px_minmax(0,1fr)] lg:gap-6">
      <AccountNav isAdmin={user.role === Role.ADMIN} />
      <div className="min-w-0">{children}</div>
      <div className="lg:hidden">
        <SignOutButton className="w-full" />
      </div>
    </div>
  );
}

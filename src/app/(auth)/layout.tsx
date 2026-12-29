import { connection } from "next/server";
import type { ReactNode } from "react";
import { SimpleLayout } from "@/components/shop/SimpleLayout";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  // Rendered per request: the scripts carry the nonce of its policy (src/proxy.ts).
  await connection();
  return <SimpleLayout>{children}</SimpleLayout>;
}

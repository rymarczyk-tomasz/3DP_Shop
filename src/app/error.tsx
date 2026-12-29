"use client";

import { FailurePage, type FailurePageProps } from "@/components/shop/FailurePage";
import { SimpleLayout } from "@/components/shop/SimpleLayout";

// The checkout, signing in, and a failure in the layout of the shop or the panel itself.
export default function RootError(props: FailurePageProps) {
  return (
    <SimpleLayout>
      <FailurePage {...props} />
    </SimpleLayout>
  );
}

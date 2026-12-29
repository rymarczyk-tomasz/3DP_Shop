"use client";

import { useState } from "react";
import { ActionDialog, type OpenActionDialog } from "@/components/admin/ActionDialog";
import { Input } from "@/components/ui/Input";
import { adminProductsContent } from "@/content/pl/admin-products";
import { leadTimeSchema, maxLeadTimeDays } from "@/lib/validation/admin-products";

const { leadTime: content } = adminProductsContent;

type LeadTimeDialogProps = OpenActionDialog & {
  productName: string;
  onSubmit: (days: number) => void;
};

// Asked once, when a product becomes made to order for the first time.
export function LeadTimeDialog({ productName, onSubmit, ...dialog }: LeadTimeDialogProps) {
  const [value, setValue] = useState("");
  const days = leadTimeSchema.safeParse(value === "" ? undefined : Number(value));

  return (
    <ActionDialog
      open
      texts={{ ...content, description: content.description(productName) }}
      onSubmit={() => {
        if (days.success) onSubmit(days.data);
      }}
      submitDisabled={!days.success}
      {...dialog}
    >
      <Input
        type="number"
        inputMode="numeric"
        min={1}
        max={maxLeadTimeDays}
        step={1}
        required
        label={content.label}
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
    </ActionDialog>
  );
}

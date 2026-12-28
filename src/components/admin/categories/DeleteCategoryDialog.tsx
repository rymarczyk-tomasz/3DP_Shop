import { useState } from "react";
import { ActionDialog, type OpenActionDialog } from "@/components/admin/ActionDialog";
import { Select } from "@/components/ui/Select";
import { adminCategoriesContent } from "@/content/pl/admin-categories";
import type { AdminCategoryRow } from "@/lib/types/admin-categories";

const { deletion: content } = adminCategoriesContent;

type DeleteCategoryDialogProps = OpenActionDialog & {
  category: AdminCategoryRow;
  // The categories that can take over its address.
  others: readonly AdminCategoryRow[];
  onSubmit: (successorId: string) => void;
};

// Mounted only while open.
export function DeleteCategoryDialog({
  category,
  others,
  onSubmit,
  ...dialog
}: DeleteCategoryDialogProps) {
  const [successorId, setSuccessorId] = useState("");
  return (
    <ActionDialog
      {...dialog}
      open
      danger
      texts={{
        title: content.title,
        description: content.description(category.name, category.deletedProducts),
        submit: content.submit,
      }}
      submitDisabled={!successorId}
      onSubmit={() => onSubmit(successorId)}
    >
      <Select
        label={content.successor}
        value={successorId}
        onChange={(event) => setSuccessorId(event.target.value)}
      >
        <option value="">{content.choose}</option>
        {others.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </Select>
    </ActionDialog>
  );
}

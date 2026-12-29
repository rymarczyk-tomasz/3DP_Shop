"use client";

import { useState } from "react";
import { ActionToast } from "@/components/admin/ActionToast";
import { CardTable } from "@/components/admin/CardTable";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { adminCategoriesContent, categoryActionErrors } from "@/content/pl/admin-categories";
import { deleteCategory, moveCategory, setCategoryVisibility } from "@/lib/admin/category-actions";
import type { AdminCategoryRow } from "@/lib/types/admin-categories";
import { CategoryRow } from "./CategoryRow";
import { DeleteCategoryDialog } from "./DeleteCategoryDialog";

const { list, deletion, notices } = adminCategoriesContent;

const columns = [
  list.category,
  list.products,
  list.order,
  list.showInNav,
  list.showOnHome,
  list.actions,
];

// The categories in the order of the shop's menu, with their one-click changes.
export function CategoriesTable({ categories }: { categories: readonly AdminCategoryRow[] }) {
  const { message, setMessage, pending, run, messageRef } = useAdminAction(categoryActionErrors);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // From the fresh list, so the dialog shows what a refused deletion would delete now.
  const deleting = categories.find(({ id }) => id === deletingId);

  function askToDelete(category: AdminCategoryRow) {
    const refusal =
      category.products > 0
        ? deletion.hasProducts(category.name, category.products)
        : categories.length === 1
          ? deletion.last
          : null;
    setMessage(refusal === null ? null : { text: refusal, failed: true });
    if (refusal === null) setDeletingId(category.id);
  }

  return (
    <>
      <CardTable caption={list.caption} columns={columns} pending={pending}>
        {categories.map((category, index) => {
          const { id: categoryId, name } = category;
          return (
            <CategoryRow
              key={categoryId}
              category={category}
              index={index}
              count={categories.length}
              onMove={(to) =>
                run(
                  () => moveCategory({ categoryId, to, order: categories.map(({ id }) => id) }),
                  () => notices.moved(name, to + 1, categories.length),
                )
              }
              onVisibility={(place, visible) =>
                run(
                  () => setCategoryVisibility({ categoryId, place, visible }),
                  () => notices[place](name, visible),
                )
              }
              onDelete={() => askToDelete(category)}
            />
          );
        })}
      </CardTable>

      {deleting && (
        <DeleteCategoryDialog
          category={deleting}
          others={categories.filter(({ id }) => id !== deleting.id)}
          pending={pending}
          message={message}
          onClose={() => setDeletingId(null)}
          onSubmit={(successorId) =>
            run(
              () =>
                deleteCategory({ categoryId: deleting.id, version: deleting.version, successorId }),
              () => {
                setDeletingId(null);
                return notices.deleted(deleting.name);
              },
            )
          }
        />
      )}

      <ActionToast
        message={deleting ? null : message}
        messageRef={messageRef}
        onClose={() => setMessage(null)}
      />
    </>
  );
}

"use server";

import * as changes from "@/lib/admin/category-changes";
import * as saves from "@/lib/admin/category-save";
import { catalogActionRunner } from "@/lib/admin/run-catalog-action";
import { categoryActionRefusals, type CategoryActionResult } from "@/lib/types/admin-categories";
import {
  categoryVisibilitySchema,
  createCategorySchema,
  deleteCategorySchema,
  moveCategorySchema,
  updateCategorySchema,
} from "@/lib/validation/category-form";

const runCategoryAction = catalogActionRunner(categoryActionRefusals);

type Changed = CategoryActionResult<{ changed: boolean }>;

export async function createCategory(input: unknown): CategoryActionResult<{ categoryId: string }> {
  return runCategoryAction("category-create", createCategorySchema, input, ({ category }, actor) =>
    saves.createCategory(category, actor),
  );
}

export async function updateCategory(
  input: unknown,
): CategoryActionResult<{ version: string; slug: string }> {
  return runCategoryAction(
    "category-update",
    updateCategorySchema,
    input,
    ({ categoryId, version, category }, actor) =>
      saves.updateCategory(categoryId, version, category, actor),
  );
}

export async function setCategoryVisibility(input: unknown): Changed {
  return runCategoryAction(
    "category-visibility",
    categoryVisibilitySchema,
    input,
    ({ categoryId, place, visible }, actor) =>
      changes.setCategoryVisibility(categoryId, place, visible, actor),
  );
}

export async function moveCategory(input: unknown): Changed {
  return runCategoryAction(
    "category-move",
    moveCategorySchema,
    input,
    ({ categoryId, order, to }, actor) => changes.moveCategory(categoryId, order, to, actor),
  );
}

export async function deleteCategory(input: unknown): Changed {
  return runCategoryAction(
    "category-delete",
    deleteCategorySchema,
    input,
    ({ categoryId, version, successorId }, actor) =>
      changes.deleteCategory(categoryId, version, successorId, actor),
  );
}

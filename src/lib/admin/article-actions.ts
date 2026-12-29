"use server";

import * as changes from "@/lib/admin/article-changes";
import { catalogActionRunner } from "@/lib/admin/run-catalog-action";
import { articleActionRefusals, type ArticleActionResult } from "@/lib/types/admin-articles";
import {
  createArticleSchema,
  deleteArticleSchema,
  publishArticleSchema,
  updateArticleSchema,
} from "@/lib/validation/article-form";

const runArticleAction = catalogActionRunner(articleActionRefusals);

type Changed = ArticleActionResult<{ changed: boolean }>;

export async function createArticle(input: unknown): ArticleActionResult<{ articleId: string }> {
  return runArticleAction("article-create", createArticleSchema, input, ({ article }, actor) =>
    changes.createArticle(article, actor),
  );
}

export async function updateArticle(
  input: unknown,
): ArticleActionResult<{ version: string; slug: string }> {
  return runArticleAction(
    "article-update",
    updateArticleSchema,
    input,
    ({ articleId, version, article }, actor) =>
      changes.updateArticle(articleId, version, article, actor),
  );
}

export async function setArticlePublished(input: unknown): Changed {
  return runArticleAction(
    "article-publish",
    publishArticleSchema,
    input,
    ({ articleId, version, published }, actor) =>
      changes.setArticlePublished(articleId, version, published, actor),
  );
}

export async function deleteArticle(input: unknown): Changed {
  return runArticleAction(
    "article-delete",
    deleteArticleSchema,
    input,
    ({ articleId, version }, actor) => changes.deleteArticle(articleId, version, actor),
  );
}

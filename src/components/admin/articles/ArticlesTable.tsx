"use client";

import { useState } from "react";
import { ActionDialog } from "@/components/admin/ActionDialog";
import { ActionToast } from "@/components/admin/ActionToast";
import {
  CardCell,
  CardEditActions,
  CardHeading,
  CardRow,
  CardSwitch,
  CardTable,
} from "@/components/admin/CardTable";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { adminArticlesContent, articleActionErrors } from "@/content/pl/admin-articles";
import { deleteArticle, setArticlePublished } from "@/lib/admin/article-actions";
import { articleEditPath } from "@/lib/admin/article-paths";
import { formatDatePL } from "@/lib/dates";
import { articlePath } from "@/lib/guide/paths";
import type { AdminArticleRow } from "@/lib/types/admin-articles";

const { list, deletion, notices } = adminArticlesContent;

const columns = [list.article, list.dates, list.published, list.actions];

function stateOf({ published, publishedAt }: AdminArticleRow): string {
  if (!publishedAt) return list.draft;
  return published ? list.publishedAt(formatDatePL(publishedAt)) : list.hidden;
}

export function ArticlesTable({ articles }: { articles: readonly AdminArticleRow[] }) {
  const { message, setMessage, pending, run, messageRef } = useAdminAction(articleActionErrors);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // From the fresh list, so a refused deletion can be repeated for what is there now.
  const deleting = articles.find(({ id }) => id === deletingId);

  return (
    <>
      {articles.length > 0 && (
        <CardTable caption={list.caption} columns={columns} pending={pending}>
          {articles.map((article) => {
            const { id: articleId, version, title, coverUrl } = article;
            return (
              <CardRow key={articleId}>
                <CardHeading name={title} image={coverUrl ? { url: coverUrl, alt: "" } : null}>
                  {articlePath(article.slug)}
                </CardHeading>
                <CardCell>
                  {stateOf(article)}
                  <span className="block text-[13px] text-muted">
                    {list.updatedAt(formatDatePL(article.updatedAt))}
                  </span>
                </CardCell>
                <CardCell>
                  <CardSwitch
                    column={list.published}
                    label={list.publishedArticle(title)}
                    checked={article.published}
                    onChange={(published) =>
                      run(
                        () => setArticlePublished({ articleId, version, published }),
                        () => notices.published(title, published),
                      )
                    }
                  />
                </CardCell>
                <CardEditActions
                  name={title}
                  editHref={articleEditPath(articleId)}
                  onDelete={() => {
                    setMessage(null);
                    setDeletingId(articleId);
                  }}
                />
              </CardRow>
            );
          })}
        </CardTable>
      )}

      {deleting && (
        <ActionDialog
          open
          danger
          texts={{
            title: deletion.title,
            description: deletion.description(deleting.title, deleting.publishedAt !== null),
            submit: deletion.submit,
          }}
          pending={pending}
          message={message}
          onClose={() => setDeletingId(null)}
          onSubmit={() =>
            run(
              () => deleteArticle({ articleId: deleting.id, version: deleting.version }),
              () => {
                setDeletingId(null);
                return notices.deleted(deleting.title);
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

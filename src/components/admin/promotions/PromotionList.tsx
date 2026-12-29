import { useState, type ReactNode } from "react";
import { ActionDialog } from "@/components/admin/ActionDialog";
import { ActionToast } from "@/components/admin/ActionToast";
import {
  CardActions,
  CardCell,
  CardHeading,
  CardRow,
  CardSwitch,
  CardTable,
} from "@/components/admin/CardTable";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button, ButtonLink } from "@/components/ui/Button";
import { adminPromotionsContent, promotionActionErrors } from "@/content/pl/admin-promotions";
import type { PromotionActionResult, PromotionRow } from "@/lib/types/admin-promotions";
import { PromotionStateBadge } from "./PromotionStateBadge";

const { list, deletion, notices, validity } = adminPromotionsContent;

// What one row shows of its own, next to what every promotion has.
type RowView = {
  name: string;
  description: ReactNode;
  // The cells between the name and the dates.
  cells: ReactNode;
  editHref: string;
  // Known to be a part of the history, so only the switch is left.
  keepReason?: string;
};

type PromotionListProps<Row extends PromotionRow> = {
  caption: string;
  // The last two are the switch and the buttons.
  columns: readonly string[];
  rows: readonly Row[];
  viewOf: (row: Row) => RowView;
  setActive: (input: {
    id: string;
    version: string;
    active: boolean;
  }) => PromotionActionResult<unknown>;
  remove: (input: { id: string; version: string }) => PromotionActionResult<unknown>;
};

// The list of discount codes and of automatic promotions: state, switch, edition and deletion.
export function PromotionList<Row extends PromotionRow>({
  caption,
  columns,
  rows,
  viewOf,
  setActive,
  remove,
}: PromotionListProps<Row>) {
  const { message, setMessage, pending, run, messageRef } = useAdminAction(promotionActionErrors);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // From the fresh list, so a refused deletion can be repeated for what is there now.
  const deleting = rows.find(({ id }) => id === deletingId);
  const switchColumn = columns.at(-2) ?? "";

  return (
    <>
      <CardTable caption={caption} columns={columns} pending={pending}>
        {rows.map((row) => {
          const { id, version, active, state } = row;
          const { name, description, cells, editHref, keepReason } = viewOf(row);
          return (
            <CardRow key={id}>
              <CardHeading name={name}>{description}</CardHeading>
              {cells}
              <CardCell>{validity(row.days)}</CardCell>
              <CardCell>
                <PromotionStateBadge state={state} />
              </CardCell>
              <CardCell>
                <CardSwitch
                  column={switchColumn}
                  label={list.active(name)}
                  checked={active}
                  onChange={(next) =>
                    run(
                      () => setActive({ id, version, active: next }),
                      () => notices.switched(name, next),
                    )
                  }
                />
              </CardCell>
              <CardActions>
                <ButtonLink
                  href={editHref}
                  variant="secondary"
                  size="sm"
                  aria-label={list.editItem(name)}
                >
                  {list.edit}
                </ButtonLink>
                <Button
                  variant="danger"
                  size="sm"
                  aria-label={list.deleteItem(name)}
                  onClick={() => {
                    setMessage(keepReason ? { text: keepReason, failed: true } : null);
                    if (!keepReason) setDeletingId(id);
                  }}
                >
                  {list.delete}
                </Button>
              </CardActions>
            </CardRow>
          );
        })}
      </CardTable>

      {deleting && (
        <ActionDialog
          open
          danger
          texts={{
            title: deletion.title,
            description: deletion.description(viewOf(deleting).name),
            submit: deletion.submit,
          }}
          pending={pending}
          message={message}
          onClose={() => setDeletingId(null)}
          onSubmit={() =>
            run(
              () => remove({ id: deleting.id, version: deleting.version }),
              () => {
                setDeletingId(null);
                return notices.deleted(viewOf(deleting).name);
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

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type FieldValues, type Resolver, type DefaultValues } from "react-hook-form";
import type { z } from "zod";
import { useSaveForm } from "@/components/admin/form/use-save-form";
import { promotionActionErrors } from "@/content/pl/admin-promotions";
import { createPromotion, updatePromotion } from "@/lib/admin/promotion-actions";
import { promotionEditPath } from "@/lib/admin/promotion-paths";

type PromotionFormOptions<Input extends FieldValues> = {
  schema: z.ZodType<unknown, Input>;
  // Null adds a new one.
  promotion: { id: string; version: string; values: Input } | null;
  empty: Input;
  // Said when the page was opened right after the promotion was added.
  added: string | null;
};

// The form of a scheduled sale and of a bundle: both are saved by the same two actions.
export function usePromotionForm<Input extends FieldValues>({
  schema,
  promotion,
  empty,
  added,
}: PromotionFormOptions<Input>) {
  const form = useForm<Input>({
    // The output is read on the server only.
    resolver: zodResolver(schema as never) as unknown as Resolver<Input>,
    mode: "onTouched",
    defaultValues: (promotion?.values ?? empty) as DefaultValues<Input>,
  });
  const save = useSaveForm({
    form,
    version: promotion?.version ?? null,
    added,
    errors: promotionActionErrors,
    fieldOf: {},
    staleRefusal: "promotion_changed",
    create: async (values) => {
      const result = await createPromotion({ promotion: values });
      if (!result.ok) return result;
      return { ok: true, data: { href: `${promotionEditPath(result.data.id)}?dodano=1` } };
    },
    update: (values, version) => updatePromotion({ id: promotion?.id, version, promotion: values }),
  });
  return { form, save };
}

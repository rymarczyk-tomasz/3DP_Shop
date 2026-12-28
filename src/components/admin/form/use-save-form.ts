import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import type { FieldPath, FieldValues, Path } from "react-hook-form";
import type { FormStatus } from "@/components/ui/StatusLine";
import { adminFormContent as content } from "@/content/pl/admin-form";
import type { AdminActionFailure, AdminActionResult } from "@/lib/types/admin";
import type { FormWith } from "./form-part";

type SaveFormOptions<Values extends FieldValues, Output, Refusal extends string> = {
  form: FormWith<Values, Output>;
  // The state the page was opened with, or null for something new.
  version: string | null;
  // Said when the page opens right after something was added.
  added?: string | null;
  errors: Record<AdminActionFailure | Refusal, string>;
  // Refusals that belong to one field.
  fieldOf?: Partial<Record<NoInfer<Refusal>, Path<Values>>>;
  // The refusal of a form that was opened before someone else saved.
  staleRefusal: NoInfer<Refusal>;
  // The answer is the address of the page of what was added. Settings are never added.
  create?: (values: Values) => Promise<AdminActionResult<{ href: string }, Refusal>>;
  update: (
    values: Values,
    version: string,
  ) => Promise<AdminActionResult<{ version: string; slug?: string }, Refusal>>;
};

// Saving the form of one page of the panel: the version, the message in the bar, the focus and
// the warning before unsaved changes are lost. <EditForm> shows it.
export function useSaveForm<Values extends FieldValues, Output, Refusal extends string>({
  form,
  version: openedVersion,
  added = null,
  errors,
  fieldOf = {},
  staleRefusal,
  create,
  update,
}: SaveFormOptions<Values, Output, Refusal>) {
  const router = useRouter();
  const { isDirty } = form.formState;
  const [saving, setSaving] = useState(false);
  // What gets the focus once the fields can be used again.
  const focusAfterSave = useRef<(() => void) | null>(null);
  // The state this form was opened with, or last saved. Not the one from the props: those are
  // read again after every action and would hide a change made elsewhere.
  const [version, setVersion] = useState(openedVersion);
  const [stale, setStale] = useState(false);
  const [status, setStatus] = useState<FormStatus | null>(
    added === null ? null : { ok: true, text: added },
  );

  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  useEffect(() => {
    if (saving) return;
    focusAfterSave.current?.();
    focusAfterSave.current = null;
  }, [saving]);

  async function submit() {
    const focused = document.activeElement;
    focusAfterSave.current = () => {
      if (document.activeElement !== document.body) return;
      // By name: the fields of a list are new elements after the save.
      if (focused instanceof HTMLInputElement) form.setFocus(focused.name as FieldPath<Values>);
      else if (focused instanceof HTMLElement) focused.focus();
    };
    setSaving(true);
    const leaving = await send();
    // Something new opens on its own page, and the form it was added with stays closed until then.
    if (!leaving) setSaving(false);
  }

  // True when another page opens now.
  async function send(): Promise<boolean> {
    setStatus(null);
    setStale(false);
    // What was typed in; the server reads it with the same schema.
    const values = form.getValues();
    if (version === null) {
      if (!create) return showRefusal("server_error");
      const result = await create(values).catch(() => null);
      if (!result?.ok) return showRefusal(result?.error ?? "server_error");
      form.reset(values);
      router.replace(result.data.href);
      return true;
    }
    const result = await update(values, version).catch(() => null);
    if (!result?.ok) return showRefusal(result?.error ?? "server_error");
    setVersion(result.data.version);
    // An empty address was made from the name.
    const { slug } = result.data;
    form.reset(slug === undefined ? values : { ...values, slug });
    setStatus({ ok: true, text: content.saved });
    return false;
  }

  function showRefusal(error: AdminActionFailure | Refusal): false {
    const message = errors[error];
    const field = (fieldOf as Partial<Record<string, Path<Values>>>)[error];
    if (field) {
      form.setError(field, { message });
      focusAfterSave.current = () => form.setFocus(field);
    }
    setStale(error === staleRefusal);
    setStatus({ ok: false, text: field ? content.invalid : message });
    return false;
  }

  return {
    isNew: openedVersion === null,
    saving,
    stale,
    // A success is no longer true once something else is typed in.
    status: status?.ok && isDirty ? null : status,
    unsaved: isDirty,
    // For an action next to the save, such as publishing a draft.
    version,
    setVersion,
    onSubmit: (event: SyntheticEvent) =>
      void form.handleSubmit(submit, () => setStatus({ ok: false, text: content.invalid }))(event),
  };
}

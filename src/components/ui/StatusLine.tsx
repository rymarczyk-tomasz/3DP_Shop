export type FormStatus = { ok: boolean; text: string };

// The result of a form or a switch, as plain text next to it. A failure is an alert.
export function StatusLine({ status }: { status: FormStatus | null }) {
  if (!status) return null;
  return (
    <p role={status.ok ? "status" : "alert"} className={status.ok ? "text-success" : "text-danger"}>
      {status.text}
    </p>
  );
}

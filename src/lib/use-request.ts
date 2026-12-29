import { useState } from "react";

type Answer<E extends string> = { ok: true } | { ok: false; error: E };

// One request to a Server Action that ends the form: pending, then done or a message. A lost
// connection counts as "server_error".
export function useRequest<E extends string>(errors: Record<E | "server_error", string>) {
  const [state, setState] = useState<"idle" | "pending" | "done">("idle");
  const [failure, setFailure] = useState<string | null>(null);

  async function run(call: () => Promise<Answer<E>>): Promise<void> {
    setState("pending");
    setFailure(null);
    const answer = await call().catch(() => ({ ok: false, error: "server_error" }) as const);
    if (!answer.ok) setFailure(errors[answer.error]);
    setState(answer.ok ? "done" : "idle");
  }

  return { pending: state === "pending", done: state === "done", failure, run };
}

import { adminFailures as failures } from "@/content/pl/admin";

function messageFor(body: unknown, errors: Record<string, string>): string {
  const error = (body as { error?: unknown } | null)?.error;
  return typeof error === "string" && Object.hasOwn(errors, error)
    ? errors[error]!
    : failures.server_error;
}

// Saves a file from an admin route. fetch() and not a plain form, so a refusal shows next to the
// button instead of replacing the page. Returns the message of a refusal, or null.
export async function downloadFile(
  url: string,
  {
    body,
    fileName,
    errors = failures,
  }: {
    body?: unknown;
    fileName: string;
    // Every refusal of the route with its message.
    errors?: Record<string, string>;
  },
): Promise<string | null> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
    if (!response.ok) {
      // The proxy answers with its own codes when the session is gone.
      const denied = response.status === 401 || response.status === 403;
      return denied
        ? failures.unauthorized
        : messageFor(await response.json().catch(() => null), errors);
    }
    const objectUrl = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = fileName;
    document.body.append(link);
    link.click();
    link.remove();
    // Safari starts the download after the click handler returns.
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    return null;
  } catch {
    return failures.server_error;
  }
}

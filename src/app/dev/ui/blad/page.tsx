import { requireDevUi } from "../require-dev-ui";

// Fails on purpose, so the error page can be checked.
export default async function DevFailurePage(): Promise<never> {
  await requireDevUi();
  throw new Error("Preview of the error page");
}

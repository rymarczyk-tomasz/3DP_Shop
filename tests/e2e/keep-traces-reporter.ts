import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import type { FullResult, Reporter } from "@playwright/test/reporter";

// Playwright empties test-results/ at the start of every run, so the traces of a failed local
// run are gone as soon as one test is rerun. After a failed local run this reporter copies the
// folder outside the repository: ../<repository folder>-e2e-traces/<date-time>/, or under
// E2E_TRACES_DIR. The newest ten copies are kept. CI uploads its own artefacts instead.

const keptRuns = 10;

export function tracesRoot(cwd: string, env: Record<string, string | undefined>): string {
  return env.E2E_TRACES_DIR?.trim() || path.resolve(cwd, "..", `${path.basename(cwd)}-e2e-traces`);
}

export function runFolderName(now: Date): string {
  return now
    .toISOString()
    .replace(/\.\d+Z$/, "")
    .replace(/[:T]/g, "-");
}

// Copies `source` into a new dated folder under `root` and prunes the oldest copies. Returns the
// new folder, or null when there was nothing to keep.
export function keepRun(source: string, root: string, now: Date): string | null {
  if (!existsSync(source) || readdirSync(source).length === 0) return null;
  const target = path.join(root, runFolderName(now));
  mkdirSync(root, { recursive: true });
  cpSync(source, target, { recursive: true });
  const runs = readdirSync(root).sort();
  for (const old of runs.slice(0, Math.max(runs.length - keptRuns, 0))) {
    rmSync(path.join(root, old), { recursive: true, force: true });
  }
  return target;
}

export default class KeepTracesReporter implements Reporter {
  onEnd(result: FullResult): void {
    if (process.env.CI || result.status === "passed") return;
    try {
      const cwd = process.cwd();
      const target = keepRun(
        path.join(cwd, "test-results"),
        tracesRoot(cwd, process.env),
        new Date(),
      );
      if (target) console.log(`\nFailed run: traces copied to ${target}`);
    } catch (error) {
      // Keeping traces must never fail the run itself.
      console.error("Could not copy test-results:", error instanceof Error ? error.message : error);
    }
  }
}

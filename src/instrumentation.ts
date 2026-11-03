// Runs once when the server starts. The build has no runtime secrets, so it is skipped there.
export async function register(): Promise<void> {
  if (
    process.env.NEXT_RUNTIME !== "nodejs" ||
    process.env.NEXT_PHASE === "phase-production-build"
  ) {
    return;
  }
  const { findProductionConfigProblems } = await import("@/lib/env-check");
  const problems = findProductionConfigProblems();
  if (problems.length > 0) {
    throw new Error(`Refusing to start: ${problems.join("; ")}`);
  }
}

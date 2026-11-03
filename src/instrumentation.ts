// Runs once when the server starts. The build has no runtime secrets, so it is skipped there.
export async function register(): Promise<void> {
  if (
    process.env.NEXT_RUNTIME !== "nodejs" ||
    process.env.NEXT_PHASE === "phase-production-build"
  ) {
    return;
  }
  const { findDevelopmentConfigWarnings, findProductionConfigProblems } =
    await import("@/lib/env-check");
  for (const warning of findDevelopmentConfigWarnings()) {
    console.warn(`[config] ${warning}`);
  }
  const problems = findProductionConfigProblems();
  if (problems.length > 0) {
    throw new Error(`Refusing to start: ${problems.join("; ")}`);
  }
}

import { pauseForNavigation } from "@/lib/analytics/tracker";

// Zod tries whether it may build code from text and falls back when it may not. The strict policy
// (src/lib/security/csp.ts) never allows it, so skip the attempt, which the browser reports as an
// error. Set directly, because importing Zod here would put it into every page.
Object.assign(globalThis, { __zod_globalConfig: { jitless: true } });

// Next.js calls this before the address in the browser changes.
export function onRouterTransitionStart(url: string): void {
  pauseForNavigation(url);
}

import { pauseForNavigation } from "@/lib/analytics/tracker";

// Next.js calls this before the address in the browser changes.
export function onRouterTransitionStart(url: string): void {
  pauseForNavigation(url);
}

"use client";

import { type ReactNode, useEffect, useRef } from "react";

// The height and the bottom margin change together and always add up to the full height, so the
// page below never moves. The attribute is set directly, so scrolling causes no React render.
export function StickyHeaderFrame({ children }: { children: ReactNode }) {
  const sentinelRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    const header = headerRef.current;
    if (!sentinel || !header) return;

    const observer = new IntersectionObserver(([entry]) => {
      header.dataset.compact = String(!entry?.isIntersecting);
    });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div
        ref={sentinelRef}
        aria-hidden
        className="pointer-events-none absolute top-0 left-0 h-[calc(40px+env(safe-area-inset-top))] w-px"
      />
      <header
        ref={headerRef}
        className="group/header sticky top-safe z-30 h-16 shrink-0 border-b border-border bg-bg transition-[height,margin-bottom] duration-200 before:absolute before:inset-x-0 before:bottom-full before:h-[env(safe-area-inset-top)] before:bg-bg data-[compact=true]:mb-3 data-[compact=true]:h-13 data-[compact=true]:bg-surface data-[compact=true]:before:bg-surface motion-reduce:transition-none print:hidden xl:h-24 xl:data-[compact=true]:mb-10 xl:data-[compact=true]:h-14"
      >
        {children}
      </header>
    </>
  );
}

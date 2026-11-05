import { layoutContent } from "@/content/pl/layout";

const { infoBar } = layoutContent;

// Parts without a value (still TODO(owner), see src/content/pl/layout.ts) are left out.
export function InfoBar() {
  const details = [infoBar.freeShipping, infoBar.dispatch].filter((part): part is string =>
    Boolean(part),
  );

  return (
    <div className="bg-surface pt-safe text-[13px] text-muted">
      <p className="page-shell py-2 text-center font-medium">
        {details.length > 0 && (
          <span>
            {details.join(" · ")}
            <span className="hidden sm:inline">{" · "}</span>
          </span>
        )}
        <span
          className={
            details.length > 0
              ? "hidden font-semibold text-accent-text sm:inline"
              : "font-semibold text-accent-text"
          }
        >
          {infoBar.madeInPoland}
        </span>
      </p>
    </div>
  );
}

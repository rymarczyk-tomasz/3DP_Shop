import { layoutContent } from "@/content/pl/layout";

const { infoBar } = layoutContent;

export function InfoBar() {
  return (
    <div className="bg-surface pt-safe text-[13px] text-muted">
      <p className="page-shell py-2 text-center font-medium">
        {infoBar.freeShipping} · {infoBar.dispatch}
        <span className="hidden sm:inline">
          {" · "}
          <span className="font-semibold text-accent-text">{infoBar.madeInPoland}</span>
        </span>
      </p>
    </div>
  );
}

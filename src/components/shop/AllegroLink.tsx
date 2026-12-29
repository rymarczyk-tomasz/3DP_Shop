import { layoutContent } from "@/content/pl/layout";

const { allegroHref, allegroLabel } = layoutContent.footer.contact;

// The shop's page at Allegro: the one way to reach the owner that is always there.
export function AllegroLink({ className }: { className: string }) {
  return (
    <a href={allegroHref} target="_blank" rel="noopener noreferrer" className={className}>
      {allegroLabel}
    </a>
  );
}

import { useSortable } from "@dnd-kit/sortable";
import { GripVertical } from "lucide-react";
import { useRef, type ComponentProps } from "react";
import { OrderButtons } from "@/components/admin/form/OrderButtons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CoverImage } from "@/components/ui/CoverImage";
import { iconButtonStyles } from "@/components/ui/IconButton";
import { Input } from "@/components/ui/Input";
import { productFormContent } from "@/content/pl/product-form";
import { cn } from "@/lib/cn";

const { photos: content } = productFormContent;

type PhotoCardProps = {
  id: string;
  url: string;
  index: number;
  count: number;
  altProps: Omit<ComponentProps<typeof Input>, "label">;
  onMove: (to: number) => void;
  onRemove: () => void;
};

// One photo: dragged by its handle with a mouse, a finger or the keyboard, or moved with the
// buttons.
export function PhotoCard({ id, url, index, count, altProps, onMove, onRemove }: PhotoCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  const handle = useRef<HTMLButtonElement>(null);
  const position = index + 1;
  return (
    <li
      ref={setNodeRef}
      aria-label={content.item(position)}
      style={{
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        transition,
      }}
      className={cn(
        "relative flex flex-col gap-3 rounded-option border bg-surface p-3",
        index === 0 ? "border-2 border-accent-ui" : "border-border",
        isDragging && "z-10 shadow-lg",
      )}
    >
      <div className="relative aspect-4/3 overflow-hidden rounded-media bg-surface-2">
        <CoverImage
          image={{ url, alt: "" }}
          sizes="(min-width: 1280px) 20rem, (min-width: 640px) 45vw, 90vw"
        />
        {index === 0 && <Badge className="absolute top-2 left-2">{content.main}</Badge>}
      </div>
      <div className="flex items-center justify-between">
        {/* touch-none: on a phone the finger drags the photo instead of scrolling the page. */}
        <button
          type="button"
          ref={(node) => {
            handle.current = node;
            setActivatorNodeRef(node);
          }}
          {...attributes}
          {...listeners}
          aria-label={content.drag(position)}
          className={iconButtonStyles({
            variant: "ghost",
            className: "cursor-grab touch-none active:cursor-grabbing",
          })}
        >
          <GripVertical aria-hidden className="size-5" />
        </button>
        <OrderButtons
          labels={content}
          index={index}
          count={count}
          onMove={onMove}
          onRemove={onRemove}
        />
      </div>
      <Input label={content.alt} hint={index === 0 ? content.altHint : undefined} {...altProps} />
      {index > 0 && (
        <Button
          variant="secondary"
          size="sm"
          aria-label={content.makeMain(position)}
          onClick={() => {
            // This button disappears with the move; the focus stays on the same photo.
            handle.current?.focus();
            onMove(0);
          }}
        >
          {content.makeMainShort}
        </Button>
      )}
    </li>
  );
}

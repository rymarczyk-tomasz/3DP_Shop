import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { IconButton } from "@/components/ui/IconButton";

type OrderButtonsProps = {
  labels: {
    earlier: (position: number) => string;
    later: (position: number) => string;
    remove: (position: number) => string;
  };
  index: number;
  count: number;
  onMove: (to: number) => void;
  onRemove: () => void;
};

// Moves an item of a list one place or takes it away, without dragging. aria-disabled, because the
// button that just moved an item to the end of the list must keep the focus.
export function OrderButtons({ labels, index, count, onMove, onRemove }: OrderButtonsProps) {
  const position = index + 1;
  return (
    <div className="flex">
      <IconButton
        variant="ghost"
        label={labels.earlier(position)}
        aria-disabled={index === 0}
        onClick={() => index > 0 && onMove(index - 1)}
      >
        <ArrowUp aria-hidden className="size-5" />
      </IconButton>
      <IconButton
        variant="ghost"
        label={labels.later(position)}
        aria-disabled={index === count - 1}
        onClick={() => index < count - 1 && onMove(index + 1)}
      >
        <ArrowDown aria-hidden className="size-5" />
      </IconButton>
      <IconButton variant="ghost" label={labels.remove(position)} onClick={onRemove}>
        <Trash2 aria-hidden className="size-5" />
      </IconButton>
    </div>
  );
}

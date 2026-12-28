import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { IconButton } from "@/components/ui/IconButton";

type MoveButtonsProps = {
  labels: { earlier: string; later: string };
  index: number;
  count: number;
  onMove: (to: number) => void;
};

// Moves an item of a list one place, without dragging. aria-disabled, because the button that just
// moved an item to the end of the list must keep the focus.
export function MoveButtons({ labels, index, count, onMove }: MoveButtonsProps) {
  return (
    <>
      <IconButton
        variant="ghost"
        label={labels.earlier}
        aria-disabled={index === 0}
        onClick={() => index > 0 && onMove(index - 1)}
      >
        <ArrowUp aria-hidden className="size-5" />
      </IconButton>
      <IconButton
        variant="ghost"
        label={labels.later}
        aria-disabled={index === count - 1}
        onClick={() => index < count - 1 && onMove(index + 1)}
      >
        <ArrowDown aria-hidden className="size-5" />
      </IconButton>
    </>
  );
}

type OrderButtonsProps = Omit<MoveButtonsProps, "labels"> & {
  labels: Record<"earlier" | "later" | "remove", (position: number) => string>;
  onRemove: () => void;
};

// The same for an item of a form, which can also be taken away.
export function OrderButtons({ labels, onRemove, ...props }: OrderButtonsProps) {
  const position = props.index + 1;
  return (
    <div className="flex">
      <MoveButtons
        labels={{ earlier: labels.earlier(position), later: labels.later(position) }}
        {...props}
      />
      <IconButton variant="ghost" label={labels.remove(position)} onClick={onRemove}>
        <Trash2 aria-hidden className="size-5" />
      </IconButton>
    </div>
  );
}

import { Star } from "lucide-react";
import { cn } from "@/lib/cn";

export const starRatings = [1, 2, 3, 4, 5] as const;

type StarsProps = {
  // 1 to 5; an average is shown to the nearest whole star.
  rating: number;
  // What a screen reader says instead of the stars.
  label: string;
  className?: string;
};

export function Stars({ rating, label, className }: StarsProps) {
  return (
    <span role="img" aria-label={label} className={cn("inline-flex gap-0.5", className)}>
      {starRatings.map((star) => (
        <Star
          key={star}
          aria-hidden
          className={cn(
            "size-5",
            star <= Math.round(rating) ? "fill-current text-accent-text" : "text-border-strong",
          )}
        />
      ))}
    </span>
  );
}

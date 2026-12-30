"use client";

import { Star } from "lucide-react";
import { useId, type Ref } from "react";
import { cn } from "@/lib/cn";
import { FieldError } from "./Field";
import { starRatings } from "./Stars";

type StarRatingInputProps = {
  legend: string;
  name: string;
  // Null: nothing chosen yet.
  value: number | null;
  onChange: (rating: number) => void;
  // What the star of a rating means, read aloud and shown once chosen.
  labelOf: (rating: number) => string;
  error?: string;
  // The first star, where the focus goes after a mistake.
  ref?: Ref<HTMLInputElement>;
};

// Five radio buttons drawn as stars: the arrow keys work, and every star is 44 px for a finger.
export function StarRatingInput({
  legend,
  name,
  value,
  onChange,
  labelOf,
  error,
  ref,
}: StarRatingInputProps) {
  const errorId = useId();
  return (
    <fieldset aria-describedby={error ? errorId : undefined} className="min-w-0">
      <legend className="text-sm font-semibold">{legend}</legend>
      <div className="flex flex-wrap items-center gap-x-3">
        <div className="-ml-2 flex">
          {starRatings.map((star) => (
            <label
              key={star}
              className="grid size-11 cursor-pointer place-items-center rounded-full has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-accent-ui"
            >
              <input
                ref={star === 1 ? ref : undefined}
                type="radio"
                name={name}
                value={star}
                checked={value === star}
                onChange={() => onChange(star)}
                aria-label={labelOf(star)}
                className="sr-only"
              />
              <Star
                aria-hidden
                className={cn(
                  "size-7",
                  value !== null && star <= value
                    ? "fill-current text-accent-ui"
                    : "text-border-strong",
                )}
              />
            </label>
          ))}
        </div>
        {value !== null && (
          <span aria-hidden className="text-sm text-muted">
            {labelOf(value)}
          </span>
        )}
      </div>
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </fieldset>
  );
}

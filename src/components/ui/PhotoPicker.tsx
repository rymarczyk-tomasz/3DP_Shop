import { ImagePlus } from "lucide-react";
import { useRef, type Ref } from "react";
import { Button } from "@/components/ui/Button";

type PhotoPickerProps = {
  label: string;
  limits: string;
  // Shown on the button instead of the label while the photos are being sent.
  pending?: string | null;
  disabled?: boolean;
  multiple?: boolean;
  onChoose: (files: File[]) => void;
  // What went wrong with the chosen files.
  failures: readonly string[];
  buttonRef?: Ref<HTMLButtonElement>;
};

// The button that chooses photos, its limits and the refused files under it.
export function PhotoPicker({
  label,
  limits,
  pending = null,
  disabled = false,
  multiple = false,
  onChoose,
  failures,
  buttonRef,
}: PhotoPickerProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={fileInput}
          type="file"
          multiple={multiple}
          hidden
          accept="image/jpeg,image/png,image/webp"
          aria-label={label}
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            // The same file can be chosen again after a failure.
            event.target.value = "";
            if (files.length > 0) onChoose(files);
          }}
        />
        <Button
          ref={buttonRef}
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={() => fileInput.current?.click()}
        >
          <ImagePlus aria-hidden className="size-4" />
          {pending ?? label}
        </Button>
        <span className="text-sm text-muted">{limits}</span>
      </div>
      <div role="alert" className="text-sm wrap-anywhere text-danger empty:hidden">
        {failures.map((failure, index) => (
          <p key={index}>{failure}</p>
        ))}
      </div>
    </>
  );
}

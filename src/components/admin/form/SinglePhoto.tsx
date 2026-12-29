import { useRef } from "react";
import { focusLater } from "@/components/admin/form/focus-later";
import { PhotoUpload } from "@/components/admin/form/PhotoUpload";
import { Button } from "@/components/ui/Button";
import { CoverImage } from "@/components/ui/CoverImage";
import { cn } from "@/lib/cn";
import type { PublicMediaFolder } from "@/lib/storage";

type SinglePhotoProps = {
  folder: PublicMediaFolder;
  texts: {
    label: string;
    hint: string;
    none: string;
    upload: { add: string; limits: string; overLimit: string };
    replace: string;
    remove: string;
  };
  // The size of the preview.
  frameClassName: string;
  sizes: string;
  // Empty: no photo.
  url: string;
  onUrl: (url: string) => void;
  uploading: boolean;
  onUploading: (uploading: boolean) => void;
};

// The one photo of a category or an article: a preview, and the buttons that change or remove it.
export function SinglePhoto({
  folder,
  texts,
  frameClassName,
  sizes,
  url,
  onUrl,
  uploading,
  onUploading,
}: SinglePhotoProps) {
  const addButton = useRef<HTMLButtonElement>(null);
  return (
    <div role="group" aria-label={texts.label} className="flex flex-col gap-3">
      <span aria-hidden className="text-sm font-semibold">
        {texts.label}
      </span>
      <p className="text-sm text-muted">{url ? texts.hint : texts.none}</p>
      <div className="flex flex-wrap items-center gap-4">
        <span
          className={cn(
            "relative shrink-0 overflow-hidden rounded-media bg-surface-2",
            frameClassName,
          )}
        >
          <CoverImage image={url ? { url, alt: "" } : null} sizes={sizes} />
        </span>
        {url && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              onUrl("");
              focusLater(addButton);
            }}
          >
            {texts.remove}
          </Button>
        )}
      </div>
      <PhotoUpload
        folder={folder}
        texts={url ? { ...texts.upload, add: texts.replace } : texts.upload}
        room={1}
        uploading={uploading}
        onUploading={onUploading}
        onAdded={(photo) => onUrl(photo.url)}
        buttonRef={addButton}
      />
    </div>
  );
}

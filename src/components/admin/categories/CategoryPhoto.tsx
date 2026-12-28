import { useRef } from "react";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { focusLater } from "@/components/admin/form/focus-later";
import { PhotoUpload } from "@/components/admin/form/PhotoUpload";
import { Button } from "@/components/ui/Button";
import { CoverImage } from "@/components/ui/CoverImage";
import { categoryFormContent } from "@/content/pl/category-form";
import type { CategoryFormData, CategoryFormInput } from "@/lib/validation/category-form";

const { tile: content } = categoryFormContent;

type CategoryPhotoProps = {
  form: UseFormReturn<CategoryFormInput, unknown, CategoryFormData>;
  uploading: boolean;
  onUploading: (uploading: boolean) => void;
};

// The one photo of a category. It is decoration next to the name, so it needs no description.
export function CategoryPhoto({ form, uploading, onUploading }: CategoryPhotoProps) {
  const url = useWatch({ control: form.control, name: "imageUrl" });
  const addButton = useRef<HTMLButtonElement>(null);
  const setUrl = (value: string) => form.setValue("imageUrl", value, { shouldDirty: true });
  return (
    <div role="group" aria-label={content.photo} className="flex flex-col gap-3">
      <span aria-hidden className="text-sm font-semibold">
        {content.photo}
      </span>
      <p className="text-sm text-muted">{url ? content.photoHint : content.noPhoto}</p>
      <div className="flex items-center gap-4">
        {/* As big as on the tile. */}
        <span className="relative size-[68px] shrink-0 overflow-hidden rounded-media bg-surface-2">
          <CoverImage image={url ? { url, alt: "" } : null} sizes="68px" />
        </span>
        {url && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setUrl("");
              focusLater(addButton);
            }}
          >
            {content.remove}
          </Button>
        )}
      </div>
      <PhotoUpload
        folder="categories"
        texts={url ? { ...content.upload, add: content.replace } : content.upload}
        room={1}
        uploading={uploading}
        onUploading={onUploading}
        onAdded={setUrl}
        buttonRef={addButton}
      />
    </div>
  );
}

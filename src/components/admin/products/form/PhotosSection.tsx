import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { ImagePlus } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useFieldArray } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { FieldError } from "@/components/ui/Field";
import { SectionCard } from "@/components/ui/SectionCard";
import { productFormContent } from "@/content/pl/product-form";
import { fieldErrorOf, fieldProps } from "@/lib/form-field";
import { maxPhotos } from "@/lib/validation/product-form";
import { focusLater } from "./focus-later";
import { PhotoCard } from "./PhotoCard";
import type { FormSectionProps } from "./product-form-type";
import { uploadPhoto } from "./upload-photo";

const { photos: content, uploading: uploadingText } = productFormContent;

type PhotosSectionProps = FormSectionProps & {
  uploading: boolean;
  onUploading: (uploading: boolean) => void;
};

export function PhotosSection({ form, uploading, onUploading }: PhotosSectionProps) {
  const { fields, append, move, remove } = useFieldArray({ control: form.control, name: "photos" });
  const [failures, setFailures] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const hasMoved = useRef(false);
  const contextId = useId();
  const sensors = useSensors(
    // A few pixels of movement, so a click on the handle is still a click.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const listError =
    fieldErrorOf(form.formState.errors, "photos.root") ??
    fieldErrorOf(form.formState.errors, "photos");

  const ids = fields.map(({ id }) => id);
  const positionOf = (id: string | number | undefined) => ids.indexOf(String(id)) + 1;
  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      hasMoved.current = false;
      return content.announcements.start(positionOf(active.id));
    },
    onDragOver: ({ active, over }) => {
      // The first event comes from the photo's own place and would talk over the one above.
      if (!over || (over.id === active.id && !hasMoved.current)) return undefined;
      hasMoved.current = true;
      return content.announcements.over(positionOf(over.id));
    },
    onDragEnd: ({ over }) =>
      over ? content.announcements.end(positionOf(over.id)) : content.announcements.cancel,
    onDragCancel: () => content.announcements.cancel,
  };

  function endDrag({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    move(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
  }

  // One after another: the server decodes one photo at a time anyway, and the order of the
  // files is kept.
  async function upload(files: readonly File[]) {
    const accepted = files.slice(0, maxPhotos - fields.length);
    const problems = accepted.length < files.length ? [content.overLimit(maxPhotos)] : [];
    setFailures(problems);
    onUploading(true);
    for (const file of accepted) {
      const result = await uploadPhoto(file);
      if (result.ok) {
        append({ url: result.media.url, alt: "" }, { shouldFocus: false });
      } else {
        problems.push(content.failed(file.name, content.uploadErrors[result.error]));
        setFailures([...problems]);
      }
    }
    onUploading(false);
  }

  return (
    <SectionCard title={content.title}>
      <p className="text-sm text-muted">{content.hint}</p>
      <DndContext
        id={contextId}
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={endDrag}
        accessibility={{
          announcements,
          screenReaderInstructions: { draggable: content.instructions },
        }}
      >
        <SortableContext items={ids} strategy={rectSortingStrategy}>
          <ul className="grid gap-3 sm:grid-cols-2">
            {fields.map((field, index) => (
              <PhotoCard
                key={field.id}
                id={field.id}
                url={field.url}
                index={index}
                count={fields.length}
                altProps={fieldProps(form, `photos.${index}.alt`)}
                onMove={(to) => move(index, to)}
                onRemove={() => {
                  remove(index);
                  focusLater(addButton);
                }}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      {listError && <FieldError id={`${contextId}-photos-error`}>{listError}</FieldError>}
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={fileInput}
          type="file"
          multiple
          hidden
          accept="image/jpeg,image/png,image/webp"
          aria-label={content.add}
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            // The same file can be chosen again after a failure.
            event.target.value = "";
            if (files.length > 0) void upload(files);
          }}
        />
        <Button
          ref={addButton}
          variant="secondary"
          size="sm"
          disabled={uploading || fields.length >= maxPhotos}
          onClick={() => fileInput.current?.click()}
        >
          <ImagePlus aria-hidden className="size-4" />
          {uploading ? uploadingText : content.add}
        </Button>
        <span className="text-sm text-muted">{content.limits(maxPhotos)}</span>
      </div>
      <div role="alert" className="text-sm text-danger empty:hidden">
        {failures.map((failure, index) => (
          <p key={index}>{failure}</p>
        ))}
      </div>
    </SectionCard>
  );
}

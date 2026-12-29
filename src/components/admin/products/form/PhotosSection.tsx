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
import { useId, useRef } from "react";
import { useFieldArray } from "react-hook-form";
import { focusLater } from "@/components/admin/form/focus-later";
import { PhotoUpload } from "@/components/admin/form/PhotoUpload";
import { FieldError } from "@/components/ui/Field";
import { SectionCard } from "@/components/ui/SectionCard";
import { productFormContent } from "@/content/pl/product-form";
import { fieldErrorOf, fieldProps } from "@/lib/form-field";
import { maxPhotos } from "@/lib/validation/product-form";
import { PhotoCard } from "./PhotoCard";
import type { FormSectionProps } from "./product-form-type";

const { photos: content } = productFormContent;

const uploadTexts = {
  add: content.add,
  limits: content.limits(maxPhotos),
  overLimit: content.overLimit(maxPhotos),
};

type PhotosSectionProps = FormSectionProps & {
  uploading: boolean;
  onUploading: (uploading: boolean) => void;
};

export function PhotosSection({ form, uploading, onUploading }: PhotosSectionProps) {
  const { fields, append, move, remove } = useFieldArray({ control: form.control, name: "photos" });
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
      <PhotoUpload
        folder="products"
        texts={uploadTexts}
        room={maxPhotos - fields.length}
        multiple
        uploading={uploading}
        onUploading={onUploading}
        onAdded={({ url }) => append({ url, alt: "" }, { shouldFocus: false })}
        buttonRef={addButton}
      />
    </SectionCard>
  );
}

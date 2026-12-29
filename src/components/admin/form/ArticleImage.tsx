import { mergeAttributes, Node, type Editor } from "@tiptap/react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { CoverImage } from "@/components/ui/CoverImage";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { adminFormContent } from "@/content/pl/admin-form";
import { mediaUrl } from "@/lib/media/media-url";
import type { RichImage } from "@/lib/types/rich-text";
import { PhotoUpload } from "./PhotoUpload";

const { editor: content } = adminFormContent;

const attributes = ["src", "alt", "width", "height"] as const;

// A photo inside an article. Only one uploaded for the guide is kept when a text is pasted; the
// server checks it again (src/lib/rich-text/clean.ts).
export const ArticleImage = Node.create({
  name: "image",
  group: "block",
  draggable: true,
  addAttributes: () => Object.fromEntries(attributes.map((name) => [name, { default: null }])),
  parseHTML: () => [
    {
      tag: `img[src^="${mediaUrl("articles/")}"][alt][width][height]`,
      getAttrs: (element) => ({
        src: element.getAttribute("src"),
        alt: element.getAttribute("alt"),
        width: Number(element.getAttribute("width")),
        height: Number(element.getAttribute("height")),
      }),
    },
  ],
  renderHTML: ({ HTMLAttributes }) => [
    "img",
    mergeAttributes(HTMLAttributes, {
      class:
        "h-auto w-full rounded-card [&.ProseMirror-selectednode]:outline-2 [&.ProseMirror-selectednode]:outline-offset-2 [&.ProseMirror-selectednode]:outline-accent-ui",
    }),
  ],
});

type Photo = Omit<RichImage["attrs"], "alt">;

// Adds a photo, or changes the one that is selected. Not a <form>, like the dialog of a link.
export function ImageDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [initial] = useState(() =>
    editor.isActive("image") ? (editor.getAttributes("image") as RichImage["attrs"]) : null,
  );
  const [photo, setPhoto] = useState<Photo | null>(initial);
  const [alt, setAlt] = useState(initial?.alt ?? "");
  const [failed, setFailed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);

  function submit() {
    if (!photo || uploading) return;
    if (!alt.trim()) {
      setFailed(true);
      return;
    }
    const { src, width, height } = photo;
    const attrs = { src, width, height, alt: alt.trim() };
    onClose();
    const chain = editor.chain().focus();
    if (initial) chain.updateAttributes("image", attrs);
    else chain.insertContent({ type: "image", attrs });
    chain.run();
  }

  return (
    <Dialog
      title={content.imageTitle}
      description={content.imageDescription}
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <div className="flex flex-col gap-4">
        {photo && (
          <span className="relative aspect-video w-full overflow-hidden rounded-media bg-surface-2">
            <CoverImage image={{ url: photo.src, alt: "" }} sizes="32rem" />
          </span>
        )}
        <PhotoUpload
          folder="articles"
          texts={
            photo ? { ...content.imageUpload, add: content.imageReplace } : content.imageUpload
          }
          room={1}
          uploading={uploading}
          onUploading={setUploading}
          onAdded={({ url, width, height }) => {
            // It described the photo that was there before.
            if (photo) setAlt("");
            setPhoto({ src: url, width, height });
          }}
          buttonRef={addButton}
        />
        <Input
          label={content.imageAlt}
          hint={content.imageAltHint}
          autoComplete="off"
          maxLength={200}
          value={alt}
          error={failed ? content.imageAltError : undefined}
          onChange={(event) => {
            setAlt(event.target.value);
            setFailed(false);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            submit();
          }}
        />
        <Button className="self-start" disabled={!photo || uploading} onClick={submit}>
          {initial ? content.imageSave : content.imageSubmit}
        </Button>
      </div>
    </Dialog>
  );
}

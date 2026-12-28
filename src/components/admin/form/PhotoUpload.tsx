import { ImagePlus } from "lucide-react";
import { useRef, useState, type Ref } from "react";
import { Button } from "@/components/ui/Button";
import { adminFormContent } from "@/content/pl/admin-form";
import type { PublicMediaFolder } from "@/lib/storage";
import { uploadPhoto } from "./upload-photo";

const { upload: content } = adminFormContent;

type PhotoUploadProps = {
  folder: PublicMediaFolder;
  texts: { add: string; limits: string; overLimit: string };
  // How many photos can still be added.
  room: number;
  multiple?: boolean;
  uploading: boolean;
  onUploading: (uploading: boolean) => void;
  onAdded: (url: string) => void;
  buttonRef: Ref<HTMLButtonElement>;
};

// The button that chooses photos and sends them, with what went wrong under it.
export function PhotoUpload({
  folder,
  texts,
  room,
  multiple = false,
  uploading,
  onUploading,
  onAdded,
  buttonRef,
}: PhotoUploadProps) {
  const [failures, setFailures] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  // One after another: the server decodes one photo at a time anyway, and the order of the
  // files is kept.
  async function upload(files: readonly File[]) {
    const accepted = files.slice(0, room);
    const problems = accepted.length < files.length ? [texts.overLimit] : [];
    setFailures(problems);
    onUploading(true);
    for (const file of accepted) {
      const result = await uploadPhoto(file, folder);
      if (result.ok) {
        onAdded(result.media.url);
      } else {
        problems.push(content.failed(file.name, content.errors[result.error]));
        setFailures([...problems]);
      }
    }
    onUploading(false);
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={fileInput}
          type="file"
          multiple={multiple}
          hidden
          accept="image/jpeg,image/png,image/webp"
          aria-label={texts.add}
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            // The same file can be chosen again after a failure.
            event.target.value = "";
            if (files.length > 0) void upload(files);
          }}
        />
        <Button
          ref={buttonRef}
          variant="secondary"
          size="sm"
          disabled={uploading || room === 0}
          onClick={() => fileInput.current?.click()}
        >
          <ImagePlus aria-hidden className="size-4" />
          {uploading ? content.pending : texts.add}
        </Button>
        <span className="text-sm text-muted">{texts.limits}</span>
      </div>
      <div role="alert" className="text-sm text-danger empty:hidden">
        {failures.map((failure, index) => (
          <p key={index}>{failure}</p>
        ))}
      </div>
    </>
  );
}

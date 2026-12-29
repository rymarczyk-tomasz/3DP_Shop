import { useState, type Ref } from "react";
import { PhotoPicker } from "@/components/ui/PhotoPicker";
import { adminFormContent } from "@/content/pl/admin-form";
import type { PublicMediaFolder } from "@/lib/storage";
import type { UploadedMedia } from "@/lib/types/media";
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
  onAdded: (photo: UploadedMedia) => void;
  buttonRef: Ref<HTMLButtonElement>;
};

// Chooses photos and sends them at once, with what went wrong under the button.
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
        onAdded(result.media);
      } else {
        problems.push(content.failed(file.name, content.errors[result.error]));
        setFailures([...problems]);
      }
    }
    onUploading(false);
  }

  return (
    <PhotoPicker
      label={texts.add}
      limits={texts.limits}
      pending={uploading ? content.pending : null}
      disabled={uploading || room === 0}
      multiple={multiple}
      onChoose={(files) => void upload(files)}
      failures={failures}
      buttonRef={buttonRef}
    />
  );
}

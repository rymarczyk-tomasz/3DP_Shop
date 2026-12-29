import type { MediaRejection } from "@/lib/media/limits";
import type { AdminActionFailure } from "@/lib/types/admin";

export type UploadedMedia = { url: string; width: number; height: number };

export type UploadFailure = AdminActionFailure | MediaRejection;

import { randomBytes } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

// Uploaded files outside the code: a folder on disk (development, or a volume of a single server)
// or an S3-compatible bucket. STORAGE_DRIVER chooses; the database keeps only the key, so moving
// from one to the other means copying the files.

type Env = Record<string, string | undefined>;

export interface FileStorage {
  // A key is written once and never changed, so a cached copy is never stale.
  put(key: string, data: Uint8Array): Promise<void>;
  // null when there is no such file.
  get(key: string): Promise<Uint8Array<ArrayBuffer> | null>;
  // Succeeds also when the file is already gone.
  remove(key: string): Promise<void>;
}

// One folder per purpose. The /media route serves only the public ones.
export const publicMediaFolders = ["products", "categories"] as const;
export type PublicMediaFolder = (typeof publicMediaFolders)[number];

// Photos sent by customers. Only the panel reads them (/api/admin/inquiries/photos).
type PrivateMediaFolder = "inquiries";

// 128 random bits. The name says nothing about the product or the original file.
export function newFileKey(folder: PublicMediaFolder | PrivateMediaFolder): string {
  return `${folder}/${randomBytes(16).toString("hex")}.webp`;
}

const keyPattern = /^[a-z]{1,32}\/[0-9a-f]{32}\.webp$/;

// The only shape a key can have, so none leads outside the storage folder.
export function isFileKey(key: string): boolean {
  return keyPattern.test(key);
}

export function assertFileKey(key: string): void {
  if (!isFileKey(key)) throw new Error("Invalid storage key");
}

export const storageContentType = "image/webp";

const partialOf = (file: string) => `${file}.part`;

export function createLocalStorage(directory: string): FileStorage {
  const fileOf = (key: string) => {
    assertFileKey(key);
    return path.join(/* turbopackIgnore: true */ directory, key);
  };
  return {
    async put(key, data) {
      const file = fileOf(key);
      await mkdir(path.dirname(file), { recursive: true });
      // Readers never see half of a file. A write that was cut short leaves the partial one,
      // which remove() takes away with the key.
      await writeFile(partialOf(file), data);
      await rename(partialOf(file), file);
    },
    async get(key) {
      try {
        return new Uint8Array(await readFile(fileOf(key)));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },
    async remove(key) {
      const file = fileOf(key);
      await rm(partialOf(file), { force: true });
      await rm(file, { force: true });
    },
  };
}

export type S3Config = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
};

export const s3Variables = ["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY", "S3_SECRET_KEY"] as const;

function readS3Config(env: Env): S3Config {
  const missing = s3Variables.filter((name) => !env[name]?.trim());
  if (missing.length > 0) throw new Error(`Missing storage settings: ${missing.join(", ")}`);
  return {
    endpoint: env.S3_ENDPOINT!.trim(),
    // Cloudflare R2 calls its only region "auto".
    region: env.S3_REGION?.trim() || "auto",
    bucket: env.S3_BUCKET!.trim(),
    accessKeyId: env.S3_ACCESS_KEY!.trim(),
    secretAccessKey: env.S3_SECRET_KEY!.trim(),
  };
}

export function storageDriver(env: Env = process.env): string {
  return env.STORAGE_DRIVER?.trim() || "local";
}

async function createStorage(env: Env): Promise<FileStorage> {
  const driver = storageDriver(env);
  if (driver === "local") {
    const directory = env.UPLOADS_DIR?.trim() || "./uploads";
    return createLocalStorage(path.resolve(/* turbopackIgnore: true */ directory));
  }
  if (driver === "s3") {
    // Loaded only where it is used: the client is large.
    const { createS3Storage } = await import("@/lib/storage-s3");
    return createS3Storage(readS3Config(env));
  }
  throw new Error("STORAGE_DRIVER must be local or s3");
}

let storage: Promise<FileStorage> | undefined;

export function getStorage(): Promise<FileStorage> {
  storage ??= createStorage(process.env).catch((error: unknown) => {
    storage = undefined;
    throw error;
  });
  return storage;
}

// What stops a production server from starting (src/lib/env-check.ts). Messages without values.
export function findStorageProblems(env: Env): string[] {
  const driver = storageDriver(env);
  if (driver === "s3") {
    const problems: string[] = s3Variables
      .filter((name) => !env[name]?.trim())
      .map((name) => `${name} must be set for STORAGE_DRIVER=s3`);
    const endpoint = env.S3_ENDPOINT?.trim();
    if (endpoint && URL.parse(endpoint)?.protocol !== "https:") {
      problems.push("S3_ENDPOINT must be an https:// address");
    }
    return problems;
  }
  if (driver !== "local") return ["STORAGE_DRIVER must be local or s3"];
  // A relative folder would live inside the container and vanish with the next deployment.
  return path.isAbsolute(env.UPLOADS_DIR?.trim() ?? "")
    ? []
    : ["UPLOADS_DIR must be an absolute path to a volume for STORAGE_DRIVER=local"];
}

import { mkdtemp, readdir, rm } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isFileKey } from "@/lib/media/file-key";
import { mediaKeyOf, mediaUrl } from "@/lib/media/media-url";
import { createLocalStorage, newFileKey, type FileStorage } from "@/lib/storage";
import { createS3Storage } from "@/lib/storage-s3";

const badKeys = [
  "",
  "products/photo.webp",
  "../products/0123456789abcdef0123456789abcdef.webp",
  "products/../0123456789abcdef0123456789abcdef.webp",
  "products/0123456789abcdef0123456789abcdef.webp/x",
  "products/0123456789abcdef0123456789abcdef.svg",
  "products\\0123456789abcdef0123456789abcdef.webp",
  "products/0123456789abcdef0123456789abcdef.webp\n",
  "/etc/passwd",
];

describe("file keys", () => {
  it("are random and accepted by the shop's own check", () => {
    const key = newFileKey("products");
    expect(key).toMatch(/^products\/[0-9a-f]{32}\.webp$/);
    expect(newFileKey("products")).not.toBe(key);
    expect(mediaKeyOf(mediaUrl(key))).toBe(key);
  });

  it.each(badKeys)("refuse %j", (key) => {
    expect(isFileKey(key)).toBe(false);
    expect(mediaKeyOf(`/media/${key}`)).toBeNull();
  });

  it("are not read from an address of another site", () => {
    const key = newFileKey("products");
    expect(mediaKeyOf(`https://example.com/media/${key}`)).toBeNull();
    expect(mediaKeyOf(`//media/${key}`)).toBeNull();
  });
});

// Both drivers follow the same contract.
function storageContract(getStorage: () => FileStorage) {
  it("reads back what it wrote and forgets what it removed", async () => {
    const storage = getStorage();
    const key = newFileKey("products");
    const data = new Uint8Array([0, 1, 2, 250, 255]);
    await expect(storage.get(key)).resolves.toBeNull();
    await storage.put(key, data);
    await expect(storage.get(key)).resolves.toEqual(data);
    await storage.remove(key);
    await expect(storage.get(key)).resolves.toBeNull();
    // Again, as after a cleanup that was cut short.
    await expect(storage.remove(key)).resolves.toBeUndefined();
  });

  it("refuses a key outside its folder", async () => {
    const storage = getStorage();
    for (const key of badKeys) {
      await expect(storage.put(key, new Uint8Array([1]))).rejects.toThrow("Invalid storage key");
      await expect(storage.get(key)).rejects.toThrow("Invalid storage key");
      await expect(storage.remove(key)).rejects.toThrow("Invalid storage key");
    }
  });
}

describe("local storage", () => {
  let directory = "";
  beforeAll(async () => {
    directory = await mkdtemp(path.join(os.tmpdir(), "3dp-storage-"));
  });
  afterAll(() => rm(directory, { recursive: true, force: true }));

  storageContract(() => createLocalStorage(directory));

  it("leaves no partial files behind", async () => {
    const storage = createLocalStorage(directory);
    const key = newFileKey("categories");
    await storage.put(key, new Uint8Array([1]));
    await expect(readdir(path.join(directory, "categories"))).resolves.toEqual([
      path.basename(key),
    ]);
  });
});

describe("S3 storage", () => {
  const files = new Map<string, Buffer>();
  const requests: { method: string; authorization: string; type: string | undefined }[] = [];
  let server: Server;

  // The three calls of the S3 API the shop uses, with path-style addresses.
  beforeAll(async () => {
    server = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => {
        const name = new URL(request.url ?? "/", "http://localhost").pathname;
        const { method = "" } = request;
        requests.push({
          method,
          authorization: request.headers.authorization ?? "",
          type: request.headers["content-type"],
        });
        if (method === "PUT") {
          files.set(name, Buffer.concat(chunks));
          response.end();
        } else if (method === "DELETE") {
          files.delete(name);
          response.writeHead(204).end();
        } else if (files.has(name)) {
          response.end(files.get(name));
        } else {
          response.writeHead(404, { "content-type": "application/xml" });
          response.end("<Error><Code>NoSuchKey</Code><Message>gone</Message></Error>");
        }
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  });
  afterAll(() => new Promise((resolve) => server.close(resolve)));

  const create = () =>
    createS3Storage({
      endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
      region: "auto",
      bucket: "shop",
      accessKeyId: "test-key",
      secretAccessKey: "test-secret",
    });

  storageContract(create);

  it("signs its requests and keeps the bucket in the path", async () => {
    const key = newFileKey("products");
    await create().put(key, new Uint8Array([7]));
    expect(files.get(`/shop/${key}`)).toEqual(Buffer.from([7]));
    expect(requests.at(-1)).toMatchObject({
      method: "PUT",
      authorization: expect.stringContaining("Credential=test-key/"),
      type: "image/webp",
    });
  });
});

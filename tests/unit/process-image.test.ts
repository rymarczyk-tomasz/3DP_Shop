import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { maxStoredSide, maxUploadBytes } from "@/lib/media/limits";
import { processImage, sniffImageType } from "@/lib/media/process-image";

const photo = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: { r: 10, g: 120, b: 240 } } });

const rejects = (bytes: Uint8Array, reason: string) =>
  expect(processImage(bytes)).rejects.toMatchObject({ reason });

describe("sniffImageType", () => {
  it("knows the types by content", async () => {
    expect(sniffImageType(await photo(4, 4).jpeg().toBuffer())).toBe("jpeg");
    expect(sniffImageType(await photo(4, 4).png().toBuffer())).toBe("png");
    expect(sniffImageType(await photo(4, 4).webp().toBuffer())).toBe("webp");
  });

  it("refuses everything else", async () => {
    expect(sniffImageType(new Uint8Array())).toBeNull();
    expect(sniffImageType(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(sniffImageType(Buffer.from("%PDF-1.7"))).toBeNull();
    expect(sniffImageType(Buffer.from("RIFF0000WAVE"))).toBeNull();
    expect(sniffImageType(await photo(4, 4).gif().toBuffer())).toBeNull();
  });
});

describe("processImage", () => {
  it("writes a WebP without the metadata of the original", async () => {
    const original = await photo(60, 40)
      .withExif({
        IFD0: { Artist: "Jan Testowy", Copyright: "secret" },
        IFD3: { GPSLatitudeRef: "N", GPSLatitude: "54/1 9/1 0/1" },
      })
      .jpeg()
      .toBuffer();
    expect((await sharp(original).metadata()).exif).toBeDefined();

    const { data, width, height } = await processImage(original);

    const metadata = await sharp(data).metadata();
    expect(metadata).toMatchObject({ format: "webp", width: 60, height: 40 });
    expect([width, height]).toEqual([60, 40]);
    for (const field of ["exif", "icc", "xmp", "iptc"] as const) {
      expect(metadata[field], field).toBeUndefined();
    }
    expect(Buffer.from(data).includes("Testowy")).toBe(false);
  });

  it("drops bytes hidden behind the image", async () => {
    const image = await photo(20, 20).jpeg().toBuffer();
    const { data } = await processImage(
      Buffer.concat([image, Buffer.from("<script>alert(1)</script>")]),
    );
    expect(Buffer.from(data).includes("script")).toBe(false);
  });

  it("turns the photo the way the camera was held", async () => {
    const sideways = await photo(60, 40).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    await expect(processImage(sideways)).resolves.toMatchObject({ width: 40, height: 60 });
  });

  it("shrinks a large photo and leaves a small one alone", async () => {
    const large = await photo(maxStoredSide * 2, maxStoredSide)
      .jpeg()
      .toBuffer();
    await expect(processImage(large)).resolves.toMatchObject({
      width: maxStoredSide,
      height: maxStoredSide / 2,
    });
    await expect(processImage(await photo(8, 8).png().toBuffer())).resolves.toMatchObject({
      width: 8,
      height: 8,
    });
  });

  it("refuses a file by size, type, pixels and damage", async () => {
    await rejects(new Uint8Array(maxUploadBytes + 1), "file_too_large");
    await rejects(Buffer.from("<svg/>"), "unsupported_type");
    // 64 megapixels in a file of a few hundred kB.
    await rejects(await photo(8000, 8000).png().toBuffer(), "too_many_pixels");
    const whole = await photo(400, 400).jpeg().toBuffer();
    await rejects(whole.subarray(0, whole.length / 2), "broken");
    await rejects(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(50)]), "broken");
  });
});

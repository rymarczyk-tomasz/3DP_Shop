import { afterEach, describe, expect, it, vi } from "vitest";
import { maxInquiryPhotosBytes } from "@/lib/inquiries/limits";
import { readInquiryForm, uploadDeadlineMs } from "@/lib/inquiries/read-form";

const data = JSON.stringify({
  description: "Uchwyt na cztery magazynki, 20 x 30 cm.",
  equipment: "",
  email: "klient@example.com",
  phone: "600 100 200",
});

const post = (body: BodyInit, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/inquiries", {
    method: "POST",
    headers,
    body,
    duplex: "half",
  } as RequestInit);

afterEach(() => vi.useRealTimers());

describe("readInquiryForm", () => {
  it("reads the answers and the photos", async () => {
    const form = new FormData();
    form.append("data", data);
    form.append("photos", new File(["a"], "a.jpg"));
    const read = await readInquiryForm(post(form));
    expect(read).toMatchObject({ data: { phone: "600100200", equipment: null } });
    expect(typeof read === "string" ? [] : read.photos).toHaveLength(1);
  });

  it("refuses a form of many small parts, long answers and too many bytes of photos", async () => {
    const many = new FormData();
    many.append("data", data);
    for (let index = 0; index < 100; index += 1) many.append(`field${index}`, "x");
    expect(await readInquiryForm(post(many))).toBe("invalid_input");

    const long = new FormData();
    long.append("data", data + " ".repeat(40_000));
    expect(await readInquiryForm(post(long))).toBe("invalid_input");

    const heavy = new FormData();
    heavy.append("data", data);
    heavy.append("photos", new File([new Uint8Array(maxInquiryPhotosBytes)], "a.jpg"));
    heavy.append("photos", new File(["b"], "b.jpg"));
    expect(await readInquiryForm(post(heavy))).toBe("photos_too_large");
  });

  it("stops waiting for a body that never ends", async () => {
    vi.useFakeTimers();
    const stalled = new ReadableStream<Uint8Array>({
      start: (controller) => controller.enqueue(new TextEncoder().encode("--x\r\n")),
    });
    const read = readInquiryForm(
      post(stalled, { "content-type": "multipart/form-data; boundary=x" }),
    );
    await vi.advanceTimersByTimeAsync(uploadDeadlineMs);
    expect(await read).toBe("invalid_input");
  });
});

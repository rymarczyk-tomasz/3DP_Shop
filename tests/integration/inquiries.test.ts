import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/cache", async (original) => ({
  ...(await original<object>()),
  revalidatePath: vi.fn(),
}));

import { GET as readPhoto } from "@/app/api/admin/inquiries/photos/[id]/route";
import { POST as sendInquiry } from "@/app/api/inquiries/route";
import { GET as readMedia } from "@/app/media/[folder]/[file]/route";
import { OrderStatus } from "@/generated/prisma/enums";
import { eraseAccount, eraseGuest } from "@/lib/account/delete-account";
import { buildAccountExport, buildGuestExport } from "@/lib/account/export";
import { getAdminCustomer } from "@/lib/admin/customers";
import { getAdminInquiry, listAdminInquiries } from "@/lib/admin/inquiries";
import {
  deleteInquiry,
  replyToInquiry,
  saveInquiryNote,
  setInquiryStatus,
} from "@/lib/admin/inquiry-actions";
import * as passwordCheck from "@/lib/auth/password-check";
import { runRetention } from "@/lib/cron/retention";
import { emailHmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import { mailer } from "@/lib/email/mailer";
import { retryInquiryNotices } from "@/lib/inquiries/notify";
import { removeInquiryPhotos } from "@/lib/inquiries/photos";
import { getStorage } from "@/lib/storage";
import { adminAccounts } from "./helpers/admin";
import { captureAuthEmails, removeUsers, requestHeaders } from "./helpers/auth";
import { createPaidOrder, removeOrders } from "./helpers/orders";

// Stage 12c: questions about custom orders, their private photos and the panel.

const domain = "inquiries.example.com";
const ip = "203.0.113.86";
const description = "Uchwyt na cztery magazynki,\nmiejsce 20 x 30 cm wewnątrz szafy.";

let mails: ReturnType<typeof captureAuthEmails>;
let outbox: { to: string; subject: string; text: string }[];
let admin: { userId: string; cookie: string };
let adminWithout2fa: { cookie: string };
let customer: { userId: string; email: string; cookie: string };
let counter = 0;

const { signedInAdmin, signedInCustomer } = adminAccounts(domain, () => mails);
const newAddress = () => `klient.${++counter}.${Date.now()}@${domain}`;
const actAs = (cookie?: string) => {
  request.headers = requestHeaders({ ip, cookie });
};
const refused = (error: string) => ({ ok: false, error });

const photo = (width = 60, height = 40) =>
  sharp({ create: { width, height, channels: 3, background: "#2288ee" } })
    .withExif({ IFD0: { Artist: "Jan Testowy" } })
    .jpeg()
    .toBuffer();

type FormOptions = { photos?: Uint8Array[]; headers?: Record<string, string>; data?: unknown };

function post(
  answers: Record<string, unknown>,
  { photos = [], headers = {}, data }: FormOptions = {},
) {
  const body = new FormData();
  body.append(
    "data",
    JSON.stringify(data ?? { description, equipment: "", phone: "", ...answers }),
  );
  photos.forEach((bytes, index) =>
    body.append("photos", new File([new Uint8Array(bytes)], `../../${index}.svg`)),
  );
  return sendInquiry(
    new Request("http://localhost:3000/api/inquiries", {
      method: "POST",
      headers: { "sec-fetch-site": "same-origin", "x-forwarded-for": ip, ...headers },
      body,
    }),
  );
}

async function newInquiry(email: string, photos: Uint8Array[] = []) {
  const response = await post({ email }, { photos });
  expect(response.status).toBe(201);
  const { number } = (await response.json()) as { number: number };
  return db.customRequest.findUniqueOrThrow({
    where: { number },
    include: { photos: { orderBy: { sortOrder: "asc" } } },
  });
}

const fetchPhoto = (id: string, headers: Record<string, string> = {}) => {
  const all = new Headers(request.headers);
  all.set("sec-fetch-site", "same-origin");
  for (const [name, value] of Object.entries(headers)) all.set(name, value);
  return readPhoto(
    new Request(`http://localhost:3000/api/admin/inquiries/photos/${id}`, { headers: all }),
    {
      params: Promise.resolve({ id }),
    },
  );
};

const inOurDomain = { email: { endsWith: `@${domain}` } };
const fileOf = async (key: string) => (await getStorage()).get(key);
const clearLimits = async () => {
  for (const start of ["inquiries:", "admin:", "auth:"]) {
    await db.rateLimit.deleteMany({ where: { key: { startsWith: start } } });
  }
};

function mockEmails() {
  mails = captureAuthEmails();
  outbox = [];
  vi.spyOn(mailer, "send").mockImplementation(async ({ to, subject, text }) => {
    outbox.push({ to, subject, text });
  });
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
}

async function removeInquiries() {
  const photos = await db.requestAttachment.findMany({
    where: { request: { is: inOurDomain } },
    select: { id: true },
  });
  await db.customRequest.deleteMany({ where: inOurDomain });
  await removeInquiryPhotos(photos.map(({ id }) => id));
}

beforeAll(async () => {
  await clearLimits();
  await removeUsers(`@${domain}`);
  mockEmails();
  admin = await signedInAdmin({ twoFactor: true });
  adminWithout2fa = await signedInAdmin({ twoFactor: false });
  customer = await signedInCustomer();
});

beforeEach(async () => {
  vi.restoreAllMocks();
  mockEmails();
  await clearLimits();
  await removeInquiries();
  actAs(admin.cookie);
});

afterAll(async () => {
  await removeInquiries();
  await db.auditLog.deleteMany({ where: { actorId: admin.userId } });
  await removeUsers(`@${domain}`);
});

describe("the form of the shop", () => {
  it("saves the question with clean copies of the photos and tells the owner its number", async () => {
    const email = newAddress();
    const inquiry = await newInquiry(email.toUpperCase(), [await photo(), await photo(30, 90)]);
    expect(inquiry).toMatchObject({
      email,
      emailHmac: emailHmac(email),
      description,
      phone: null,
      equipment: null,
      status: "NEW",
    });
    expect(inquiry.photos.map(({ width, height }) => [width, height])).toEqual([
      [60, 40],
      [30, 90],
    ]);
    for (const { key } of inquiry.photos) {
      expect(key).toMatch(/^inquiries\/[0-9a-f]{32}\.webp$/);
      const bytes = Buffer.from((await fileOf(key))!);
      expect((await sharp(bytes).metadata()).format).toBe("webp");
      expect(bytes.includes("Testowy")).toBe(false);
    }
    expect(outbox).toHaveLength(1);
    expect(outbox[0]!.subject).toContain(String(inquiry.number));
    expect(JSON.stringify(outbox)).not.toContain(domain);
    expect(JSON.stringify(outbox)).not.toContain("magazynki");
    expect(inquiry.noticeSentAt).not.toBeNull();
  });

  it("refuses bad answers, foreign pages and anything that is not a photo", async () => {
    const email = newAddress();
    const before = await db.requestAttachment.count();
    const good = await photo();
    const cases: [() => Promise<Response>, number, object][] = [
      [() => post({ email: "nie-adres" }), 400, { error: "invalid_input" }],
      [() => post({ email, description: "krótko" }), 400, { error: "invalid_input" }],
      [() => post({}, { data: "null" }), 400, { error: "invalid_input" }],
      [
        () => post({ email }, { headers: { "sec-fetch-site": "cross-site" } }),
        403,
        { error: "forbidden" },
      ],
      [
        () => post({ email }, { photos: [good, Buffer.from("<svg onload='alert(1)'/>")] }),
        415,
        { error: "unsupported_type", photo: 1 },
      ],
      [
        () => post({ email }, { photos: [good.subarray(0, good.length / 2)] }),
        422,
        { error: "broken", photo: 0 },
      ],
      [() => post({ email }, { photos: Array(6).fill(good) }), 422, { error: "too_many_photos" }],
      [
        () => post({ email }, { photos: [new Uint8Array(10 * 1024 * 1024 + 1)] }),
        413,
        { error: "file_too_large", photo: 0 },
      ],
    ];
    // One after another: the route takes only a few at once.
    for (const [send, status, body] of cases) {
      const response = await send();
      expect([response.status, await response.json()]).toEqual([status, body]);
    }
    expect(await db.customRequest.count({ where: { email } })).toBe(0);
    expect(await db.requestAttachment.count()).toBe(before);
  });

  it("stops reading a body that is longer than allowed, whatever its header says", async () => {
    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1024 * 1024;
        controller.enqueue(new Uint8Array(1024 * 1024));
      },
    });
    const response = await sendInquiry(
      new Request("http://localhost:3000/api/inquiries", {
        method: "POST",
        headers: {
          "sec-fetch-site": "same-origin",
          "content-type": "multipart/form-data; boundary=x",
          "x-forwarded-for": ip,
        },
        body: endless,
        duplex: "half",
      } as RequestInit),
    );
    expect(response.status).toBe(413);
    expect(sent).toBeLessThan(30 * 1024 * 1024);
  });

  it("limits one address, also for refused forms", async () => {
    for (let index = 0; index < 10; index += 1) await post({ email: "nie-adres" });
    expect((await post({ email: newAddress() })).status).toBe(429);
    expect(
      (await post({ email: newAddress() }, { headers: { "x-forwarded-for": "203.0.113.87" } }))
        .status,
    ).toBe(201);
  });

  it("leaves nothing behind when a file cannot be written", async () => {
    const email = newAddress();
    const before = await db.requestAttachment.count();
    const storage = await getStorage();
    const put = storage.put.bind(storage);
    const keys: string[] = [];
    vi.spyOn(storage, "put").mockImplementation(async (key, data) => {
      if (keys.push(key) === 2) throw new Error("disk full");
      await put(key, data);
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await post({ email }, { photos: [await photo(), await photo()] });
    expect(response.status).toBe(500);
    expect(await db.customRequest.count({ where: { email } })).toBe(0);
    expect(await db.requestAttachment.count()).toBe(before);
    expect(await fileOf(keys[0]!)).toBeNull();
  });

  it("tells the owner later when the e-mail does not go out at once", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(mailer, "send").mockRejectedValue(new Error("smtp down"));
    const inquiry = await newInquiry(newAddress());
    expect(inquiry.noticeSentAt).toBeNull();
    mockEmails();
    const later = new Date(Date.now() + 10 * 60 * 1000);
    await retryInquiryNotices(later);
    expect(outbox.map(({ subject }) => subject).join()).toContain(String(inquiry.number));
    outbox = [];
    await retryInquiryNotices(later);
    expect(outbox).toEqual([]);
  });
});

describe("photos", () => {
  it("are for the panel only", async () => {
    const [file] = (await newInquiry(newAddress(), [await photo()])).photos;
    const response = await fetchPhoto(file!.id);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");

    for (const cookie of [undefined, customer.cookie, adminWithout2fa.cookie]) {
      actAs(cookie);
      expect((await fetchPhoto(file!.id)).ok).toBe(false);
    }
    actAs(admin.cookie);
    expect((await fetchPhoto(file!.id, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await fetchPhoto("missing")).status).toBe(404);

    // The public route does not know the folder, even with the right name.
    const [folder = "", name = ""] = file!.key.split("/");
    const open = await readMedia(new Request(`http://localhost/media/${file!.key}`), {
      params: Promise.resolve({ folder, file: name }),
    });
    expect(open.status).toBe(404);
  });
});

describe("the panel", () => {
  it("lets in only an admin with 2FA", async () => {
    const { id: inquiryId } = await newInquiry(newAddress());
    for (const cookie of [undefined, customer.cookie, adminWithout2fa.cookie]) {
      actAs(cookie);
      const answers = [
        await setInquiryStatus({ inquiryId, status: "REJECTED" }),
        await saveInquiryNote({ inquiryId, note: "x", orderNumber: null }),
        await replyToInquiry({ inquiryId, message: "x", quoteSent: true }),
        await deleteInquiry({ inquiryId }),
      ];
      expect(answers).toEqual(Array(4).fill(refused("unauthorized")));
    }
    expect(await db.customRequest.findUnique({ where: { id: inquiryId } })).toMatchObject({
      status: "NEW",
      adminNote: null,
    });
  });

  it("lists by status, the newest first", async () => {
    const first = await newInquiry(newAddress(), [await photo()]);
    const second = await newInquiry(newAddress());
    await setInquiryStatus({ inquiryId: first.id, status: "QUOTING" });

    const all = await listAdminInquiries({ page: 1 });
    expect(all.inquiries.slice(0, 2).map(({ number }) => number)).toEqual([
      second.number,
      first.number,
    ]);
    const quoting = await listAdminInquiries({ status: "QUOTING", page: 99_999 });
    expect(quoting.inquiries.find(({ number }) => number === first.number)).toMatchObject({
      photos: 1,
      about: "Uchwyt na cztery magazynki, miejsce 20 x 30 cm wewnątrz szafy.",
    });
    expect(quoting.counts.QUOTING).toBeGreaterThanOrEqual(1);
  });

  it("answers by e-mail with a copy for the shop, and keeps the text nowhere", async () => {
    const inquiry = await newInquiry(newAddress());
    outbox = [];
    const message = "Dzień dobry, wycena to 120 zł.";
    expect(await replyToInquiry({ inquiryId: inquiry.id, message, quoteSent: true })).toEqual({
      ok: true,
      data: { copySent: true },
    });
    expect(outbox).toHaveLength(2);
    expect(outbox[0]).toMatchObject({ to: inquiry.email });
    expect(outbox.every(({ text }) => text.includes(message))).toBe(true);

    const saved = await db.customRequest.findUniqueOrThrow({ where: { id: inquiry.id } });
    expect(saved.status).toBe("QUOTE_SENT");
    expect(saved.repliedAt).not.toBeNull();
    const log = await db.auditLog.findMany({ where: { entityId: inquiry.id } });
    expect(log.map(({ action }) => action).sort()).toEqual([
      "inquiry.reply",
      "inquiry.status_change",
    ]);
    expect(JSON.stringify([saved, log])).not.toContain("120 zł");
    expect(JSON.stringify(log)).not.toContain("@");
  });

  it("says so when the reply did not go out, and leaves the status", async () => {
    const inquiry = await newInquiry(newAddress());
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(mailer, "send").mockRejectedValue(new Error("smtp down"));
    expect(
      await replyToInquiry({ inquiryId: inquiry.id, message: "Tekst", quoteSent: true }),
    ).toEqual(refused("email_failed"));
    expect(await getAdminInquiry(inquiry.number)).toMatchObject({ status: "NEW", repliedAt: null });
  });

  it("deletes an inquiry with its photos", async () => {
    const inquiry = await newInquiry(newAddress(), [await photo()]);
    expect(await deleteInquiry({ inquiryId: inquiry.id })).toEqual({ ok: true, data: null });
    expect(await deleteInquiry({ inquiryId: inquiry.id })).toEqual(refused("not_found"));
    expect(await getAdminInquiry(inquiry.number)).toBeNull();
    expect(await fileOf(inquiry.photos[0]!.key)).toBeNull();
    expect(await db.requestAttachment.count({ where: { key: inquiry.photos[0]!.key } })).toBe(0);
  });
});

describe("personal data", () => {
  const orderOf = (email: string) =>
    createPaidOrder(
      { emailHmac: emailHmac(email), domain },
      { email, status: OrderStatus.DELIVERED },
    );

  it("goes into the export of the customer, and away with them", async () => {
    const mine = await newInquiry(customer.email, [await photo()]);
    const stranger = await newInquiry(newAddress());

    const exported = await buildAccountExport(customer.userId);
    expect(exported.inquiries).toMatchObject([
      { number: mine.number, description, email: customer.email, photos: [{ width: 60 }] },
    ]);
    const details = await getAdminCustomer({ kind: "account", id: customer.userId });
    expect(details?.inquiries.map(({ number }) => number)).toEqual([mine.number]);

    // Anyone can register an address: an unconfirmed one proves nothing.
    await db.user.update({ where: { id: customer.userId }, data: { emailVerified: false } });
    expect((await buildAccountExport(customer.userId)).inquiries).toEqual([]);
    await db.user.update({ where: { id: customer.userId }, data: { emailVerified: true } });

    const { photos } = await db.$transaction((tx) => eraseAccount(tx, customer.userId));
    await removeInquiryPhotos(photos);
    expect(await getAdminInquiry(mine.number)).toBeNull();
    expect(await fileOf(mine.photos[0]!.key)).toBeNull();
    expect(await getAdminInquiry(stranger.number)).not.toBeNull();
  });

  it("covers a customer without an account", async () => {
    const email = newAddress();
    const pseudonym = emailHmac(email);
    try {
      await orderOf(email);
      const inquiry = await newInquiry(email, [await photo()]);
      expect((await buildGuestExport(pseudonym)).inquiries).toHaveLength(1);
      const { photos } = await db.$transaction((tx) => eraseGuest(tx, pseudonym));
      expect(photos).toEqual([inquiry.photos[0]!.id]);
      await removeInquiryPhotos(photos);
      expect(await getAdminInquiry(inquiry.number)).toBeNull();
      expect(await fileOf(inquiry.photos[0]!.key)).toBeNull();
    } finally {
      await removeOrders(pseudonym);
    }
  });

  it("goes away after 12 months, unless an order came of it", async () => {
    const email = newAddress();
    const pseudonym = emailHmac(email);
    try {
      const order = await orderOf(email);
      const old = await newInquiry(newAddress(), [await photo()]);
      const kept = await newInquiry(newAddress(), [await photo()]);
      const recent = await newInquiry(newAddress());
      expect(
        await saveInquiryNote({ inquiryId: kept.id, note: "", orderNumber: 2_147_483_647 }),
      ).toEqual(refused("order_not_found"));
      expect(
        await saveInquiryNote({ inquiryId: kept.id, note: "", orderNumber: order.number }),
      ).toEqual({ ok: true, data: null });
      const longAgo = new Date(Date.now() - 400 * 86_400_000);
      const ids = [old.id, kept.id];
      await db.customRequest.updateMany({
        where: { id: { in: ids } },
        data: { createdAt: longAgo },
      });
      await db.requestAttachment.updateMany({
        where: { requestId: { in: ids } },
        data: { createdAt: longAgo },
      });

      await runRetention();
      expect(await getAdminInquiry(old.number)).toBeNull();
      expect(await fileOf(old.photos[0]!.key)).toBeNull();
      expect(await getAdminInquiry(kept.number)).toMatchObject({ orderNumber: order.number });
      expect(await fileOf(kept.photos[0]!.key)).not.toBeNull();
      expect(await getAdminInquiry(recent.number)).not.toBeNull();

      // The customer of the order is gone, and the reason to keep the inquiry with them.
      await db.order.update({ where: { id: order.id }, data: { anonymizedAt: new Date() } });
      expect(
        await saveInquiryNote({ inquiryId: recent.id, note: "", orderNumber: order.number }),
      ).toEqual(refused("order_not_found"));
      await runRetention();
      expect(await getAdminInquiry(kept.number)).toBeNull();
      expect(await fileOf(kept.photos[0]!.key)).toBeNull();
    } finally {
      await removeOrders(pseudonym);
    }
  });
});

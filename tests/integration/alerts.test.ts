import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  connection: () => Promise.resolve(),
}));

import { POST as backupPost } from "@/app/api/cron/backup/route";
import { POST as cronPost } from "@/app/api/cron/[job]/route";
import { GET as backgroundHealth } from "@/app/api/health/background/route";
import { NotificationKind, NotificationStatus, PaymentMethod } from "@/generated/prisma/enums";
import { getShopAlerts } from "@/lib/alerts/current";
import { sendAlert } from "@/lib/alerts/send";
import { isAlertSent, reportProblem, reportRecovery } from "@/lib/alerts/store";
import { adminSignInCounterKey, watchAdminSignIn } from "@/lib/auth/admin-sign-in-alert";
import { grantAdminRole } from "@/lib/auth/roles";
import { cronJobNames } from "@/lib/cron/job-names";
import { findStaleJobs, recordJobRun } from "@/lib/cron/job-runs";
import { sendAlerts } from "@/lib/cron/send-alerts";
import { db } from "@/lib/db";
import { mailer, type MailMessage } from "@/lib/email/mailer";
import type { TokenStatus, TokenStore } from "@/lib/integrations/token-store";
import { maxNotificationAttempts } from "@/lib/notifications/retry";
import { startPayment } from "@/lib/orders/start-payment";
import * as paymentRegistry from "@/lib/payments/registry";
import { createBuyer } from "./helpers/buyer";

const buyer = createBuyer("alerts-test");
const minute = 60 * 1000;
const hour = 60 * minute;
const day = 24 * hour;
const now = new Date();
const later = (ms: number) => new Date(now.getTime() + ms);
let mails: MailMessage[] = [];
let sendMail: ReturnType<typeof vi.spyOn>;

const storeWith = (status: TokenStatus | null) =>
  ({ status: async () => status }) as unknown as TokenStore;
const connected = {
  accessExpiresAt: later(20 * day),
  refreshExpiresAt: later(60 * day),
  lastError: null,
};
const run = (at: Date, status: TokenStatus | null = null) =>
  sendAlerts(at, { store: storeWith(status) });

const everyJobRan = (at: Date) =>
  db.jobRun.createMany({ data: cronJobNames.map((job) => ({ job, lastSuccessAt: at })) });

const subjects = () => mails.map(({ subject }) => subject);

beforeAll(buyer.create);
beforeEach(async () => {
  vi.restoreAllMocks();
  mails = [];
  sendMail = vi.spyOn(mailer, "send").mockImplementation(async (message) => {
    mails.push(message);
  });
  await db.shopAlert.deleteMany();
  await db.jobRun.deleteMany();
  await db.rateLimit.deleteMany({ where: { key: adminSignInCounterKey } });
});
afterAll(async () => {
  await db.shopAlert.deleteMany();
  await db.jobRun.deleteMany();
  await buyer.remove();
});

describe("the e-mail about a failure", () => {
  it("goes out once a day per kind, however often it fails", async () => {
    for (let i = 0; i < 20; i += 1) await reportProblem("payments", later(i));
    expect(await sendAlert("payments", later(minute))).toBe(true);
    await reportProblem("payments", later(2 * minute));
    expect(await sendAlert("payments", later(hour))).toBe(false);
    expect(await sendAlert("payments", later(day + 2 * minute))).toBe(true);
    // Nothing failed since.
    expect(await sendAlert("payments", later(3 * day))).toBe(false);
    expect(mails).toHaveLength(2);
    expect(mails[0]?.to).toBe("admin-notify@example.com");
    expect(mails[0]?.html).toContain("/admin");
  });

  it("stays quiet after a recovery, also when the failure comes back the same day", async () => {
    await reportProblem("payments", now);
    await sendAlert("payments", now);
    await reportRecovery("payments", later(minute));
    expect(await isAlertSent("payments", later(minute))).toBe(false);
    await reportProblem("payments", later(hour));
    expect(await sendAlert("payments", later(hour))).toBe(false);
    expect((await getShopAlerts(later(hour))).open).toContainEqual({
      kind: "payments",
      since: later(hour),
    });
  });

  it("is tried again when it did not go out", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await reportProblem("payments", now);
    sendMail.mockRejectedValueOnce(new Error("smtp"));
    expect(await sendAlert("payments", later(minute))).toBe(false);
    expect(await sendAlert("payments", later(2 * minute))).toBe(true);
  });
});

describe("cron jobs", () => {
  it("counts silence from the last success and tells a shop without any cron", async () => {
    expect(await findStaleJobs(now)).toEqual({ neverStarted: true, jobs: [] });
    await recordJobRun("revalidate-prices", now);
    expect(await findStaleJobs(now)).toEqual({ neverStarted: false, jobs: [] });
    // The jobs that never came count from the first run of any job.
    const { jobs } = await findStaleJobs(later(8 * hour));
    expect(jobs.map(({ job }) => job)).toEqual([
      "expire-unpaid-orders",
      "reconcile-payments",
      "revalidate-prices",
      "retry-post-payment",
      "send-alerts",
      "sync-shipments",
      "request-reviews",
    ]);
  });

  it("records a run that succeeded and not one that failed", async () => {
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    const call = (job: string) =>
      cronPost(
        new Request(`http://localhost/api/cron/${job}`, {
          method: "POST",
          headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
        }),
        { params: Promise.resolve({ job }) },
      );
    expect((await call("send-alerts")).status).toBe(200);
    const run = () => db.jobRun.findUnique({ where: { job: "expire-unpaid-orders" } });
    expect(await run()).toMatchObject({ lastSuccessAt: null });
    vi.spyOn(db.order, "findMany").mockRejectedValue(new Error("down"));
    await expect(call("expire-unpaid-orders")).rejects.toThrow();
    expect(await run()).toMatchObject({ lastSuccessAt: null });
  });

  it("mails about one that stopped and says when it is back", async () => {
    await everyJobRan(now);
    await db.jobRun.update({
      where: { job: "sync-shipments" },
      data: { lastSuccessAt: later(-day) },
    });
    await run(now);
    expect(subjects()).toEqual(["[3DP] Zadania w tle nie działają"]);
    expect((await getShopAlerts(now)).staleJobs).toEqual(["sync-shipments"]);
    await recordJobRun("sync-shipments", later(minute));
    await run(later(2 * minute));
    const alerts = await getShopAlerts(later(2 * minute));
    expect(alerts.open).toEqual([]);
    expect(alerts.recovered).toEqual([{ kind: "jobs", at: later(2 * minute) }]);
  });
});

describe("GET /api/health/background", () => {
  const answer = async () => {
    const response = await backgroundHealth();
    return [response.status, await response.json()];
  };

  it("raises the alarm for a silent cron and for broken e-mail, without saying which", async () => {
    expect(await answer()).toEqual([503, { status: "attention" }]);
    await everyJobRan(new Date());
    expect(await answer()).toEqual([200, { status: "ok" }]);
    await reportProblem("email");
    expect(await answer()).toEqual([503, { status: "attention" }]);
    await reportRecovery("email");
    // The shop reports this one by e-mail itself.
    await reportProblem("payments");
    expect(await answer()).toEqual([200, { status: "ok" }]);
  });
});

describe("the nightly backup", () => {
  const post = async (body: string, secret = process.env.CRON_SECRET) => {
    const headers = { authorization: `Bearer ${secret}` };
    const url = "http://localhost/api/cron/backup";
    return (await backupPost(new Request(url, { method: "POST", headers, body }))).status;
  };
  const isOpen = async () =>
    (await db.shopAlert.count({ where: { kind: "backup", resolvedAt: null } })) === 1;
  const health = async () => (await backgroundHealth()).status;

  it("alerts the owner and the outside monitor until one succeeds", async () => {
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    await everyJobRan(new Date());
    expect(await post('{"ok":false}', "wrong".repeat(8))).toBe(401);
    expect(await post("{}")).toBe(400);
    expect(await isOpen()).toBe(false);
    expect(await post('{"ok":false}')).toBe(200);
    expect(await isOpen()).toBe(true);
    expect(await health()).toBe(503);
    await run(now);
    expect(subjects()).toEqual(["[3DP] Kopia zapasowa się nie udała"]);
    expect(await post('{"ok":true}')).toBe(200);
    expect(await isOpen()).toBe(false);
    expect(await health()).toBe(200);
  });

  it("counts silence in production from the first day, elsewhere after the first report", async () => {
    await everyJobRan(now);
    await run(now);
    expect(await db.jobRun.count({ where: { job: "backup" } })).toBe(0);
    vi.stubEnv("APP_ENV", "production");
    try {
      await run(now);
      await run(later(29 * hour));
      expect(await isOpen()).toBe(false);
      await run(later(31 * hour));
      expect(await isOpen()).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
    // The row of the backup is not a job of the scheduler.
    await db.jobRun.deleteMany({ where: { job: { not: "backup" } } });
    expect((await findStaleJobs(now)).neverStarted).toBe(true);
  });
});

describe("e-mail", () => {
  const message = { to: "x@example.com", subject: "s", html: "h", text: "t" };
  const isDown = async () =>
    (await db.shopAlert.count({ where: { kind: "email", resolvedAt: null } })) === 1;

  it("is reported by the mailer and closed by the first message that leaves", async () => {
    sendMail.mockRestore();
    vi.stubEnv("MAIL_FROM", "");
    await expect(mailer.send(message)).rejects.toThrow("MAIL_FROM");
    vi.unstubAllEnvs();
    expect(await isDown()).toBe(true);
    await mailer.send(message);
    expect(await isDown()).toBe(false);
  });

  it("closes with a message to the owner, once a day, and then with a sign-in", async () => {
    await everyJobRan(now);
    await reportProblem("email", now);
    sendMail.mockImplementation(async (mail: MailMessage) => {
      mails.push(mail);
      await reportRecovery("email", now);
    });
    await run(later(minute));
    expect(subjects()).toEqual(["[3DP] E-maile znów wychodzą"]);
    expect(await isDown()).toBe(false);

    await db.jobRun.updateMany({ data: { lastSuccessAt: later(hour) } });
    await reportProblem("email", later(hour));
    const verify = vi.spyOn(mailer, "verify").mockRejectedValueOnce(new Error("down"));
    await run(later(hour));
    expect(await isDown()).toBe(true);
    verify.mockResolvedValueOnce();
    await run(later(hour + minute));
    expect(await isDown()).toBe(false);
    expect(mails).toHaveLength(1);

    // The server lets the shop in and refuses its messages: only one that leaves proves the return.
    const { id } = await buyer.order();
    await db.notification.updateMany({
      where: { orderId: id, kind: NotificationKind.ADMIN_NEW_ORDER },
      data: { status: NotificationStatus.FAILED },
    });
    await reportProblem("email", later(hour + 2 * minute));
    vi.spyOn(mailer, "verify").mockResolvedValue();
    await run(later(hour + 3 * minute));
    expect(await isDown()).toBe(true);
    await db.notification.deleteMany({ where: { orderId: id } });
    await run(later(hour + 4 * minute));
    expect(await isDown()).toBe(false);
  });

  it("names the orders whose e-mails gave up, and mails about new ones only", async () => {
    await everyJobRan(now);
    const { id, number } = await buyer.order();
    const failed = {
      status: NotificationStatus.FAILED,
      attempts: maxNotificationAttempts,
      updatedAt: now,
    };
    const kind = NotificationKind.ORDER_PLACED;
    await db.notification.create({ data: { dedupeKey: `x:${id}`, orderId: id, kind, ...failed } });
    const { open, undelivered } = await getShopAlerts(now);
    expect(open).toEqual([{ kind: "undelivered_emails", since: null }]);
    expect(undelivered.orderNumbers).toContain(number);
    await run(now);
    await everyJobAgain(later(2 * day));
    await run(later(2 * day));
    expect(subjects()).toEqual(["[3DP] E-maile, które nie wyszły"]);
    expect(mails[0]?.html).not.toContain("example.com");
    await db.notification.deleteMany({ where: { orderId: id } });
  });

  const everyJobAgain = (at: Date) => db.jobRun.updateMany({ data: { lastSuccessAt: at } });
});

describe("integrations", () => {
  it("reports an access to Furgonetka that needs the owner, not one refused refresh", async () => {
    await everyJobRan(now);
    await run(now, { ...connected, lastError: "Furgonetka OAuth: provider_error (HTTP 502)" });
    expect(mails).toHaveLength(0);
    await run(now, { ...connected, lastError: "Furgonetka OAuth: reauth_required (HTTP 400)" });
    expect(subjects()).toEqual(["[3DP] Furgonetka: połącz konto ponownie"]);
    await run(later(minute), connected);
    expect((await getShopAlerts(later(minute))).open).toEqual([]);
  });

  it("does not count a run with a broken check as a success", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const store = { status: () => Promise.reject(new Error("down")) } as unknown as TokenStore;
    await reportProblem("payments", now);
    await expect(sendAlerts(now, { store })).rejects.toThrow("1 checks failed");
    // The other alerts went out all the same.
    expect(subjects()).toEqual(["[3DP] Operator płatności nie odpowiada"]);
  });

  it("keeps the alert when only the check of old payments works", async () => {
    await reportProblem("payments", now);
    await reportRecovery("payments", later(minute), hour);
    expect(await db.shopAlert.count({ where: { resolvedAt: null } })).toBe(1);
    await reportRecovery("payments", later(hour), hour);
    expect(await db.shopAlert.count({ where: { resolvedAt: null } })).toBe(0);
  });

  it("notices an operator that takes no payments, and its return", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const order = await buyer.order({ payment: { method: PaymentMethod.ONLINE } });
    const pay = () => startPayment({ orderId: order.id, accessToken: order.accessToken });
    const isOpen = () => db.shopAlert.count({ where: { kind: "payments", resolvedAt: null } });
    vi.spyOn(paymentRegistry, "getPaymentProvider").mockImplementationOnce(() => {
      throw new Error("P24 HTTP 503");
    });
    expect(await pay()).toEqual({ kind: "failed", reason: "provider_error" });
    expect(await isOpen()).toBe(1);
    expect((await pay()).kind).toBe("redirect");
    expect(await isOpen()).toBe(0);
  });
});

describe("failed sign-ins to the panel", () => {
  const refused = (code: string) => Object.assign(new Error(code), { body: { code } });
  const isOpen = () => db.shopAlert.count({ where: { kind: "admin_sign_in", resolvedAt: null } });

  it("are reported from the fifth within an hour, only for an admin", async () => {
    const [adminId, customerId] = [await buyer.customer(), await buyer.customer()];
    await grantAdminRole(adminId);
    const emailOf = async (id: string) =>
      (await db.user.findUniqueOrThrow({ where: { id } })).email;
    const wrong = refused("INVALID_EMAIL_OR_PASSWORD");
    const customer = await emailOf(customerId);
    for (let i = 0; i < 6; i += 1) await watchAdminSignIn("/sign-in/email", customer, wrong);
    await watchAdminSignIn("/sign-in/email", "nikt@example.com", wrong);
    expect(await db.rateLimit.count({ where: { key: adminSignInCounterKey } })).toBe(0);

    const admin = await emailOf(adminId);
    for (let i = 0; i < 3; i += 1) {
      await watchAdminSignIn("/sign-in/email", admin.toUpperCase(), wrong);
    }
    await watchAdminSignIn("/two-factor/verify-totp", undefined, refused("INVALID_CODE"));
    expect(await isOpen()).toBe(0);
    await watchAdminSignIn("/two-factor/verify-totp", undefined, refused("INVALID_CODE"));
    expect(await isOpen()).toBe(1);

    await everyJobRan(later(25 * hour));
    await run(later(25 * hour));
    expect(await isOpen()).toBe(0);
  });
});

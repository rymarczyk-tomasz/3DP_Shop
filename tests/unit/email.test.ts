import { render } from "@react-email/render";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { PaymentMethod } from "@/generated/prisma/enums";
import { OrderPlacedEmail, OrderShippedEmail, type OrderEmailData } from "@/lib/email/order-emails";
import { emailTheme } from "@/lib/email/theme";
import { themeColors } from "./helpers/tokens";

const order: OrderEmailData = {
  number: 1042,
  customerName: "Jan Testowy",
  items: [{ name: "Uchwyt magnetyczny", quantity: 2, lineGross: 11998 }],
  itemsGross: 11998,
  discounts: [
    { label: "Zestaw do szafy", amountGross: 200 },
    { label: "Rabat (WITAJ10)", amountGross: 1000 },
  ],
  shippingName: "InPost Paczkomat",
  shippingGross: 1599,
  deliveryTo: "Paczkomat MCK01A, Testowa 1, 00-001 Warszawa",
  totalGross: 12397,
  estimatedDispatchDays: 7,
  paymentMethod: PaymentMethod.BANK_TRANSFER,
  paymentDeadlineAt: new Date("2026-11-06T11:00:00Z"),
  bankTransfer: { recipient: "3DP", accountNumber: "PL00 1111 2222", bankName: "Bank" },
  orderUrl: "https://3dp.example/zamowienie/token",
};

const text = (element: ReturnType<typeof createElement>) => render(element, { plainText: true });

describe("emailTheme", () => {
  it("matches the light theme tokens", () => {
    const tokens = themeColors(":root");
    expect(emailTheme).toEqual({
      bg: tokens.bg,
      surface: tokens.surface,
      border: tokens.border,
      text: tokens.text,
      muted: tokens.muted,
      accent: tokens.accent,
      onAccent: tokens["on-accent"],
      accentText: tokens["accent-text"],
    });
  });
});

describe("OrderPlacedEmail", () => {
  it("gives the transfer details, the deadline in Polish time, the dispatch time and the link", async () => {
    const body = await text(createElement(OrderPlacedEmail, { order }));
    expect(body).toContain("Dziękujemy za zamówienie 1042");
    expect(body).toContain("PL00 1111 2222");
    expect(body).toContain("Zamówienie 1042");
    expect(body).toMatch(/6 listopada 2026.*12:00/);
    expect(body).toContain("Wysyłka w ciągu 7 dni");
    expect(body).toContain("Rabat (WITAJ10)");
    expect(body).toContain("Zestaw do szafy");
    expect(body).toContain("Paczkomat MCK01A, Testowa 1, 00-001 Warszawa");
    expect(body).toContain("https://3dp.example/zamowienie/token");
  });

  it("promises the details later when the shop has not entered them yet", async () => {
    const body = await text(
      createElement(OrderPlacedEmail, { order: { ...order, bankTransfer: null } }),
    );
    expect(body).toContain("Dane do przelewu prześlemy w osobnej wiadomości.");
  });

  it("points an online payment to the order page instead of transfer details", async () => {
    const body = await text(
      createElement(OrderPlacedEmail, { order: { ...order, paymentMethod: PaymentMethod.BLIK } }),
    );
    expect(body).not.toContain("PL00 1111 2222");
    expect(body).toContain("zapłać na stronie zamówienia");
  });

  it("leaves out the link once the access token has expired", async () => {
    const html = await render(
      createElement(OrderPlacedEmail, { order: { ...order, orderUrl: null } }),
    );
    expect(html).not.toContain("Zobacz zamówienie");
  });
});

describe("OrderShippedEmail", () => {
  it("shows the tracking number and link", async () => {
    const html = await render(
      createElement(OrderShippedEmail, {
        order,
        shipment: { trackingNumber: "MOCK0000001042", trackingUrl: "https://track.example/1042" },
      }),
    );
    expect(html).toContain("MOCK0000001042");
    expect(html).toContain('href="https://track.example/1042"');
  });
});

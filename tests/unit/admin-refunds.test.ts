import { describe, expect, it } from "vitest";
import { availableReturnActions } from "@/lib/admin/available-return-actions";
import { refundFromKey, refundNotificationKey, refundProblems } from "@/lib/notifications/keys";
import { isNothingLeftToShip, refundedQuantities } from "@/lib/orders/refund-state";

describe("refund notification keys", () => {
  it("name the refund and the problem", () => {
    expect(refundFromKey(refundNotificationKey("ORDER_REFUNDED", "abc"))).toEqual({
      refundId: "abc",
      problem: undefined,
      whole: false,
    });
    expect(refundFromKey(refundNotificationKey("ORDER_REFUNDED", "abc", "whole")).whole).toBe(true);
    for (const problem of refundProblems) {
      const key = refundNotificationKey("ADMIN_REFUND_PROBLEM", "abc", problem);
      expect(refundFromKey(key)).toEqual({ refundId: "abc", problem, whole: false });
    }
  });
});

describe("availableReturnActions", () => {
  const shown = (data: Partial<Parameters<typeof availableReturnActions>[0]>) =>
    Object.entries(
      availableReturnActions({
        type: "WITHDRAWAL",
        status: "NEW",
        refundHeldAt: null,
        returnEvidence: null,
        refunds: [],
        refundable: true,
        ...data,
      }),
    )
      .filter(([, available]) => available)
      .map(([name]) => name);

  it("decides first, and refunds only what was accepted", () => {
    expect(shown({})).toEqual(["decide", "hold", "goodsArrived", "proofOfSending"]);
    expect(shown({ type: "COMPLAINT" })).toEqual(["decide"]);
    expect(shown({ type: "COMPLAINT", status: "ACCEPTED" })).toEqual(["close", "refund"]);
    expect(shown({ status: "ACCEPTED", refundable: false })).not.toContain("refund");
    expect(shown({ status: "REJECTED" })).toEqual([]);
    expect(shown({ status: "REFUNDED" })).toEqual([]);
  });

  it("follows the goods on their way back", () => {
    expect(shown({ refundHeldAt: new Date() })).toEqual([
      "decide",
      "resume",
      "goodsArrived",
      "proofOfSending",
    ]);
    expect(shown({ refundHeldAt: new Date(), returnEvidence: "PROOF_OF_SENDING" })).toEqual([
      "decide",
      "goodsArrived",
    ]);
    expect(shown({ returnEvidence: "GOODS" })).toEqual(["decide"]);
    expect(shown({ status: "ACCEPTED", refundHeldAt: new Date() })).not.toContain("refund");
  });

  it("allows one refund per request, and another after a failure", () => {
    const status = "ACCEPTED" as const;
    expect(shown({ status, refunds: [{ status: "PENDING" }] })).not.toContain("refund");
    expect(shown({ status, refunds: [{ status: "FAILED" }] })).toContain("refund");
  });
});

describe("refunded pieces", () => {
  const line = (orderItemId: string, quantity: number) => ({
    orderItemId,
    quantity,
    amountGross: 1,
  });
  it("counts refunds on the way, not failed ones or an overpayment", () => {
    const refunds = [
      { status: "SUCCEEDED" as const, overpayment: false, items: [line("a", 1)] },
      { status: "PENDING" as const, overpayment: false, items: [line("a", 1), line("b", 1)] },
      { status: "FAILED" as const, overpayment: false, items: [line("b", 5)] },
      { status: "SUCCEEDED" as const, overpayment: true, items: [] },
    ];
    expect([...refundedQuantities(refunds)]).toEqual([
      ["a", 2],
      ["b", 1],
    ]);
    expect(isNothingLeftToShip([{ id: "a", quantity: 2 }], refunds)).toBe(true);
    expect(
      isNothingLeftToShip(
        [
          { id: "a", quantity: 2 },
          { id: "b", quantity: 2 },
        ],
        refunds,
      ),
    ).toBe(false);
  });
});

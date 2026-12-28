import { describe, expect, it } from "vitest";
import {
  compareByDeadline,
  deadlineUrgency,
  returnDeadline,
  type DeadlineInput,
} from "@/lib/returns/deadline";
import { addDays, daysBetween, formatDayKeyPL } from "@/lib/warsaw-day";

const request = (data: Partial<DeadlineInput> = {}): DeadlineInput => ({
  type: "WITHDRAWAL",
  status: "NEW",
  createdAt: new Date("2026-12-28T10:00:00Z"),
  refundHeldAt: null,
  returnEvidenceAt: null,
  ...data,
});

describe("calendar days", () => {
  it("steps over months, years and clock changes", () => {
    expect(addDays("2026-12-28", 14)).toBe("2027-01-11");
    expect(addDays("2026-10-24", 2)).toBe("2026-10-26");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2026-10-24", "2026-10-26")).toBe(2);
    expect(daysBetween("2027-01-11", "2026-12-28")).toBe(-14);
    expect(formatDayKeyPL("2027-01-11")).toBe("11.01.2027");
  });
});

describe("returnDeadline", () => {
  it("gives a withdrawal 14 days from the Polish day of the statement", () => {
    expect(returnDeadline(request())).toEqual({ kind: "refund", day: "2027-01-11" });
    // Already the 29th in Warsaw.
    expect(returnDeadline(request({ createdAt: new Date("2026-12-28T23:30:00Z") }))).toEqual({
      kind: "refund",
      day: "2027-01-12",
    });
    expect(returnDeadline(request({ status: "ACCEPTED" }))).toMatchObject({ kind: "refund" });
  });

  it("holds the refund until the goods or a proof, but never shortens the 14 days", () => {
    const refundHeldAt = new Date("2026-12-29T10:00:00Z");
    expect(returnDeadline(request({ refundHeldAt }))).toEqual({ kind: "held" });
    const withEvidence = (iso: string) =>
      returnDeadline(request({ refundHeldAt, returnEvidenceAt: new Date(iso) }));
    expect(withEvidence("2027-01-02T10:00:00Z")).toEqual({ kind: "refund", day: "2027-01-11" });
    expect(withEvidence("2027-01-20T10:00:00Z")).toEqual({ kind: "refund", day: "2027-01-20" });
  });

  it("asks for an answer to a complaint, and for nothing once a request is decided", () => {
    const type = "COMPLAINT" as const;
    expect(returnDeadline(request({ type }))).toEqual({ kind: "reply", day: "2027-01-11" });
    expect(returnDeadline(request({ type, status: "ACCEPTED" }))).toBeNull();
    expect(returnDeadline(request({ status: "REJECTED" }))).toBeNull();
    expect(returnDeadline(request({ status: "REFUNDED" }))).toBeNull();
  });
});

describe("deadlineUrgency", () => {
  it("highlights the last three days and what is late", () => {
    const now = new Date("2027-01-08T10:00:00Z");
    expect(deadlineUrgency("2027-01-07", now)).toBe("overdue");
    expect(deadlineUrgency("2027-01-08", now)).toBe("close");
    expect(deadlineUrgency("2027-01-11", now)).toBe("close");
    expect(deadlineUrgency("2027-01-12", now)).toBe("later");
  });
});

describe("compareByDeadline", () => {
  it("puts the closest deadline first and requests without a date last", () => {
    const held = request({ refundHeldAt: new Date(), createdAt: new Date("2026-12-01T10:00:00Z") });
    const late = request({ createdAt: new Date("2026-12-20T10:00:00Z") });
    const early = request({ createdAt: new Date("2026-12-10T10:00:00Z") });
    expect([held, late, early].sort(compareByDeadline)).toEqual([early, late, held]);
  });
});

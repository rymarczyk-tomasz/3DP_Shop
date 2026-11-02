import { describe, expect, it } from "vitest";
import {
  formatPLN,
  groszeToDecimal,
  multiplyGrosze,
  parsePLN,
  percentOfGrosze,
  sumGrosze,
} from "@/lib/money";

const nbsp = " ";

describe("formatPLN", () => {
  it("formats grosze in Polish notation", () => {
    expect(formatPLN(5999)).toBe(`59,99${nbsp}zł`);
    expect(formatPLN(0)).toBe(`0,00${nbsp}zł`);
    expect(formatPLN(5)).toBe(`0,05${nbsp}zł`);
  });

  it("groups thousands", () => {
    expect(formatPLN(1234567)).toBe(`12${nbsp}345,67${nbsp}zł`);
  });

  it("formats negative amounts", () => {
    expect(formatPLN(-1500)).toBe(`-15,00${nbsp}zł`);
  });

  it("rejects values that are not whole grosze", () => {
    expect(() => formatPLN(19.99)).toThrow(RangeError);
    expect(() => formatPLN(Number.NaN)).toThrow(RangeError);
  });
});

describe("groszeToDecimal", () => {
  it.each([
    [5999, "59.99"],
    [5, "0.05"],
    [50, "0.50"],
    [0, "0.00"],
    [11500, "115.00"],
    [-1500, "-15.00"],
  ])("converts %i", (grosze, decimal) => {
    expect(groszeToDecimal(grosze)).toBe(decimal);
  });

  it("rejects values that are not whole grosze", () => {
    expect(() => groszeToDecimal(19.99)).toThrow(RangeError);
  });
});

describe("parsePLN", () => {
  it.each([
    ["59,99", 5999],
    ["59.99", 5999],
    ["59", 5900],
    ["59,9", 5990],
    ["0,05", 5],
    ["1 234,50", 123450],
    [`12${nbsp}345,67`, 1234567],
  ])("reads %s as %i grosze", (text, grosze) => {
    expect(parsePLN(text)).toBe(grosze);
  });

  it("keeps amounts that binary floats would distort", () => {
    expect(parsePLN("19,99")).toBe(1999);
    expect(parsePLN("1,15")).toBe(115);
  });

  it.each(["", "abc", "1,234", "1,2,3", "-5", "5 zł"])("rejects %j", (text) => {
    expect(() => parsePLN(text)).toThrow(RangeError);
  });
});

describe("sumGrosze", () => {
  it("adds amounts", () => {
    expect(sumGrosze([5999, 3000, 1])).toBe(9000);
    expect(sumGrosze([])).toBe(0);
  });

  it("rejects fractions", () => {
    expect(() => sumGrosze([10, 0.5])).toThrow(RangeError);
  });
});

describe("multiplyGrosze", () => {
  it("multiplies a unit price by a quantity", () => {
    expect(multiplyGrosze(5999, 3)).toBe(17997);
  });

  it("rejects fractional quantities", () => {
    expect(() => multiplyGrosze(5999, 1.5)).toThrow(RangeError);
  });
});

describe("percentOfGrosze", () => {
  it("calculates a percentage", () => {
    expect(percentOfGrosze(10000, 10)).toBe(1000);
    expect(percentOfGrosze(5999, 0)).toBe(0);
  });

  it("rounds half up", () => {
    expect(percentOfGrosze(50, 1)).toBe(1);
    expect(percentOfGrosze(49, 1)).toBe(0);
    expect(percentOfGrosze(5999, 10)).toBe(600);
  });

  it("rounds negative amounts symmetrically", () => {
    expect(percentOfGrosze(-50, 1)).toBe(-1);
    expect(percentOfGrosze(-49, 1)).toBe(0);
  });

  it("rejects fractions", () => {
    expect(() => percentOfGrosze(10.5, 10)).toThrow(RangeError);
    expect(() => percentOfGrosze(1000, 7.5)).toThrow(RangeError);
  });
});

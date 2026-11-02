const plnFormatter = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN" });

function assertGrosze(value: number): void {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Expected whole grosze, received ${value}`);
  }
}

export function formatPLN(grosze: number): string {
  assertGrosze(grosze);
  return plnFormatter.format(grosze / 100);
}

// For machine-readable prices such as JSON-LD. Works on the digits, so no float is involved.
export function groszeToDecimal(grosze: number): string {
  assertGrosze(grosze);
  const digits = String(Math.abs(grosze)).padStart(3, "0");
  return `${grosze < 0 ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

// Works on the digits, so "19,99" never passes through a float.
export function parsePLN(text: string): number {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(text.replace(/[\s ]/g, ""));
  if (!match) {
    throw new RangeError(`Invalid PLN amount: ${text}`);
  }

  const grosze = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  assertGrosze(grosze);
  return grosze;
}

export function sumGrosze(amounts: readonly number[]): number {
  return amounts.reduce((total, amount) => {
    assertGrosze(amount);
    return total + amount;
  }, 0);
}

export function multiplyGrosze(unitGrosze: number, quantity: number): number {
  assertGrosze(unitGrosze);
  assertGrosze(quantity);
  return unitGrosze * quantity;
}

// Rounds half away from zero, so "50 groszy" never disappears to binary rounding.
export function percentOfGrosze(grosze: number, percent: number): number {
  assertGrosze(grosze);
  assertGrosze(percent);
  const rounded = Math.floor((Math.abs(grosze * percent) + 50) / 100);
  if (rounded === 0) return 0;
  return grosze * percent < 0 ? -rounded : rounded;
}

export type AllocationWeight = { id: string; amountGross: number };

function assertWholeNonNegative(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`Expected a whole, non-negative ${label}, received ${value}`);
  }
}

// Splits a discount across lines in proportion to their amounts. Each share is rounded half-up
// to the grosz, and any grosz the rounding gains or loses is settled on the lines whose exact
// share was closest to the other side, so the shares always add up to the discount.
export function allocateDiscount(
  discountGross: number,
  weights: readonly AllocationWeight[],
): Map<string, number> {
  assertWholeNonNegative(discountGross, "discount");
  weights.forEach((weight) => assertWholeNonNegative(weight.amountGross, "line amount"));

  const base = weights.reduce((total, weight) => total + weight.amountGross, 0);
  if (discountGross > base) {
    throw new RangeError(`Discount ${discountGross} exceeds the amount it applies to (${base})`);
  }

  const shares = new Map(weights.map((weight) => [weight.id, 0]));
  if (discountGross === 0) {
    return shares;
  }

  // Exact share = numerator / base. Integer maths keeps every comparison exact.
  const rows = weights.map((weight, index) => {
    const numerator = discountGross * weight.amountGross;
    const rounded = Math.floor((2 * numerator + base) / (2 * base));
    // How far rounding moved the share, in units of 1 / base grosz.
    const roundingError = rounded * base - numerator;
    return { id: weight.id, index, rounded, roundingError };
  });

  let difference = discountGross - rows.reduce((total, row) => total + row.rounded, 0);
  // Too little allocated: add to the shares rounded down the most. Too much: take from the shares
  // rounded up the most. Ties go to the earlier line, so the result is deterministic.
  const order = [...rows].sort((a, b) =>
    difference > 0
      ? a.roundingError - b.roundingError || a.index - b.index
      : b.roundingError - a.roundingError || a.index - b.index,
  );
  for (const row of order) {
    if (difference === 0) break;
    const step = difference > 0 ? 1 : -1;
    row.rounded += step;
    difference -= step;
  }

  for (const row of rows) {
    shares.set(row.id, row.rounded);
  }
  return shares;
}

import { groszeToDecimal } from "@/lib/money";

// Saved values the way they are typed into a form of the panel.

export const priceText = (gross: number) => groszeToDecimal(gross).replace(".", ",");
export const numberText = (value: number | null) => (value === null ? "" : String(value));

import { z } from "zod";

// StoreSetting key, set in the shipping panel. Grosze, compared after discounts.
export const freeShippingThresholdKey = "freeShippingThresholdGross";

export const freeShippingThresholdSchema = z.number().int().positive();

import { z } from "zod";
import type { RateLimitRule } from "@/lib/rate-limit";

// E-mails the admin writes to customers, about an order or an inquiry. One counter for both: a
// stolen session must not become a way to write to everyone.

export const customerMessageField = z.string().trim().min(1).max(5000);

export const customerMessageLimit: { key: string; rule: RateLimitRule } = {
  key: "order-message",
  rule: { limit: 30, windowMs: 15 * 60 * 1000 },
};

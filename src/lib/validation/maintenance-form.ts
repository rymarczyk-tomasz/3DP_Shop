import { z } from "zod";
import { optionalText } from "@/lib/validation/form-fields";

export const maintenanceFormSchema = z.object({ active: z.boolean(), message: optionalText(300) });

export type MaintenanceFormInput = z.input<typeof maintenanceFormSchema>;
export type MaintenanceFormData = z.output<typeof maintenanceFormSchema>;

export const updateMaintenanceSchema = z.object({
  version: z.string().min(1).max(100),
  maintenance: maintenanceFormSchema,
});

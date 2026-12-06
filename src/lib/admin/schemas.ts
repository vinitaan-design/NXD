import { z } from "zod";

export const addAdminSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email({ message: "Enter a valid email address." })),
  note: z.string().trim().max(200, { message: "Keep the note under 200 characters." }).optional(),
});

export const removeAdminSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
});

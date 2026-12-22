import { z } from "zod";

export const planCheckoutSchema = z.object({ planId: z.string().min(1).max(64) }).strict();

import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1).default("file:./data/tafra.db"),
  DATABASE_AUTH_TOKEN: z.string().optional(),
  AUTH_SECRET: z
    .string()
    .min(32, "AUTH_SECRET must be at least 32 characters")
    .default(process.env.NODE_ENV === "production" ? "" : "dev-only-secret-change-me-0123456789abcdef"),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
});

export const env = schema.parse(process.env);

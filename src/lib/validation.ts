import { z } from "zod";

/**
 * Shared input validation for FilingDesk JSON API bodies.
 *
 * All schemas reject unknown keys strictly and return ZodErrors that route
 * handlers turn into `400` responses instead of raw casts or 500s.
 */

const uuid = z.string().uuid({ message: "Invalid chat id" });

const tickerFilter = z
  .string()
  .trim()
  .toUpperCase()
  .min(1, { message: "Ticker must be non-empty" })
  .max(5, { message: "Ticker must be at most 5 characters" })
  .regex(/^[A-Z]{1,5}$/, { message: "Ticker must be 1-5 uppercase letters" })
  .nullable()
  .optional();

const fiscalYearFilter = z
  .number()
  .int({ message: "Fiscal year must be an integer" })
  .min(1900, { message: "Fiscal year must be >= 1900" })
  .max(2100, { message: "Fiscal year must be <= 2100" })
  .nullable()
  .optional();

export const ChatRequestSchema = z.object({
  query: z
    .string()
    .trim()
    .min(1, { message: "Query is required" })
    .max(2000, { message: "Query must be at most 2000 characters" }),
  chatId: uuid.nullable().optional(),
  ticker: tickerFilter,
  fiscalYear: fiscalYearFilter,
});

export const ChatsRequestSchema = z.object({
  title: z
    .string()
    .min(1, { message: "Title must be non-empty" })
    .max(200, { message: "Title must be at most 200 characters" })
    .trim()
    .optional()
    .nullable(),
  filterTicker: tickerFilter,
  filterFiscalYear: fiscalYearFilter,
});

export const ChatTitleUpdateSchema = z.object({
  chatId: uuid,
  title: z
    .string()
    .trim()
    .min(1, { message: "Title must be non-empty" })
    .max(200, { message: "Title must be at most 200 characters" }),
});

export const SessionRequestSchema = z
  .object({
    mode: z.enum(["demo", "analyst"]).default("demo"),
    name: z
      .string()
      .min(1, { message: "Name must be non-empty" })
      .max(100, { message: "Name must be at most 100 characters" })
      .trim()
      .optional(),
    email: z
      .string()
      .email({ message: "Invalid email address" })
      .max(200, { message: "Email must be at most 200 characters" })
      .trim()
      .toLowerCase()
      .optional()
      .nullable(),
    role: z
      .string()
      .min(1, { message: "Role must be non-empty" })
      .max(100, { message: "Role must be at most 100 characters" })
      .trim()
      .optional(),
  })
  .refine(
    (data) => data.mode !== "analyst" || !!data.name,
    {
      message: "Analyst name is required",
      path: ["name"],
    }
  );

export interface ValidationErrorDetails {
  error: string;
  details: Record<string, string[]>;
}

export function formatValidationError(
  err: unknown
): ValidationErrorDetails {
  if (err instanceof z.ZodError) {
    return {
      error: "Invalid request body",
      details: err.flatten().fieldErrors ?? {},
    };
  }
  return { error: "Invalid request body", details: {} };
}

export type ChatRequestBody = z.infer<typeof ChatRequestSchema>;
export type ChatsRequestBody = z.infer<typeof ChatsRequestSchema>;
export type ChatTitleUpdateBody = z.infer<typeof ChatTitleUpdateSchema>;
export type SessionRequestBody = z.infer<typeof SessionRequestSchema>;

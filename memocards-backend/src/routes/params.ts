import { z } from "zod";
import { reviewGroupKeys } from "../review-groups.js";

/** Comma-separated query value → trimmed non-empty items, or null when absent/empty. */
function csv<T extends z.ZodTypeAny>(item: T) {
  return z
    .string()
    .optional()
    .transform((value) => {
      const items = (value ?? "")
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
      return items.length > 0 ? items : null;
    })
    .pipe(z.array(item).nullable());
}

export const uuidCsv = csv(z.string().uuid());
export const positionCsv = csv(z.coerce.number().int().min(0));
export const reviewGroupCsv = csv(z.enum(reviewGroupKeys));
export const learningStatusCsv = csv(z.enum(["new", "learning", "known"]));

export const pagination = {
  page: z.coerce.number().int().min(0).default(0),
  pageSize: z.coerce.number().int().min(1).max(100).default(50)
};

export const cardParamsSchema = z.object({ cardId: z.string().uuid() });
export const tagParamsSchema = z.object({ tagId: z.string().uuid() });
export const reviewTypeParamsSchema = z.object({ reviewTypeId: z.string().uuid() });
export const shareParamsSchema = z.object({ shareId: z.string().uuid() });

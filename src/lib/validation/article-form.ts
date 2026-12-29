import { z } from "zod";
import { articleFormContent } from "@/content/pl/article-form";
import { readinessGaps } from "@/lib/guide/ready";
import { parseTopics } from "@/lib/guide/topics";
import {
  optionalText,
  requiredText,
  richTextField,
  seoFields,
  slugField,
} from "@/lib/validation/form-fields";

// The form of a guide article and the quick changes of the article list.

const { errors } = articleFormContent;

export const maxArticleLength = 60_000;
export const maxArticleProducts = 12;
const maxTopics = 6;
const maxTopicLength = 30;

const topicsField = z
  .string()
  .max(1000, errors.tooLong(1000))
  .transform(parseTopics)
  .refine((topics) => topics.length <= maxTopics, errors.tooManyTopics(maxTopics))
  .refine(
    (topics) => topics.every(({ length }) => length <= maxTopicLength),
    errors.longTopic(maxTopicLength),
  );

export const articleFormSchema = z
  .object({
    // The title. Named like in the other forms, whose address is made from it too.
    name: requiredText(100, errors.name),
    slug: slugField,
    lead: requiredText(400, errors.lead),
    body: richTextField(maxArticleLength, "article"),
    // Empty: no cover.
    coverUrl: optionalText(300),
    coverAlt: optionalText(200),
    author: requiredText(100, errors.author),
    // As typed: "Szafa na broń, Druk 3D".
    topics: topicsField,
    productIds: z
      .array(z.string().min(1).max(64))
      .transform((ids) => [...new Set(ids)])
      .refine(
        (ids) => ids.length <= maxArticleProducts,
        errors.tooManyProducts(maxArticleProducts),
      ),
    published: z.boolean(),
    ...seoFields,
  })
  .superRefine((article, context) => {
    if (article.coverUrl && !article.coverAlt) {
      context.addIssue({ code: "custom", message: errors.coverAlt, path: ["coverAlt"] });
    }
    if (!article.published) return;
    for (const { field, reason } of readinessGaps(article)) {
      context.addIssue({ code: "custom", message: errors.notReady[reason], path: [field] });
    }
  });

export type ArticleFormInput = z.input<typeof articleFormSchema>;
export type ArticleFormData = z.output<typeof articleFormSchema>;

export const articleIdSchema = z.string().min(1).max(64);

const articleSchema = z.object({
  articleId: articleIdSchema,
  // The state on the admin's screen; see updateArticle().
  version: z.iso.datetime(),
});

export const createArticleSchema = z.object({ article: articleFormSchema });
export const updateArticleSchema = articleSchema.extend({ article: articleFormSchema });
export const publishArticleSchema = articleSchema.extend({ published: z.boolean() });
export const deleteArticleSchema = articleSchema;

import { z } from 'zod';

const boundedText = (limit: number) => z.string().trim().min(1).max(limit);

export const generationRequestSchema = z.object({
  task: z.enum(['note', 'fermentation', 'topic-angles', 'weekly-fill']),
  text: boundedText(12_000),
  identity: z.string().max(2_000).optional(),
  style: z.string().max(2_000).optional(),
  instruction: z.string().max(1_000).optional(),
});

export const styleRequestSchema = z.object({
  samples: z.array(boundedText(8_000)).min(1).max(5),
  instruction: z.string().max(1_000).optional(),
});

export const referenceRequestSchema = z.object({ url: z.string().url().max(2_000) });
export const aiTextResponseSchema = z.object({ text: z.string().min(1).max(12_000) });

export type GenerationRequest = z.infer<typeof generationRequestSchema>;
export type StyleRequest = z.infer<typeof styleRequestSchema>;

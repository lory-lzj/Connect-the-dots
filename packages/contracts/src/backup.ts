import { z } from 'zod';

const id = z.string().min(1).max(160);
const text = z.string().max(100_000);
const dateNumber = z.number().int().nonnegative();
const idea = z.object({ id, content: text, tags: z.array(z.string().max(80)).max(50), createdAt: dateNumber, updatedAt: dateNumber }).strict();
const draft = z.object({
  id, title: z.string().max(200), body: text, sourceIdeaIds: z.array(id).max(100), sourceFermentationId: id.nullable(),
  sourceTopicId: id.nullable(), sourcePlanId: id.nullable(), styleProfileId: id.nullable(),
  identitySnapshot: z.record(z.string(), z.unknown()).nullable(), status: z.enum(['draft', 'published']), createdAt: dateNumber, updatedAt: dateNumber,
}).strict();
const styleSample = z.object({ id, sourceType: z.enum(['text', 'url']), content: text, url: z.string().max(2_000).nullable(), note: z.string().max(2_000), createdAt: dateNumber }).strict();
const styleProfile = z.object({ id, name: z.string().min(1).max(120), description: text, createdAt: dateNumber, updatedAt: dateNumber }).strict();
const fermentationGroup = z.object({ id, title: z.string().max(160), ideaIds: z.array(id).max(100), status: z.enum(['collecting', 'processing', 'consumed']), draftId: id.nullable(), createdAt: dateNumber, updatedAt: dateNumber }).strict();
const topic = z.object({ id, title: z.string().min(1).max(160), angles: z.array(z.string().max(400)).max(20), sourceIdeaIds: z.array(id).max(100), saved: z.boolean(), createdAt: dateNumber }).strict();
const weeklyPlan = z.object({ id, weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), goal: z.number().int().min(1).max(14), autoFillEnabled: z.boolean(), lastAutoFillWeek: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable() }).strict();
const planEntry = z.object({ id, weeklyPlanId: id, title: z.string().max(200), status: z.enum(['draft', 'published']), draftId: id.nullable(), publishedAt: dateNumber.nullable() }).strict();

export const localDataSnapshotSchema = z.object({
  ideas: z.array(idea).max(100_000), drafts: z.array(draft).max(100_000),
  identity: z.object({ occupation: z.string().max(300), persona: z.string().max(2_000), topics: z.array(z.string().max(120)).max(100) }).strict(),
  styleSamples: z.array(styleSample).max(10_000), styleProfiles: z.array(styleProfile).max(1_000), activeStyleProfileId: id.nullable(),
  fermentationGroups: z.array(fermentationGroup).max(10_000), topics: z.array(topic).max(10_000), weeklyPlans: z.array(weeklyPlan).max(10_000), planEntries: z.array(planEntry).max(100_000),
  settings: z.object({ fermentationAutoEnabled: z.boolean(), fermentationThreshold: z.number().int().min(2).max(10), fermentationLabels: z.array(z.string().trim().min(1).max(40)).optional() }).strict(),
}).strict();

export const backupFileSchema = z.object({ format: z.literal('connect-your-dots-backup'), version: z.literal(1), exportedAt: z.string().datetime(), data: localDataSnapshotSchema }).strict();
export type BackupFile = z.infer<typeof backupFileSchema>;

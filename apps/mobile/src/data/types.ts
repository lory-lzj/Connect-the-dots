export type Idea = { id: string; content: string; tags: string[]; createdAt: number; updatedAt: number };
export type Draft = {
  id: string; title: string; body: string; sourceIdeaIds: string[];
  sourceFermentationId: string | null; sourceTopicId: string | null; sourcePlanId: string | null;
  styleProfileId: string | null; identitySnapshot: Record<string, unknown> | null;
  status: 'draft' | 'published'; createdAt: number; updatedAt: number;
};
export type IdentityProfile = { occupation: string; persona: string; topics: string[] };
export type StyleSample = { id: string; sourceType: 'text' | 'url'; content: string; url: string | null; note: string; createdAt: number };
export type StyleProfile = { id: string; name: string; description: string; createdAt: number; updatedAt: number };
export type FermentationGroup = { id: string; title: string; ideaIds: string[]; status: 'collecting' | 'processing' | 'consumed'; draftId: string | null; createdAt: number; updatedAt: number };
export type Topic = { id: string; title: string; angles: string[]; sourceIdeaIds: string[]; saved: boolean; createdAt: number };
export type WeeklyPlan = { id: string; weekStart: string; goal: number; autoFillEnabled: boolean; lastAutoFillWeek: string | null };
export type PlanEntry = { id: string; weeklyPlanId: string; title: string; status: 'draft' | 'published'; draftId: string | null; publishedAt: number | null };
export type LocalDataSnapshot = {
  ideas: Idea[]; drafts: Draft[]; identity: IdentityProfile; styleSamples: StyleSample[]; styleProfiles: StyleProfile[];
  activeStyleProfileId: string | null; fermentationGroups: FermentationGroup[]; topics: Topic[]; weeklyPlans: WeeklyPlan[];
  planEntries: PlanEntry[]; settings: { fermentationAutoEnabled: boolean; fermentationThreshold: number; fermentationLabels?: string[] };
};
export type DraftInput = Pick<Draft, 'title' | 'body' | 'sourceIdeaIds' | 'status'> & Partial<Pick<Draft, 'sourceFermentationId' | 'sourceTopicId' | 'sourcePlanId' | 'styleProfileId' | 'identitySnapshot'>>;
export type FermentationRules = { enabled: boolean; threshold: number };
export type SqliteDriver = {
  execute(sql: string, values?: unknown[]): Promise<unknown>;
  query(sql: string, values?: unknown[]): Promise<Record<string, unknown>[]>;
  transaction<T>(operation: () => Promise<T>): Promise<T>;
  close(): Promise<void>;
};

import { z } from 'zod'

export const idSchema = z.string().min(1)

export const createProjectSchema = z.object({
  title: z.string().min(1).max(120),
  genre: z.string().max(60).default(''),
  synopsis: z.string().max(10000).default('')
})

export const entityPayloadSchema = z.object({
  kind: z.string().min(1),
  data: z.record(z.any())
})

export const generateSchema = z.object({
  projectId: idSchema,
  scene: z.enum(['续写章节', '片段生成', '纯对话', '环境描写', '心理活动', '润色']),
  providerId: idSchema,
  model: z.string().min(1),
  instruction: z.string().max(20000),
  chapterGoal: z.string().max(5000),
  maxTokens: z.number().int().min(128).max(64000),
  variants: z.number().int().min(1).max(3),
  chapterType: z.enum(['opening', 'climax', 'transition', 'suspense', 'custom']).optional(),
  emotionTone: z.string().max(200).optional(),
  narrativeView: z.string().max(200).optional(),
  paceDensity: z.number().int().min(1).max(10).optional(),
  forcedInstructions: z.array(z.string().max(500)).max(10).optional(),
  forbiddenInstructions: z.array(z.string().max(500)).max(10).optional(),
  deAiMode: z.boolean().optional(),
  styleSampleText: z.string().max(50000).optional()
})

export const contextPreviewSchema = z.object({
  projectId: idSchema,
  instruction: z.string().max(20000),
  chapterGoal: z.string().max(5000)
})

export const providerTestSchema = z.object({
  providerId: idSchema,
  model: z.string().min(1)
})

export const analysisStartSchema = z.object({
  projectId: idSchema,
  chapterId: idSchema,
  providerId: idSchema,
  model: z.string().min(1)
})

export const analysisStepSchema = z.object({
  reportId: idSchema,
  step: z.enum(['characters', 'style', 'world', 'plot', 'starter'])
})

export const analysisUpdateStepSchema = analysisStepSchema.extend({
  data: z.unknown()
})

export const generationSessionSchema = z.object({
  projectId: idSchema,
  phase: z.enum(['outline_confirm', 'plot_decompose', 'draft_generate', 'polish_optimize', 'completed']),
  outline: z.string().max(50000).default(''),
  plotBreakdown: z.string().max(50000).default(''),
  draftContent: z.string().max(200000).default(''),
  polishedContent: z.string().max(200000).default(''),
  config: z.object({
    providerId: idSchema,
    model: z.string().min(1),
    chapterType: z.enum(['opening', 'climax', 'transition', 'suspense', 'custom']),
    emotionTone: z.string().max(200).default(''),
    narrativeView: z.string().max(200).default(''),
    paceDensity: z.number().int().min(1).max(10).default(5),
    forcedInstructions: z.array(z.string().max(500)).max(10).default([]),
    forbiddenInstructions: z.array(z.string().max(500)).max(10).default([]),
    deAiMode: z.boolean().default(false),
    styleSampleId: idSchema.optional(),
    maxTokens: z.number().int().min(128).max(64000).default(2600)
  })
})

export const syncSuggestionSchema = z.object({
  projectId: idSchema,
  chapterId: idSchema,
  type: z.enum(['new_character', 'foreshadowing_update', 'world_rule_match', 'timeline_event']),
  description: z.string().max(2000),
  data: z.record(z.unknown()),
  status: z.enum(['pending', 'applied', 'dismissed']).default('pending')
})

export const auditScanSchema = z.object({
  projectId: idSchema,
  text: z.string().min(1).max(500000),
  scope: z.enum(['chapter', 'fullbook']).default('chapter')
})

export const truthFileKindSchema = z.enum([
  'current_state',
  'particle_ledger',
  'pending_hooks',
  'chapter_summaries',
  'subplot_board',
  'emotional_arcs',
  'character_matrix'
])

export const truthFileRefreshSchema = z.object({
  projectId: idSchema,
  kinds: z.array(truthFileKindSchema).optional(),
  providerId: idSchema,
  model: z.string().min(1)
})

export const truthFileUpsertSchema = z.object({
  projectId: idSchema,
  kind: truthFileKindSchema,
  content: z.string().max(100000)
})

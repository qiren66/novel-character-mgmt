<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Edit3,
  Eye,
  Layers,
  PenLine,
  Sparkles
} from 'lucide-vue-next'
import { useWorkspaceStore } from '../stores/workspace'
import { useGenerationStore } from '../stores/generation'
import type { GenerateRequest } from '@shared/types'

const store = useWorkspaceStore()
const gen = useGenerationStore()

const props = defineProps<{
  providerId: string
  model: string
  chapterGoal: string
  maxTokens: number
  chapterType?: 'opening' | 'climax' | 'transition' | 'suspense' | 'custom'
  emotionTone?: string
  narrativeView?: string
  paceDensity?: number
  forcedInstructions?: string[]
  forbiddenInstructions?: string[]
  deAiMode?: boolean
  styleSampleText?: string
}>()

const emit = defineEmits<{
  (e: 'content-ready', content: string): void
  (e: 'close'): void
}>()

const editingCurrent = ref(false)
const editBuffer = reactive({
  outline: '',
  plotBreakdown: '',
  draftContent: '',
  polishedContent: ''
})

const phases = [
  { key: 'outline_confirm' as const, label: '梗概确认', icon: Eye },
  { key: 'plot_decompose' as const, label: '情节拆解', icon: Layers },
  { key: 'draft_generate' as const, label: '正文生成', icon: PenLine },
  { key: 'polish_optimize' as const, label: '润色优化', icon: Edit3 }
]

const currentPhaseIndex = computed(() => phases.findIndex((p) => p.key === gen.phase))
const canAdvance = computed(() => {
  switch (gen.phase) {
    case 'outline_confirm': return Boolean(gen.outline.trim())
    case 'plot_decompose': return Boolean(gen.plotBreakdown.trim())
    case 'draft_generate': return Boolean(gen.draftContent.trim())
    case 'polish_optimize': return Boolean(gen.polishedContent.trim())
    default: return false
  }
})
const canRetreat = computed(() => currentPhaseIndex.value > 0)
const isLastPhase = computed(() => gen.phase === 'polish_optimize')

function startEditing() {
  editBuffer.outline = gen.outline
  editBuffer.plotBreakdown = gen.plotBreakdown
  editBuffer.draftContent = gen.draftContent
  editBuffer.polishedContent = gen.polishedContent
  editingCurrent.value = true
}

function confirmEdit() {
  gen.outline = editBuffer.outline
  gen.plotBreakdown = editBuffer.plotBreakdown
  gen.draftContent = editBuffer.draftContent
  gen.polishedContent = editBuffer.polishedContent
  editingCurrent.value = false
}

function currentContent(): string {
  switch (gen.phase) {
    case 'outline_confirm': return gen.outline
    case 'plot_decompose': return gen.plotBreakdown
    case 'draft_generate': return gen.draftContent
    case 'polish_optimize': return gen.polishedContent
    default: return ''
  }
}

function setPhaseContent(text: string) {
  switch (gen.phase) {
    case 'outline_confirm': gen.outline = text; break
    case 'plot_decompose': gen.plotBreakdown = text; break
    case 'draft_generate': gen.draftContent = text; break
    case 'polish_optimize': gen.polishedContent = text; break
  }
}

function buildBaseRequest(): Omit<GenerateRequest, 'instruction'> {
  return {
    projectId: store.activeProjectId,
    scene: '续写章节',
    providerId: props.providerId,
    model: props.model,
    instruction: '',
    chapterGoal: props.chapterGoal,
    maxTokens: props.maxTokens,
    variants: 1,
    ...(props.chapterType ? { chapterType: props.chapterType } : {}),
    ...(props.emotionTone ? { emotionTone: props.emotionTone } : {}),
    ...(props.narrativeView ? { narrativeView: props.narrativeView } : {}),
    ...(props.paceDensity ? { paceDensity: props.paceDensity } : {}),
    ...(props.forcedInstructions?.length ? { forcedInstructions: props.forcedInstructions } : {}),
    ...(props.forbiddenInstructions?.length ? { forbiddenInstructions: props.forbiddenInstructions } : {}),
    ...(props.deAiMode ? { deAiMode: true } : {}),
    ...(props.styleSampleText ? { styleSampleText: props.styleSampleText } : {})
  }
}

async function generateCurrentPhase() {
  gen.busy = true
  try {
    let instruction = ''
    switch (gen.phase) {
      case 'outline_confirm':
        instruction = '请生成本章的梗概概要（200-500字），包括：核心事件、出场人物、冲突要点、情绪走向、本章与前后章节的衔接关系。不需要写正文。'
        break
      case 'plot_decompose':
        instruction = `基于以下梗概，拆解出详细的情节步骤和场景列表，标注每一步的：场景描述、出场人物、情绪节奏、是否为爽点/转折/伏笔点。\n\n梗概：\n${gen.outline}`
        break
      case 'draft_generate':
        instruction = `基于以下梗概和情节拆解，生成完整的章节正文。保持人物设定稳定，节奏紧凑，文风自然。\n\n梗概：\n${gen.outline}\n\n情节拆解：\n${gen.plotBreakdown}`
        break
      case 'polish_optimize':
        instruction = `请对以下正文进行润色优化：1)去AI味——减少过度比喻、排比、空洞形容词 2)增强节奏感——长短句交替、适当留白 3)打磨对话——更口语化、有潜台词 4)强化场景感——五感描写\n\n正文：\n${gen.draftContent}`
        break
    }
    const result = await store.generate({ ...buildBaseRequest(), instruction })
    if (result.variants[0]) {
      setPhaseContent(result.variants[0])
    }
  } finally {
    gen.busy = false
  }
}

function advance() {
  const idx = currentPhaseIndex.value
  if (idx < phases.length - 1) {
    gen.advance(phases[idx + 1].key)
    editingCurrent.value = false
  }
}

function retreat() {
  const idx = currentPhaseIndex.value
  if (idx > 0) {
    gen.advance(phases[idx - 1].key)
    editingCurrent.value = false
  }
}

function finish() {
  const content = gen.polishedContent || gen.draftContent
  if (content) {
    emit('content-ready', content)
  }
  gen.reset()
  emit('close')
}
</script>

<template>
  <div class="step-generator">
    <div class="step-header">
      <h2>交互式分步生成</h2>
      <button class="ghost" @click="emit('close')">✕ 关闭</button>
    </div>

    <!-- 步骤进度条 -->
    <div class="step-progress">
      <div
        v-for="(phase, index) in phases"
        :key="phase.key"
        class="step-item"
        :class="{ active: gen.phase === phase.key, done: index < currentPhaseIndex }"
      >
        <div class="step-dot">{{ index + 1 }}</div>
        <span class="step-label">{{ phase.label }}</span>
      </div>
    </div>

    <!-- 当前步骤内容 -->
    <div class="step-content">
      <div class="step-toolbar">
        <h3>{{ phases[currentPhaseIndex]?.label }}</h3>
        <div class="step-actions">
          <button v-if="!editingCurrent && currentContent()" class="ghost" @click="startEditing">
            <Edit3 :size="14" />编辑
          </button>
          <button v-if="editingCurrent" class="ghost" @click="confirmEdit">
            <CheckCircle2 :size="14" />确认修改
          </button>
          <button class="primary" :disabled="gen.busy" @click="generateCurrentPhase">
            <Sparkles :size="14" />{{ gen.busy ? '生成中...' : 'AI 生成' }}
          </button>
        </div>
      </div>

      <div v-if="editingCurrent" class="step-editor">
        <textarea
          v-model="editBuffer[gen.phase === 'outline_confirm' ? 'outline' : gen.phase === 'plot_decompose' ? 'plotBreakdown' : gen.phase === 'draft_generate' ? 'draftContent' : 'polishedContent']"
          rows="18"
        />
      </div>
      <div v-else class="step-preview">
        <p v-if="!currentContent()" class="empty-hint">点击「AI 生成」开始本步骤，或手动编辑输入内容。</p>
        <pre v-else class="content-display">{{ currentContent() }}</pre>
      </div>
    </div>

    <!-- 底部导航 -->
    <div class="step-footer">
      <button :disabled="!canRetreat" class="ghost" @click="retreat">
        <ArrowLeft :size="16" />上一步
      </button>
      <button v-if="!isLastPhase" :disabled="!canAdvance || gen.busy" class="primary" @click="advance">
        下一步<ArrowRight :size="16" />
      </button>
      <button v-else :disabled="!canAdvance" class="primary finish" @click="finish">
        <CheckCircle2 :size="16" />确认采用
      </button>
    </div>
  </div>
</template>

<style scoped>
.step-generator {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 100;
  background: #fffaf1;
  display: grid;
  grid-template-rows: auto auto 1fr auto;
  gap: 0;
  overflow: hidden;
}
.step-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 20px;
  border-bottom: 2px solid #e5d8c6;
  background: #fff8eb;
}
.step-header h2 {
  margin: 0;
  font-size: 18px;
  color: #3d2f24;
}
.step-progress {
  display: flex;
  justify-content: center;
  gap: 8px;
  padding: 16px 20px;
  background: #f5efe4;
  border-bottom: 1px solid #e5d8c6;
}
.step-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  opacity: 0.4;
  transition: opacity 0.2s;
}
.step-item.active,
.step-item.done {
  opacity: 1;
}
.step-dot {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 14px;
  background: #e5d8c6;
  color: #5f554b;
  transition: all 0.2s;
}
.step-item.active .step-dot {
  background: #8f3b2f;
  color: #fff;
  box-shadow: 0 2px 8px rgba(143, 59, 47, 0.3);
}
.step-item.done .step-dot {
  background: #1d6d56;
  color: #fff;
}
.step-label {
  font-size: 12px;
  color: #5f554b;
}
.step-content {
  padding: 20px;
  overflow-y: auto;
}
.step-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}
.step-toolbar h3 {
  margin: 0;
  font-size: 16px;
  color: #3d2f24;
}
.step-actions {
  display: flex;
  gap: 8px;
}
.step-editor textarea {
  width: 100%;
  min-height: 360px;
  padding: 12px;
  border: 2px solid #cbbba5;
  border-radius: 8px;
  font-size: 14px;
  line-height: 1.8;
  resize: vertical;
  background: #fff;
  color: #3d2f24;
}
.step-preview {
  min-height: 200px;
}
.empty-hint {
  color: #9a8b7a;
  font-size: 14px;
  text-align: center;
  padding: 60px 20px;
}
.content-display {
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 14px;
  line-height: 1.9;
  color: #3d2f24;
  background: #fff;
  padding: 16px;
  border-radius: 8px;
  border: 1px solid #e5d8c6;
  max-height: 60vh;
  overflow-y: auto;
  font-family: inherit;
  margin: 0;
}
.step-footer {
  display: flex;
  justify-content: space-between;
  padding: 16px 20px;
  border-top: 2px solid #e5d8c6;
  background: #fff8eb;
}
.finish {
  background: #1d6d56;
}
.finish:hover:not(:disabled) {
  background: #175a48;
}
</style>

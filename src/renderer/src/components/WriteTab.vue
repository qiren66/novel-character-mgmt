<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  CheckCircle2,
  ChevronDown,
  FileSearch,
  History,
  Layers,
  ShieldCheck,
  Sparkles
} from 'lucide-vue-next'
import { useWorkspaceStore } from '../stores/workspace'
import VersionCompare from './VersionCompare.vue'
import SyncSuggestion from './SyncSuggestion.vue'
import StepGenerator from './StepGenerator.vue'
import { useGenerationStore } from '../stores/generation'
import type { Chapter } from '@shared/types'

const store = useWorkspaceStore()
const genStore = useGenerationStore()

const draft = reactive({
  chapterTitle: '第一章',
  chapterGoal: '承接上一章冲突，推进主角目标，并埋下一个可回收伏笔。',
  chapterContent: '',
  instruction: '请续写一章，保持人物设定稳定，节奏紧凑，避免AI腔。',
  providerId: '',
  model: '',
  maxTokens: 1800,
  variants: 2,
  // 增强生成控制参数
  chapterType: '' as '' | 'opening' | 'climax' | 'transition' | 'suspense' | 'custom',
  emotionTone: '',
  narrativeView: '',
  paceDensity: 5,
  forcedInstructions: '',
  forbiddenInstructions: '',
  deAiMode: false,
  styleSampleText: ''
})
const connected = ref('')
const showAdvanced = ref(false)
const showVersionCompare = ref(false)
const currentChapterForCompare = ref<Chapter | null>(null)
const createMode = ref<'continue' | 'fromzero'>('continue')
const inspirationBusy = ref(false)
const showStepGenerator = ref(false)

const blockIssues = computed(() => store.issues.filter((i) => i.severity === 'block'))
const latestAnalysis = computed(() => store.analysisReports.filter((r) => r.projectId === store.activeProjectId)[0])
const selectedProvider = computed(() => store.providers.find((p) => p.id === draft.providerId))
const needsKey = computed(() => {
  const provider = selectedProvider.value
  return provider ? !['ollama', 'vllm'].includes(provider.type) : false
})
const aiReady = computed(() => Boolean(draft.providerId && draft.model && (!needsKey.value || selectedProvider.value?.apiKeyCipher)))

function syncProviderForm() {
  const provider = selectedProvider.value
  if (!provider) return
  draft.model = provider.defaultModel
}

async function saveCurrentChapter(content = draft.chapterContent, source = 'manual') {
  await store.saveChapter({
    title: draft.chapterTitle,
    goal: draft.chapterGoal,
    content,
    generationSource: source
  })
}

async function generate() {
  if (!aiReady.value) {
    connected.value = '请先在"AI接入"页保存 API Key，或选择本地 Ollama/vLLM 模型。'
    return
  }
  const forcedList = draft.forcedInstructions.split('\n').map((s) => s.trim()).filter(Boolean)
  const forbiddenList = draft.forbiddenInstructions.split('\n').map((s) => s.trim()).filter(Boolean)
  await store.generate({
    providerId: draft.providerId,
    model: draft.model,
    instruction: draft.instruction,
    chapterGoal: draft.chapterGoal,
    maxTokens: draft.maxTokens,
    variants: draft.variants,
    ...(draft.chapterType ? { chapterType: draft.chapterType } : {}),
    ...(draft.emotionTone ? { emotionTone: draft.emotionTone } : {}),
    ...(draft.narrativeView ? { narrativeView: draft.narrativeView } : {}),
    ...(draft.paceDensity !== 5 ? { paceDensity: draft.paceDensity } : {}),
    ...(forcedList.length ? { forcedInstructions: forcedList } : {}),
    ...(forbiddenList.length ? { forbiddenInstructions: forbiddenList } : {}),
    ...(draft.deAiMode ? { deAiMode: true } : {}),
    ...(draft.styleSampleText ? { styleSampleText: draft.styleSampleText } : {})
  })
}

async function loadContextPreview() {
  await store.loadContextPreview({ instruction: draft.instruction, chapterGoal: draft.chapterGoal })
}

function useVariant(text: string) {
  draft.chapterContent = text
}

const projectChapters = computed(() => store.chapters.filter((c) => c.projectId === store.activeProjectId))

function openVersionCompare() {
  // 找到与当前编辑器内容匹配的章节
  const match = projectChapters.value.find((c) => c.title === draft.chapterTitle && c.content === draft.chapterContent)
  if (match) {
    currentChapterForCompare.value = match
    showVersionCompare.value = true
  } else if (projectChapters.value.length > 0) {
    currentChapterForCompare.value = projectChapters.value[projectChapters.value.length - 1]
    showVersionCompare.value = true
  }
}

async function restoreVersion(content: string) {
  draft.chapterContent = content
  showVersionCompare.value = false
  await saveCurrentChapter(content, 'restore')
}

/** 从零创作：灵感构思 */
async function generateInspiration() {
  if (!aiReady.value) return
  inspirationBusy.value = true
  try {
    await store.generate({
      providerId: draft.providerId,
      model: draft.model,
      instruction: '请生成一个小说题材创意，包括：1)核心题材和世界观 2)主角人设概要 3)故事梗概(200字内) 4)前3章大纲',
      chapterGoal: '生成完整创作灵感包',
      maxTokens: 3000,
      variants: 1,
      chapterType: 'opening'
    })
    if (store.lastGenerate?.variants[0]) {
      draft.chapterContent = store.lastGenerate.variants[0]
    }
  } finally {
    inspirationBusy.value = false
  }
}

/** 从零创作：AI 大纲生成 */
async function generateOutline() {
  if (!aiReady.value) return
  inspirationBusy.value = true
  try {
    await store.generate({
      providerId: draft.providerId,
      model: draft.model,
      instruction: `基于以下灵感，生成详细的结构化大纲（主线/副线/人物线），每章包含：核心事件、爽点/悬念、伏笔埋入点、剧情转折。\n\n灵感：${draft.chapterContent.slice(0, 2000)}`,
      chapterGoal: '生成结构化大纲',
      maxTokens: 4000,
      variants: 1
    })
    if (store.lastGenerate?.variants[0]) {
      draft.chapterContent = store.lastGenerate.variants[0]
    }
  } finally {
    inspirationBusy.value = false
  }
}

/** 打开分步生成模式 */
function openStepGenerator() {
  if (!aiReady.value) {
    connected.value = '请先在"AI接入"页保存 API Key，或选择本地 Ollama/vLLM 模型。'
    return
  }
  genStore.reset()
  showStepGenerator.value = true
}

/** 分步生成完成回调 */
function onStepContentReady(content: string) {
  draft.chapterContent = content
  showStepGenerator.value = false
}

// Initialize provider on mount
if (store.activeProvider) {
  draft.providerId = store.activeProvider.id
  draft.model = store.activeProvider.defaultModel
}
</script>

<template>
  <section class="write-grid">
    <!-- 创作模式切换 -->
    <div class="mode-switch">
      <button :class="{ active: createMode === 'continue' }" @click="createMode = 'continue'">续写模式</button>
      <button :class="{ active: createMode === 'fromzero' }" @click="createMode = 'fromzero'">从零创作</button>
    </div>
    <div class="editor-pane">
      <input v-model="draft.chapterTitle" class="title-input" placeholder="章节标题" />
      <textarea v-model="draft.chapterGoal" class="goal-input" />
      <textarea v-model="draft.chapterContent" class="chapter-editor" placeholder="在这里写作、粘贴或使用右侧生成结果..." />
      <div class="toolbar">
        <button @click="saveCurrentChapter()"><CheckCircle2 />保存章节</button>
        <button @click="store.audit(draft.chapterContent)"><ShieldCheck />一致性校验</button>
        <button class="ghost" @click="loadContextPreview"><FileSearch />上下文预览</button>
        <button class="ghost" @click="openVersionCompare"><History />版本对比</button>
      </div>
    </div>

    <aside class="ai-panel">
      <h2><Sparkles :size="20" />续写控制</h2>
      <p v-if="latestAnalysis" class="hint">已接入预解析：文风锁定与续写启动包会自动进入上下文。</p>
      <p v-else class="hint">建议先在"预解析"页解析导入文本；也可直接手写或普通生成。</p>
      <select v-model="draft.providerId" @change="syncProviderForm">
        <option v-for="provider in store.providers" :key="provider.id" :value="provider.id">{{ provider.name }}</option>
      </select>
      <input v-model="draft.model" placeholder="模型名称" />
      <textarea v-model="draft.instruction" rows="5" />
      <div class="control-row">
        <label>长度 <input v-model.number="draft.maxTokens" type="number" min="128" max="64000" /></label>
        <label>版本 <input v-model.number="draft.variants" type="number" min="1" max="3" /></label>
      </div>

      <!-- 增强控制：高级选项折叠区 -->
      <button class="ghost toggle-advanced" @click="showAdvanced = !showAdvanced">
        <ChevronDown :size="16" :style="{ transform: showAdvanced ? 'rotate(180deg)' : '' }" />
        {{ showAdvanced ? '收起高级控制' : '展开高级控制' }}
      </button>

      <div v-if="showAdvanced" class="advanced-controls">
        <label>章节类型
          <select v-model="draft.chapterType">
            <option value="">默认</option>
            <option value="opening">开篇</option>
            <option value="climax">爽点高潮</option>
            <option value="transition">过渡衔接</option>
            <option value="suspense">悬念收尾</option>
            <option value="custom">自定义</option>
          </select>
        </label>
        <label>情绪基调<input v-model="draft.emotionTone" placeholder="如：紧张、温馨、悲壮、悬疑" /></label>
        <label>叙事视角<input v-model="draft.narrativeView" placeholder="如：第一人称、第三人称全知、有限视角" /></label>
        <label>爽点/反转密度（1-10）<input v-model.number="draft.paceDensity" type="range" min="1" max="10" /></label>
        <label>强制生成指令<textarea v-model="draft.forcedInstructions" rows="2" placeholder="每行一条，AI 必须遵守" /></label>
        <label>禁止生成指令<textarea v-model="draft.forbiddenInstructions" rows="2" placeholder="每行一条，AI 绝不可出现" /></label>
        <label class="check-row"><input v-model="draft.deAiMode" type="checkbox" />去AI味模式</label>
        <label>文风参考样本<textarea v-model="draft.styleSampleText" rows="3" placeholder="粘贴一段你希望模仿的文风样本（最多3000字）" /></label>
      </div>

      <button class="primary" :disabled="store.busy || blockIssues.length > 0 || !aiReady" @click="generate">
        <Sparkles />{{ store.busy ? '生成中...' : '生成多版本' }}
      </button>
      <button class="ghost step-btn" :disabled="store.busy || !aiReady" @click="openStepGenerator">
        <Layers />分步生成
      </button>

      <!-- 从零创作入口 -->
      <div v-if="createMode === 'fromzero'" class="fromzero-actions">
        <button :disabled="inspirationBusy || !aiReady" @click="generateInspiration">
          <Sparkles />生成灵感创意
        </button>
        <button :disabled="inspirationBusy || !aiReady || !draft.chapterContent" @click="generateOutline">
          <Sparkles />生成大纲
        </button>
      </div>
      <p v-if="!aiReady" class="hint">远程模型需要先在"AI接入"页保存 API Key；Ollama/vLLM 可使用本地无 Key 接口。</p>
      <div v-if="store.lastGenerate" class="variants">
        <article v-for="(text, index) in store.lastGenerate.variants" :key="index">
          <strong>版本 {{ index + 1 }}</strong>
          <p>{{ text }}</p>
          <button @click="useVariant(text)">放入编辑器</button>
          <button @click="saveCurrentChapter(text, 'ai')">保存为章节</button>
        </article>
      </div>
      <div v-if="store.contextPreview" class="context-preview">
        <h3>本次上下文预览</h3>
        <strong>锁定人物</strong>
        <p>{{ store.contextPreview.lockedCharacters.map((c) => c.name).join('、') || '暂无' }}</p>
        <strong>锁定世界观</strong>
        <p>{{ store.contextPreview.lockedWorldRules.map((r) => r.title).join('、') || '暂无' }}</p>
        <strong>未回收伏笔</strong>
        <p>{{ store.contextPreview.unresolvedForeshadowing.map((f) => f.title).join('、') || '暂无' }}</p>
        <strong>预解析文风</strong>
        <p>{{ store.contextPreview.stylePrompt || '暂无' }}</p>
        <strong>续写启动包</strong>
        <p>{{ store.contextPreview.starterPack || '暂无' }}</p>
      </div>
    </aside>

    <SyncSuggestion />

    <StepGenerator
      v-if="showStepGenerator"
      :provider-id="draft.providerId"
      :model="draft.model"
      :chapter-goal="draft.chapterGoal"
      :max-tokens="draft.maxTokens"
      :chapter-type="draft.chapterType || undefined"
      :emotion-tone="draft.emotionTone || undefined"
      :narrative-view="draft.narrativeView || undefined"
      :pace-density="draft.paceDensity !== 5 ? draft.paceDensity : undefined"
      :forced-instructions="draft.forcedInstructions.split('\n').map(s => s.trim()).filter(Boolean) || undefined"
      :forbidden-instructions="draft.forbiddenInstructions.split('\n').map(s => s.trim()).filter(Boolean) || undefined"
      :de-ai-mode="draft.deAiMode || undefined"
      :style-sample-text="draft.styleSampleText || undefined"
      @content-ready="onStepContentReady"
      @close="showStepGenerator = false"
    />

    <VersionCompare
      v-if="currentChapterForCompare"
      :chapter="currentChapterForCompare"
      :visible="showVersionCompare"
      @close="showVersionCompare = false"
      @restore="restoreVersion"
    />
  </section>
</template>

<style scoped>
.toggle-advanced {
  width: 100%;
  font-size: 13px;
  justify-content: center;
  transition: background 0.15s;
}
.advanced-controls {
  display: grid;
  gap: 10px;
  padding: 12px;
  background: #f5efe4;
  border: 1px dashed #cbbba5;
  border-radius: 8px;
}
.advanced-controls label {
  display: grid;
  gap: 4px;
  color: #5f554b;
  font-size: 13px;
}
.advanced-controls .check-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.advanced-controls .check-row input {
  width: 16px;
  height: 16px;
}
input[type="range"] {
  padding: 0;
  height: 6px;
  border: none;
  border-radius: 3px;
  background: #d7cbbc;
  appearance: none;
  cursor: pointer;
}
input[type="range"]::-webkit-slider-thumb {
  appearance: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #8f3b2f;
  cursor: pointer;
}
.mode-switch {
  grid-column: 1 / -1;
  display: flex;
  gap: 0;
  margin-bottom: 8px;
}
.mode-switch button {
  flex: 1;
  background: #ebe2d3;
  color: #5f554b;
  border-radius: 0;
  font-size: 13px;
}
.mode-switch button:first-child {
  border-radius: 7px 0 0 7px;
}
.mode-switch button:last-child {
  border-radius: 0 7px 7px 0;
}
.mode-switch button.active {
  background: #8f3b2f;
  color: #fff;
}
.fromzero-actions {
  display: grid;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid #e5d8c6;
}
.step-btn {
  margin-top: 4px;
  border: 2px dashed #cbbba5;
  font-size: 13px;
  justify-content: center;
}
</style>

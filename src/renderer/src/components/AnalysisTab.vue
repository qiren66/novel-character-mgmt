<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  BarChart3,
  CheckCircle2,
  Download,
  FileInput,
  FileSearch,
  Layers,
  Sparkles,
  Wand2
} from 'lucide-vue-next'
import { useWorkspaceStore } from '../stores/workspace'
import type { AnalysisStepKey } from '@shared/types'

const store = useWorkspaceStore()

const draft = reactive({
  analysisChapterId: '',
  providerId: '',
  model: ''
})
const analysisStepEdits = reactive<Record<string, string>>({})

/** 深度解析 */
const deepBusy = ref(false)
const deepResult = ref<Record<string, unknown> | null>(null)

/** 对标拆解 */
const benchmarkBusy = ref(false)
const benchmarkText = ref('')
const benchmarkResult = ref<Record<string, unknown> | null>(null)
const showBenchmark = ref(false)

/** 定向润色 */
const polishBusy = ref(false)
const polishText = ref('')
const polishDimensions = reactive({
  文笔润色: false,
  情绪强化: false,
  节奏提速: false,
  节奏放缓: false,
  对话打磨: false,
  悬念升级: false,
  逻辑补全: false
})
const polishResult = ref('')

/** 工具面板切换 */
const activeTool = ref<'analysis' | 'deep' | 'benchmark' | 'polish'>('analysis')

const projectChapters = computed(() => store.chapters.filter((c) => c.projectId === store.activeProjectId))

function syncProviderForm() {
  const provider = store.providers.find((p) => p.id === draft.providerId)
  if (provider) draft.model = provider.defaultModel
}

const aiReady = computed(() => Boolean(draft.providerId && draft.model))

async function startAnalysis() {
  const chapterId = draft.analysisChapterId || projectChapters.value[0]?.id
  if (!chapterId) return
  if (!draft.providerId || !draft.model) return
  await store.startAnalysis({ chapterId, providerId: draft.providerId, model: draft.model })
}

async function applyStep(reportId: string, step: string) {
  await store.applyAnalysisStep(reportId, step as AnalysisStepKey)
}

async function discardStep(reportId: string, step: string) {
  await store.discardAnalysisStep(reportId, step as AnalysisStepKey)
}

async function saveStep(reportId: string, step: string, fallback: unknown) {
  const key = `${reportId}:${step}`
  const value = analysisStepEdits[key]
  if (!value) return
  try {
    await store.updateAnalysisStep(reportId, step as AnalysisStepKey, JSON.parse(value))
  } catch {
    analysisStepEdits[key] = JSON.stringify(fallback, null, 2)
  }
}

function stepText(reportId: string, step: string, data: unknown): string {
  const key = `${reportId}:${step}`
  if (!(key in analysisStepEdits)) analysisStepEdits[key] = JSON.stringify(data ?? {}, null, 2)
  return analysisStepEdits[key]
}

function setStepText(reportId: string, step: string, value: string) {
  analysisStepEdits[`${reportId}:${step}`] = value
}

/** 深度解析 */
async function runDeepAnalysis() {
  if (!aiReady.value) return
  deepBusy.value = true
  try {
    deepResult.value = await window.novelAPI.analysis.deepAnalysis({
      projectId: store.activeProjectId,
      providerId: draft.providerId,
      model: draft.model
    })
  } finally {
    deepBusy.value = false
  }
}

/** 对标拆解 */
async function runBenchmark() {
  if (!aiReady.value || !benchmarkText.value.trim()) return
  benchmarkBusy.value = true
  try {
    benchmarkResult.value = await window.novelAPI.analysis.benchmark({
      projectId: store.activeProjectId,
      providerId: draft.providerId,
      model: draft.model,
      benchmarkText: benchmarkText.value
    })
  } finally {
    benchmarkBusy.value = false
  }
}

/** 定向润色 */
async function runPolish() {
  if (!aiReady.value || !polishText.value.trim()) return
  const dims = Object.entries(polishDimensions).filter(([, v]) => v).map(([k]) => k)
  if (dims.length === 0) return
  polishBusy.value = true
  try {
    polishResult.value = await window.novelAPI.analysis.polish({
      projectId: store.activeProjectId,
      providerId: draft.providerId,
      model: draft.model,
      text: polishText.value,
      dimensions: dims
    })
  } finally {
    polishBusy.value = false
  }
}

// Initialize provider
if (store.activeProvider) {
  draft.providerId = store.activeProvider.id
  draft.model = store.activeProvider.defaultModel
}
</script>

<template>
  <section class="asset-view">
    <!-- 工具面板导航 -->
    <div class="tool-tabs">
      <button :class="{ active: activeTool === 'analysis' }" @click="activeTool = 'analysis'">
        <FileSearch :size="16" />预解析
      </button>
      <button :class="{ active: activeTool === 'deep' }" @click="activeTool = 'deep'">
        <BarChart3 :size="16" />深度解析
      </button>
      <button :class="{ active: activeTool === 'benchmark' }" @click="activeTool = 'benchmark'">
        <Layers :size="16" />对标拆解
      </button>
      <button :class="{ active: activeTool === 'polish' }" @click="activeTool = 'polish'">
        <Wand2 :size="16" />定向润色
      </button>
    </div>

    <!-- 通用模型选择 -->
    <div class="asset-form analysis-controls">
      <label>AI 模型
        <select v-model="draft.providerId" @change="syncProviderForm">
          <option v-for="provider in store.providers" :key="provider.id" :value="provider.id">{{ provider.name }}</option>
        </select>
      </label>
      <label>模型名<input v-model="draft.model" /></label>
    </div>

    <!-- ===== 预解析面板 ===== -->
    <template v-if="activeTool === 'analysis'">
      <div class="analysis-hero">
        <div>
          <h2><FileSearch :size="22" />已有小说预解析</h2>
          <p>导入或选择一章正文，使用 AI 执行五步解析。结果可编辑，确认后写入资产库。</p>
        </div>
        <div class="toolbar">
          <button @click="store.importFile"><FileInput />导入文本</button>
          <button class="primary" :disabled="store.busy || !projectChapters.length || !aiReady" @click="startAnalysis">
            <Sparkles />{{ store.busy ? '解析中...' : '开始预解析' }}
          </button>
        </div>
      </div>

      <div class="asset-form analysis-controls">
        <label>选择解析文本
          <select v-model="draft.analysisChapterId">
            <option value="">使用最近导入/保存章节</option>
            <option v-for="chapter in projectChapters" :key="chapter.id" :value="chapter.id">{{ chapter.title }}</option>
          </select>
        </label>
      </div>

      <article v-for="report in store.analysisReports" :key="report.id" class="analysis-report">
        <header>
          <div>
            <strong>{{ report.sourceTitle }}</strong>
            <p>{{ report.sourceSummary }}</p>
          </div>
          <span :class="['report-status', report.status]">{{ report.status }}</span>
        </header>
        <section class="analysis-steps">
          <article v-for="step in report.steps" :key="step.key" class="analysis-step">
            <div class="step-head">
              <strong>{{ step.title }}</strong>
              <span :class="['report-status', step.status]">{{ step.status }}</span>
            </div>
            <p v-if="step.error" class="error-text">{{ step.error }}</p>
            <textarea
              :value="stepText(report.id, step.key, step.data)"
              rows="8"
              @input="setStepText(report.id, step.key, ($event.target as HTMLTextAreaElement).value)"
            />
            <div class="toolbar">
              <button @click="saveStep(report.id, step.key, step.data)"><CheckCircle2 />编辑后保存</button>
              <button :disabled="!['done', 'applied'].includes(step.status)" @click="applyStep(report.id, step.key)">
                <Download />保存到资产库
              </button>
              <button class="ghost" @click="discardStep(report.id, step.key)">丢弃</button>
            </div>
          </article>
        </section>
      </article>

      <p v-if="store.analysisReports.length === 0" class="empty">暂无预解析报告。先导入 TXT/DOCX，或保存一章正文后点击"开始预解析"。</p>
    </template>

    <!-- ===== 深度解析面板 ===== -->
    <template v-if="activeTool === 'deep'">
      <div class="analysis-hero">
        <div>
          <h2><BarChart3 :size="22" />深度解析</h2>
          <p>对全本内容进行深度分析，生成人物弧光、爽点分布、诊断报告。</p>
        </div>
        <button class="primary" :disabled="deepBusy || !aiReady" @click="runDeepAnalysis">
          <Sparkles />{{ deepBusy ? '解析中...' : '开始深度解析' }}
        </button>
      </div>

      <div v-if="deepResult" class="deep-result">
        <article class="deep-section">
          <h3>人物弧光分析</h3>
          <pre class="json-display">{{ JSON.stringify((deepResult as Record<string, unknown>).characterArcs, null, 2) }}</pre>
        </article>
        <article class="deep-section">
          <h3>爽点/悬念分布</h3>
          <pre class="json-display">{{ JSON.stringify((deepResult as Record<string, unknown>).paceAnalysis, null, 2) }}</pre>
        </article>
        <article class="deep-section">
          <h3>诊断报告</h3>
          <pre class="json-display">{{ JSON.stringify((deepResult as Record<string, unknown>).diagnosis, null, 2) }}</pre>
        </article>
      </div>
      <p v-else class="empty">点击"开始深度解析"，AI 将分析全本内容生成人物弧光、爽点分布和诊断报告。</p>
    </template>

    <!-- ===== 对标拆解面板 ===== -->
    <template v-if="activeTool === 'benchmark'">
      <div class="analysis-hero">
        <div>
          <h2><Layers :size="22" />对标作品拆解</h2>
          <p>导入对标作品文本，AI 自动拆解大纲结构、节奏规律、人设亮点、爽点设计。</p>
        </div>
      </div>

      <div class="asset-form">
        <label>粘贴对标作品文本
          <textarea v-model="benchmarkText" rows="10" placeholder="粘贴对标作品正文（至少100字）..." />
        </label>
        <button class="primary" :disabled="benchmarkBusy || !aiReady || !benchmarkText.trim()" @click="runBenchmark">
          <Sparkles />{{ benchmarkBusy ? '拆解中...' : '开始拆解' }}
        </button>
      </div>

      <div v-if="benchmarkResult" class="deep-result">
        <article class="deep-section">
          <h3>对标拆解结果</h3>
          <pre class="json-display">{{ JSON.stringify(benchmarkResult, null, 2) }}</pre>
        </article>
      </div>
    </template>

    <!-- ===== 定向润色面板 ===== -->
    <template v-if="activeTool === 'polish'">
      <div class="analysis-hero">
        <div>
          <h2><Wand2 :size="22" />多维度定向润色</h2>
          <p>选择润色维度，AI 按指定方向优化文本。</p>
        </div>
      </div>

      <div class="asset-form">
        <label>待润色文本
          <textarea v-model="polishText" rows="8" placeholder="粘贴需要润色的文本..." />
        </label>
        <div class="dimension-grid">
          <label v-for="(_, dim) in polishDimensions" :key="dim" class="check-row">
            <input v-model="polishDimensions[dim as keyof typeof polishDimensions]" type="checkbox" />
            {{ dim }}
          </label>
        </div>
        <button class="primary" :disabled="polishBusy || !aiReady || !polishText.trim() || !Object.values(polishDimensions).some(Boolean)" @click="runPolish">
          <Sparkles />{{ polishBusy ? '润色中...' : '开始润色' }}
        </button>
      </div>

      <div v-if="polishResult" class="deep-result">
        <article class="deep-section">
          <h3>润色结果</h3>
          <pre class="content-display">{{ polishResult }}</pre>
          <div class="toolbar">
            <button @click="navigator.clipboard.writeText(polishResult)">复制到剪贴板</button>
          </div>
        </article>
      </div>
    </template>
  </section>
</template>

<style scoped>
.tool-tabs {
  display: flex;
  gap: 0;
  margin-bottom: 16px;
  border-bottom: 2px solid #e5d8c6;
}
.tool-tabs button {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 10px 8px;
  background: transparent;
  color: #7a6b5a;
  border-radius: 0;
  border-bottom: 3px solid transparent;
  font-size: 13px;
  font-weight: 500;
  transition: all 0.15s;
}
.tool-tabs button:hover {
  background: #f5efe4;
}
.tool-tabs button.active {
  color: #8f3b2f;
  border-bottom-color: #8f3b2f;
  background: #fff8eb;
}
.deep-result {
  margin-top: 16px;
}
.deep-section {
  margin-bottom: 16px;
  padding: 16px;
  background: #fff;
  border: 1px solid #e5d8c6;
  border-radius: 8px;
}
.deep-section h3 {
  margin: 0 0 10px;
  font-size: 15px;
  color: #3d2f24;
}
.json-display {
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 13px;
  line-height: 1.6;
  max-height: 400px;
  overflow-y: auto;
  background: #f9f5ed;
  padding: 12px;
  border-radius: 6px;
  margin: 0;
}
.content-display {
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 14px;
  line-height: 1.9;
  color: #3d2f24;
  margin: 0;
}
.dimension-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin: 10px 0;
}
.check-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #5f554b;
  cursor: pointer;
}
.check-row input {
  width: 16px;
  height: 16px;
}
</style>

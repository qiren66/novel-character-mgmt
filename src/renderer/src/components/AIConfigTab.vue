<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FlaskConical,
  KeyRound,
  ShieldCheck,
  Trash2
} from 'lucide-vue-next'
import { useWorkspaceStore } from '../stores/workspace'

const store = useWorkspaceStore()

const form = reactive({
  providerId: '',
  name: '',
  baseUrl: '',
  apiKey: '',
  model: '',
  headers: '{}',
  enabled: true
})
const message = ref('')
const activePanel = ref<'config' | 'logs' | 'binding' | 'safety' | 'templates'>('config')

// === 供应商配置 ===
const selectedProvider = computed(() => store.providers.find((p) => p.id === form.providerId))

function syncProviderForm() {
  const provider = selectedProvider.value
  if (!provider) return
  form.name = provider.name
  form.baseUrl = provider.baseUrl
  form.model = provider.defaultModel
  form.headers = provider.headersJson || '{}'
  form.enabled = provider.enabled
  form.apiKey = ''
}

function selectProvider(id: string) {
  form.providerId = id
  syncProviderForm()
}

async function saveProvider(showToast = true) {
  const provider = selectedProvider.value
  if (!provider) return
  try { JSON.parse(form.headers || '{}') } catch { message.value = '附加请求头必须是合法 JSON。'; return }
  await window.novelAPI.entity.upsert('providers', {
    ...provider,
    name: form.name || provider.name,
    baseUrl: form.baseUrl || provider.baseUrl,
    defaultModel: form.model || provider.defaultModel,
    headersJson: form.headers || '{}',
    enabled: form.enabled,
    ...(form.apiKey ? { apiKeyPlain: form.apiKey } : {})
  })
  form.apiKey = ''
  await store.refreshAll()
  if (showToast) message.value = '配置已本地 AES 加密保存。'
}

async function testProvider() {
  await saveProvider(false)
  message.value = '测试中...'
  const result = await window.novelAPI.ai.test({ providerId: form.providerId, model: form.model })
  message.value = result.message
}

// === 调用日志 ===
interface LogEntry {
  id: string
  providerId: string
  model: string
  scene: string
  tokenEstimate: number
  promptSummary: string
  responseSummary: string
  blocked: boolean
  createdAt: string
}

const callLogs = ref<LogEntry[]>([])
const totalTokens = computed(() => callLogs.value.reduce((sum, log) => sum + log.tokenEstimate, 0))

async function loadLogs() {
  callLogs.value = await window.novelAPI.entity.list('callLogs')
  callLogs.value.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
}

async function exportLogs() {
  const json = JSON.stringify(callLogs.value, null, 2)
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `ai-call-logs-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}

// === 安全防护 ===
const safetyConfig = reactive({
  tokenWarningThreshold: 10000,
  confirmBeforeLargeCall: true,
  autoBlockAbnormal: true
})

// === 场景绑定 ===
interface ModelBinding {
  id: string
  scene: string
  providerId: string
  model: string
}

const modelBindings = ref<ModelBinding[]>([])
const scenes = ['续写章节', '人物分析', '世界观提取', '伏笔梳理', '润色优化', '灵感构思']

async function loadBindings() {
  modelBindings.value = await window.novelAPI.entity.list('modelBindings')
}

async function saveBinding(scene: string, providerId: string, model: string) {
  const existing = modelBindings.value.find((b) => b.scene === scene)
  if (existing) {
    await window.novelAPI.entity.upsert('modelBindings', { ...existing, providerId, model })
  } else {
    await window.novelAPI.entity.upsert('modelBindings', { scene, providerId, model })
  }
  await loadBindings()
}

// === 初始化 ===
if (store.activeProvider) {
  form.providerId = store.activeProvider.id
  syncProviderForm()
}

// === 自定义接口模板 ===
interface CustomTemplate {
  id: string
  name: string
  baseUrl: string
  headersJson: string
  bodyTemplate: string
  responsePath: string
  defaultModel: string
}

const templates = ref<CustomTemplate[]>([])
const templateForm = reactive({
  id: '',
  name: '',
  baseUrl: '',
  headersJson: '{}',
  bodyTemplate: '{"model":"{{model}}","messages":[{"role":"user","content":"{{prompt}}"}],"max_tokens":{{maxTokens}},"temperature":{{temperature}}}',
  responsePath: 'choices.0.message.content',
  defaultModel: ''
})

async function loadTemplates() {
  templates.value = await window.novelAPI.entity.list('customTemplates')
}

function editTemplate(t: CustomTemplate) {
  Object.assign(templateForm, t)
}

async function saveTemplate() {
  try { JSON.parse(templateForm.headersJson || '{}') } catch { message.value = '附加请求头必须是合法 JSON。'; return }
  try { JSON.parse(templateForm.bodyTemplate.replace(/\{\{[^}]+\}\}/g, '"placeholder"')) } catch { message.value = '请求体模板必须是合法 JSON（占位符用 {{key}} 格式）。'; return }
  await window.novelAPI.entity.upsert('customTemplates', { ...templateForm })
  message.value = '自定义模板已保存。'
  await loadTemplates()
  resetTemplateForm()
}

function resetTemplateForm() {
  Object.assign(templateForm, {
    id: '', name: '', baseUrl: '', headersJson: '{}',
    bodyTemplate: '{"model":"{{model}}","messages":[{"role":"user","content":"{{prompt}}"}],"max_tokens":{{maxTokens}},"temperature":{{temperature}}}',
    responsePath: 'choices.0.message.content', defaultModel: ''
  })
}

/** 从模板创建 Provider */
async function createProviderFromTemplate(t: CustomTemplate) {
  await window.novelAPI.entity.upsert('providers', {
    name: t.name,
    type: 'custom',
    baseUrl: t.baseUrl,
    defaultModel: t.defaultModel,
    headersJson: t.headersJson,
    bodyTemplate: t.bodyTemplate,
    responsePath: t.responsePath,
    enabled: true
  })
  await store.refreshAll()
  message.value = `已从模板"${t.name}"创建供应商配置。`
}

onMounted(async () => {
  await loadLogs()
  await loadBindings()
  await loadTemplates()
})
</script>

<template>
  <section class="asset-view">
    <!-- 面板切换 -->
    <div class="panel-tabs">
      <button :class="{ active: activePanel === 'config' }" @click="activePanel = 'config'">供应商配置</button>
      <button :class="{ active: activePanel === 'logs' }" @click="activePanel = 'logs'; loadLogs()">调用日志</button>
      <button :class="{ active: activePanel === 'binding' }" @click="activePanel = 'binding'">场景绑定</button>
      <button :class="{ active: activePanel === 'safety' }" @click="activePanel = 'safety'">安全防护</button>
      <button :class="{ active: activePanel === 'templates' }" @click="activePanel = 'templates'">自定义模板</button>
    </div>

    <!-- 供应商配置 -->
    <div v-if="activePanel === 'config'" class="settings-layout">
      <div class="provider-list">
        <button
          v-for="provider in store.providers"
          :key="provider.id"
          class="provider-chip"
          :class="{ active: provider.id === form.providerId }"
          @click="selectProvider(provider.id)"
        >
          <span>{{ provider.name }}</span>
          <small>{{ provider.type }} · {{ provider.apiKeyCipher || ['ollama', 'vllm'].includes(provider.type) ? '可测试' : '需保存Key' }}</small>
        </button>
      </div>
      <div class="asset-form provider-form">
        <h2><KeyRound :size="20" />AI 接入配置</h2>
        <label>供应商模板
          <select v-model="form.providerId" @change="syncProviderForm">
            <option v-for="provider in store.providers" :key="provider.id" :value="provider.id">{{ provider.name }}</option>
          </select>
        </label>
        <label>显示名称<input v-model="form.name" placeholder="例如：我的 OpenAI 代理" /></label>
        <label>接口地址<input v-model="form.baseUrl" placeholder="https://api.example.com/v1" /></label>
        <label>默认模型<input v-model="form.model" placeholder="例如：gpt-4o-mini / qwen-plus / llama3.1" /></label>
        <label>API Key<input v-model="form.apiKey" type="password" placeholder="仅本地 AES 加密保存；留空则保留原 Key" /></label>
        <label>附加请求头 JSON<textarea v-model="form.headers" rows="4" placeholder='{"x-custom-header":"value"}' /></label>
        <label class="check-row"><input v-model="form.enabled" type="checkbox" />启用该模型入口</label>
        <div class="toolbar">
          <button @click="saveProvider(true)"><CheckCircle2 />保存配置</button>
          <button @click="testProvider"><FlaskConical />保存并测试</button>
        </div>
        <p class="hint">{{ message || 'API Key 不会上传或中转；AI 请求由本机直连所填接口。' }}</p>
      </div>
    </div>

    <!-- 调用日志 -->
    <div v-if="activePanel === 'logs'" class="logs-panel">
      <div class="logs-header">
        <h2>调用日志</h2>
        <div class="toolbar">
          <button @click="loadLogs">刷新</button>
          <button @click="exportLogs"><Download />导出日志</button>
        </div>
      </div>
      <div class="logs-stats">
        <dl>
          <dt>总调用次数</dt><dd>{{ callLogs.length }}</dd>
          <dt>总 token 消耗</dt><dd>{{ totalTokens.toLocaleString() }}</dd>
          <dt>被拦截次数</dt><dd>{{ callLogs.filter((l) => l.blocked).length }}</dd>
        </dl>
      </div>
      <div class="logs-list">
        <article v-for="log in callLogs.slice(0, 50)" :key="log.id" class="log-item" :class="{ blocked: log.blocked }">
          <div class="log-main">
            <strong>{{ log.scene }}</strong>
            <span>{{ log.model }}</span>
            <span v-if="log.blocked" class="log-blocked">已拦截</span>
          </div>
          <div class="log-detail">
            <span>Token: {{ log.tokenEstimate }}</span>
            <span>{{ log.createdAt ? new Date(log.createdAt).toLocaleString('zh-CN') : '' }}</span>
          </div>
        </article>
        <p v-if="callLogs.length === 0" class="empty">暂无调用记录。</p>
      </div>
    </div>

    <!-- 场景绑定 -->
    <div v-if="activePanel === 'binding'" class="binding-panel">
      <h2>多模型场景绑定</h2>
      <p class="hint">为不同创作场景指定不同的 AI 模型，生成时自动选择对应供应商。</p>
      <article v-for="scene in scenes" :key="scene" class="binding-item">
        <strong>{{ scene }}</strong>
        <select @change="($event) => { const target = $event.target as HTMLSelectElement; saveBinding(scene, target.value, store.providers.find(p => p.id === target.value)?.defaultModel || '') }">
          <option value="">默认（手动选择）</option>
          <option v-for="provider in store.providers" :key="provider.id" :value="provider.id"
            :selected="modelBindings.find((b) => b.scene === scene)?.providerId === provider.id">
            {{ provider.name }} · {{ provider.defaultModel }}
          </option>
        </select>
      </article>
    </div>

    <!-- 安全防护 -->
    <div v-if="activePanel === 'safety'" class="safety-panel">
      <h2><ShieldCheck :size="20" />安全防护</h2>
      <article class="safety-item">
        <label>Token 消耗预警阈值
          <input v-model.number="safetyConfig.tokenWarningThreshold" type="number" min="1000" max="100000" />
        </label>
        <p class="hint">单次请求 token 估算超过此值时弹出警告。</p>
      </article>
      <article class="safety-item">
        <label class="check-row"><input v-model="safetyConfig.confirmBeforeLargeCall" type="checkbox" />大额调用二次确认</label>
        <p class="hint">开启后，每次大额 token 请求需要手动确认。</p>
      </article>
      <article class="safety-item">
        <label class="check-row"><input v-model="safetyConfig.autoBlockAbnormal" type="checkbox" />异常调用自动拦截</label>
        <p class="hint">自动拦截频率异常、内容异常的 AI 请求。</p>
      </article>
      <article class="safety-item">
        <h3>一键禁用/删除 Key</h3>
        <div v-for="provider in store.providers.filter(p => p.apiKeyCipher)" :key="provider.id" class="key-action">
          <span>{{ provider.name }}</span>
          <button class="danger-button" @click="window.novelAPI.entity.upsert('providers', { ...provider, enabled: false, apiKeyCipher: '' }).then(() => store.refreshAll())">
            <Trash2 :size="14" />删除 Key
          </button>
        </div>
      </article>
    </div>

    <!-- 自定义接口模板 -->
    <div v-if="activePanel === 'templates'" class="templates-panel">
      <h2>自定义接口模板</h2>
      <p class="hint">保存自定义接口的请求体格式映射，一键创建供应商配置。支持 OpenAI 标准格式和非标准格式。</p>

      <div class="template-list">
        <article v-for="t in templates" :key="t.id" class="template-item">
          <div class="template-head">
            <strong>{{ t.name }}</strong>
            <span class="template-url">{{ t.baseUrl }}</span>
          </div>
          <p class="template-detail">模型: {{ t.defaultModel }} · 响应路径: {{ t.responsePath }}</p>
          <div class="toolbar">
            <button @click="editTemplate(t)">编辑</button>
            <button class="primary" @click="createProviderFromTemplate(t)">创建供应商</button>
          </div>
        </article>
        <p v-if="templates.length === 0" class="empty">暂无自定义模板，请在下方创建。</p>
      </div>

      <div class="asset-form template-form">
        <h3>{{ templateForm.id ? '编辑模板' : '新建模板' }}</h3>
        <label>模板名称<input v-model="templateForm.name" placeholder="例如：我的自部署模型" /></label>
        <label>接口地址<input v-model="templateForm.baseUrl" placeholder="https://api.example.com/v1/chat/completions" /></label>
        <label>默认模型<input v-model="templateForm.defaultModel" placeholder="模型名称" /></label>
        <label>附加请求头 JSON<textarea v-model="templateForm.headersJson" rows="3" placeholder='{"Authorization":"Bearer {{apiKey}}"}' /></label>
        <label>请求体模板<textarea v-model="templateForm.bodyTemplate" rows="5" /></label>
        <p class="hint">占位符：{{prompt}} {{model}} {{maxTokens}} {{temperature}}</p>
        <label>响应路径<input v-model="templateForm.responsePath" placeholder="choices.0.message.content" /></label>
        <div class="toolbar">
          <button @click="saveTemplate"><CheckCircle2 />保存模板</button>
          <button class="ghost" @click="resetTemplateForm">新建</button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.panel-tabs {
  display: flex;
  gap: 0;
  margin-bottom: 16px;
  border-bottom: 2px solid #d3c5b2;
}
.panel-tabs button {
  background: transparent;
  color: #5f554b;
  border-radius: 7px 7px 0 0;
  font-size: 13px;
  border-bottom: 2px solid transparent;
  margin-bottom: -2px;
}
.panel-tabs button.active {
  color: #8f3b2f;
  border-bottom-color: #8f3b2f;
  font-weight: 600;
}
.logs-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
}
.logs-header h2 {
  margin: 0;
  font-size: 18px;
}
.logs-stats dl {
  display: grid;
  grid-template-columns: repeat(3, auto);
  gap: 10px 24px;
  background: #fffaf1;
  border: 1px solid #dccfbd;
  border-radius: 8px;
  padding: 14px;
  margin-bottom: 14px;
}
.logs-stats dt {
  color: #6e6256;
  font-size: 13px;
}
.logs-stats dd {
  margin: 0;
  font-weight: 700;
}
.log-item {
  padding: 10px 12px;
  border: 1px solid #dccfbd;
  border-radius: 6px;
  margin-bottom: 6px;
  background: #fffaf1;
}
.log-item.blocked {
  border-color: #ba3d2f;
  background: #fff5f5;
}
.log-main {
  display: flex;
  gap: 10px;
  align-items: center;
}
.log-blocked {
  background: #f3d2ca;
  color: #9a2f26;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 11px;
}
.log-detail {
  display: flex;
  gap: 16px;
  margin-top: 4px;
  font-size: 12px;
  color: #6e6256;
}
.binding-panel h2,
.safety-panel h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 14px;
  font-size: 18px;
}
.binding-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  padding: 10px 0;
  border-bottom: 1px solid #e5d8c6;
}
.binding-item select {
  max-width: 300px;
}
.safety-item {
  padding: 12px 0;
  border-bottom: 1px solid #e5d8c6;
}
.safety-item h3 {
  margin: 0 0 8px;
  font-size: 15px;
}
.check-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.check-row input[type="checkbox"] {
  width: 16px;
  height: 16px;
}
.key-action {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 0;
}
.templates-panel h2 {
  margin: 0 0 14px;
  font-size: 18px;
}
.template-list {
  margin-bottom: 16px;
}
.template-item {
  padding: 12px;
  border: 1px solid #dccfbd;
  border-radius: 8px;
  margin-bottom: 8px;
  background: #fffaf1;
}
.template-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
}
.template-url {
  font-size: 12px;
  color: #7a6b5a;
}
.template-detail {
  font-size: 12px;
  color: #9a8b7a;
  margin: 4px 0 8px;
}
.template-form {
  border-top: 2px solid #e5d8c6;
  padding-top: 16px;
}
.template-form h3 {
  margin: 0 0 10px;
  font-size: 16px;
  color: #3d2f24;
}
</style>

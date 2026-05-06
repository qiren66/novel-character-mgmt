<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { CheckCircle2, Sparkles, X } from 'lucide-vue-next'
import { useWorkspaceStore } from '../stores/workspace'

const store = useWorkspaceStore()

interface Suggestion {
  id: string
  type: string
  description: string
  data: Record<string, unknown>
  status: string
}

const suggestions = ref<Suggestion[]>([])
const loading = ref(false)

async function loadSuggestions() {
  suggestions.value = await window.novelAPI.sync.pending(store.activeProjectId)
}

async function applySuggestion(id: string) {
  await window.novelAPI.sync.apply(id)
  await loadSuggestions()
}

async function dismissSuggestion(id: string) {
  await window.novelAPI.sync.dismiss(id)
  await loadSuggestions()
}

async function analyzeCurrentChapter() {
  loading.value = true
  try {
    const chapters = store.chapters.filter((c) => c.projectId === store.activeProjectId)
    const latest = chapters[chapters.length - 1]
    if (!latest) return
    const provider = store.activeProvider
    if (!provider) return
    suggestions.value = await window.novelAPI.sync.analyze({
      projectId: store.activeProjectId,
      content: latest.content,
      providerId: provider.id,
      model: provider.defaultModel
    })
  } finally {
    loading.value = false
  }
}

onMounted(loadSuggestions)

defineExpose({ loadSuggestions, analyzeCurrentChapter })
</script>

<template>
  <div v-if="suggestions.length > 0" class="sync-suggestions">
    <h3><Sparkles :size="16" /> 内容同步建议</h3>
    <p class="hint">AI 检测到以下内容可能与创作资产库相关，请确认是否更新：</p>
    <article v-for="suggestion in suggestions" :key="suggestion.id" class="suggestion-item">
      <div>
        <strong>{{ suggestion.description }}</strong>
        <span class="suggestion-type">{{ suggestion.type }}</span>
      </div>
      <div class="suggestion-actions">
        <button @click="applySuggestion(suggestion.id)"><CheckCircle2 :size="14" />确认</button>
        <button class="ghost" @click="dismissSuggestion(suggestion.id)"><X :size="14" />忽略</button>
      </div>
    </article>
  </div>
</template>

<style scoped>
.sync-suggestions {
  background: #f5efe4;
  border: 1px solid #cbbba5;
  border-radius: 8px;
  padding: 14px;
  margin-top: 12px;
}
.sync-suggestions h3 {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 6px;
  font-size: 15px;
}
.suggestion-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 8px 0;
  border-bottom: 1px solid #e5d8c6;
}
.suggestion-item:last-child {
  border-bottom: none;
}
.suggestion-type {
  display: inline-block;
  margin-left: 6px;
  background: #efe0c8;
  color: #755233;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 11px;
}
.suggestion-actions {
  display: flex;
  gap: 6px;
}
.suggestion-actions button {
  font-size: 12px;
  min-height: 28px;
}
</style>

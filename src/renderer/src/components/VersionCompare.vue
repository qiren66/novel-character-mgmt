<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CheckCircle2, ChevronLeft, X } from 'lucide-vue-next'
import DiffMatchPatch from 'diff-match-patch'
import type { Chapter } from '@shared/types'

const props = defineProps<{
  chapter: Chapter
  visible: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'restore', content: string): void
}>()

const selectedVersionIndex = ref(-1) // -1 = current, 0+ = history versions
const dmp = new DiffMatchPatch()

const allVersions = computed(() => {
  const current = { at: new Date().toISOString(), content: props.chapter.content, source: 'current' }
  return [current, ...props.chapter.versions]
})

const diffHtml = computed(() => {
  if (selectedVersionIndex.value < 0 || selectedVersionIndex.value >= allVersions.value.length) return ''
  const selected = allVersions.value[selectedVersionIndex.value]
  const current = props.chapter.content
  const diffs = dmp.diff_main(selected.content, current)
  dmp.diff_cleanupSemantic(diffs)
  return diffs.map(([op, text]) => {
    const escaped = text.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>')
    if (op === 0) return `<span class="diff-equal">${escaped}</span>`
    if (op === 1) return `<span class="diff-add">${escaped}</span>`
    return `<span class="diff-del">${escaped}</span>`
  }).join('')
})

function restoreVersion(index: number) {
  const version = allVersions.value[index]
  if (version && window.confirm('确认回退到此版本？当前内容会保留在历史版本中。')) {
    emit('restore', version.content)
  }
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('zh-CN')
  } catch {
    return iso
  }
}
</script>

<template>
  <div v-if="visible" class="version-compare-overlay">
    <div class="version-compare-panel">
      <header>
        <h2>版本对比 — {{ chapter.title }}</h2>
        <button class="ghost" @click="emit('close')"><X :size="18" /></button>
      </header>

      <div class="version-sidebar">
        <button :class="{ active: selectedVersionIndex === -1 }" @click="selectedVersionIndex = -1">
          <strong>当前版本</strong>
        </button>
        <button
          v-for="(version, index) in chapter.versions"
          :key="index"
          :class="{ active: selectedVersionIndex === index }"
          @click="selectedVersionIndex = index"
        >
          <span>{{ formatDate(version.at) }}</span>
          <small>{{ version.source }}</small>
        </button>
      </div>

      <div class="version-content">
        <div v-if="selectedVersionIndex >= 0" class="diff-view" v-html="diffHtml" />
        <div v-else class="current-content">
          <pre>{{ chapter.content }}</pre>
        </div>
      </div>

      <footer v-if="selectedVersionIndex >= 0" class="toolbar">
        <button @click="restoreVersion(selectedVersionIndex)"><CheckCircle2 />回退到此版本</button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.version-compare-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  display: grid;
  place-items: center;
  z-index: 100;
}
.version-compare-panel {
  background: #f4f0e7;
  border-radius: 12px;
  width: 90vw;
  max-width: 1000px;
  max-height: 80vh;
  display: grid;
  grid-template-columns: 220px 1fr;
  grid-template-rows: auto 1fr auto;
  overflow: hidden;
}
.version-compare-panel header {
  grid-column: 1 / -1;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid #d3c5b2;
}
.version-compare-panel header h2 {
  margin: 0;
  font-size: 18px;
}
.version-sidebar {
  padding: 12px;
  overflow: auto;
  display: grid;
  gap: 6px;
  align-content: start;
  border-right: 1px solid #d3c5b2;
}
.version-sidebar button {
  text-align: left;
  background: #fffaf1;
  border: 1px solid #dccfbd;
  font-size: 13px;
  flex-direction: column;
  align-items: flex-start;
}
.version-sidebar button.active {
  border-color: #8f3b2f;
  box-shadow: inset 3px 0 0 #8f3b2f;
}
.version-sidebar small {
  color: #6e6256;
}
.version-content {
  padding: 16px;
  overflow: auto;
}
.current-content pre,
.diff-view {
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}
.diff-add {
  background: #d4edda;
  color: #155724;
}
.diff-del {
  background: #f8d7da;
  color: #721c24;
  text-decoration: line-through;
}
.version-compare-panel footer {
  grid-column: 1 / -1;
  padding: 12px 20px;
  border-top: 1px solid #d3c5b2;
}
</style>

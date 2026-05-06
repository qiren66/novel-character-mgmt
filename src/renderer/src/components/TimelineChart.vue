<script setup lang="ts">
import { computed, ref } from 'vue'
import { AlertTriangle, ChevronDown, ChevronRight } from 'lucide-vue-next'
import type { OutlineNode } from '@shared/types'

const props = defineProps<{
  nodes: OutlineNode[]
}>()

const emit = defineEmits<{
  (e: 'select', node: OutlineNode): void
}>()

const collapsed = ref(false)

const lineColors: Record<string, { bg: string; border: string; text: string }> = {
  main: { bg: '#fff5f3', border: '#8f3b2f', text: '#8f3b2f' },
  side: { bg: '#f0f6fc', border: '#2d6f9f', text: '#2d6f9f' },
  character: { bg: '#edf7f3', border: '#1d6d56', text: '#1d6d56' }
}

const lineLabels: Record<string, string> = { main: '主线', side: '副线', character: '人物线' }

/** 按 chapterNo 分组 */
const grouped = computed(() => {
  const maxChapter = Math.max(...props.nodes.map((n) => n.chapterNo), 0)
  const groups: { chapterNo: number; nodes: OutlineNode[] }[] = []
  for (let i = 1; i <= maxChapter; i++) {
    const chapterNodes = props.nodes.filter((n) => n.chapterNo === i)
    if (chapterNodes.length > 0) {
      groups.push({ chapterNo: i, nodes: chapterNodes })
    }
  }
  return groups
})

/** 检测时间矛盾：同一 chapterNo 出现冲突内容 */
const timelineConflicts = computed(() => {
  const conflicts: { chapterNo: number; nodes: OutlineNode[]; reason: string }[] = []
  for (const group of grouped.value) {
    if (group.nodes.length > 2) {
      conflicts.push({
        chapterNo: group.chapterNo,
        nodes: group.nodes,
        reason: `第${group.chapterNo}章存在${group.nodes.length}个节点，可能存在时间线冲突`
      })
    }
    // 检测同一章节的 hook 和 twist 是否矛盾
    const hooks = group.nodes.map((n) => n.hook).filter(Boolean)
    const twists = group.nodes.map((n) => n.twist).filter(Boolean)
    if (hooks.length > 1 || twists.length > 1) {
      const existing = conflicts.find((c) => c.chapterNo === group.chapterNo)
      if (!existing) {
        conflicts.push({
          chapterNo: group.chapterNo,
          nodes: group.nodes,
          reason: `第${group.chapterNo}章多个节点有爽点/转折设定，需确认一致性`
        })
      }
    }
  }
  return conflicts
})

const conflictChapterNos = computed(() => new Set(timelineConflicts.value.map((c) => c.chapterNo)))
</script>

<template>
  <div class="timeline-chart">
    <div class="timeline-header" @click="collapsed = !collapsed">
      <component :is="collapsed ? ChevronRight : ChevronDown" :size="16" />
      <h3>剧情时间轴</h3>
      <span v-if="timelineConflicts.length" class="conflict-badge">
        <AlertTriangle :size="12" />{{ timelineConflicts.length }} 个时间矛盾
      </span>
    </div>

    <div v-if="!collapsed" class="timeline-body">
      <!-- 线路图例 -->
      <div class="legend">
        <span v-for="(style, key) in lineColors" :key="key" class="legend-item" :style="{ color: style.text }">
          <span class="legend-dot" :style="{ background: style.border }" />
          {{ lineLabels[key] }}
        </span>
      </div>

      <!-- 时间轴网格 -->
      <div class="timeline-grid">
        <div
          v-for="group in grouped"
          :key="group.chapterNo"
          class="timeline-column"
          :class="{ 'has-conflict': conflictChapterNos.has(group.chapterNo) }"
        >
          <div class="chapter-marker">
            第{{ group.chapterNo }}章
            <AlertTriangle v-if="conflictChapterNos.has(group.chapterNo)" :size="12" class="warn-icon" />
          </div>
          <div class="chapter-nodes">
            <div
              v-for="node in group.nodes"
              :key="node.id"
              class="node-card"
              :style="{
                borderColor: lineColors[node.lineType]?.border || '#8f3b2f',
                background: lineColors[node.lineType]?.bg || '#fff5f3'
              }"
              @click="emit('select', node)"
            >
              <span class="node-type" :style="{ color: lineColors[node.lineType]?.text }">
                {{ lineLabels[node.lineType] || node.lineType }}
              </span>
              <strong class="node-title">{{ node.title }}</strong>
              <p v-if="node.hook" class="node-hook">⚡ {{ node.hook }}</p>
              <p v-if="node.twist" class="node-twist">🔄 {{ node.twist }}</p>
            </div>
          </div>
        </div>
      </div>

      <!-- 冲突列表 -->
      <div v-if="timelineConflicts.length" class="conflict-list">
        <h4><AlertTriangle :size="14" />时间线矛盾</h4>
        <div v-for="conflict in timelineConflicts" :key="conflict.chapterNo" class="conflict-item">
          <strong>第{{ conflict.chapterNo }}章</strong>
          <p>{{ conflict.reason }}</p>
        </div>
      </div>

      <p v-if="grouped.length === 0" class="empty-hint">暂无大纲节点，请先添加剧情节点。</p>
    </div>
  </div>
</template>

<style scoped>
.timeline-chart {
  border: 1px solid #e5d8c6;
  border-radius: 8px;
  overflow: hidden;
  margin-bottom: 12px;
}
.timeline-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  background: #f5efe4;
  cursor: pointer;
  user-select: none;
}
.timeline-header h3 {
  margin: 0;
  font-size: 14px;
  color: #3d2f24;
}
.conflict-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  font-size: 12px;
  color: #c0392b;
  background: #fde8e8;
  padding: 2px 8px;
  border-radius: 999px;
}
.timeline-body {
  padding: 14px;
}
.legend {
  display: flex;
  gap: 16px;
  margin-bottom: 12px;
}
.legend-item {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
}
.legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.timeline-grid {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 8px;
}
.timeline-column {
  flex-shrink: 0;
  min-width: 140px;
  border-top: 3px solid #e5d8c6;
  padding-top: 8px;
}
.timeline-column.has-conflict {
  border-top-color: #c0392b;
}
.chapter-marker {
  font-size: 13px;
  font-weight: 700;
  color: #5f554b;
  margin-bottom: 6px;
  display: flex;
  align-items: center;
  gap: 4px;
}
.warn-icon {
  color: #c0392b;
}
.chapter-nodes {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.node-card {
  padding: 8px 10px;
  border-radius: 6px;
  border: 1px solid;
  cursor: pointer;
  transition: transform 0.15s, box-shadow 0.15s;
}
.node-card:hover {
  transform: translateY(-1px);
  box-shadow: 0 2px 6px rgba(0,0,0,0.08);
}
.node-type {
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}
.node-title {
  display: block;
  font-size: 13px;
  margin: 2px 0;
  color: #3d2f24;
}
.node-hook,
.node-twist {
  font-size: 11px;
  color: #7a6b5a;
  margin: 2px 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.conflict-list {
  margin-top: 12px;
  border-top: 1px dashed #e5d8c6;
  padding-top: 10px;
}
.conflict-list h4 {
  font-size: 13px;
  color: #c0392b;
  margin: 0 0 6px;
  display: flex;
  align-items: center;
  gap: 4px;
}
.conflict-item {
  padding: 6px 10px;
  background: #fef2f2;
  border-radius: 6px;
  margin-bottom: 4px;
}
.conflict-item strong {
  font-size: 12px;
  color: #9a2020;
}
.conflict-item p {
  margin: 2px 0 0;
  font-size: 12px;
  color: #7a5a5a;
}
.empty-hint {
  text-align: center;
  color: #9a8b7a;
  font-size: 13px;
  padding: 20px 0;
}
</style>

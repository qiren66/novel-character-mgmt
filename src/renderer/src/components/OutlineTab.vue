<script setup lang="ts">
import { computed, reactive } from 'vue'
import { CheckCircle2, GripVertical, Plus, Trash2 } from 'lucide-vue-next'
import draggable from 'vuedraggable'
import { useWorkspaceStore } from '../stores/workspace'
import TimelineChart from './TimelineChart.vue'
import type { OutlineNode } from '@shared/types'

const store = useWorkspaceStore()

const quickAdd = reactive({ title: '' })
const form = reactive({
  id: '',
  lineType: 'main' as 'main' | 'side' | 'character',
  chapterNo: 1,
  title: '',
  goal: '',
  hook: '',
  twist: '',
  sortOrder: 1
})
const editingId = reactive({ value: '' })

const projectOutline = computed(() =>
  store.outlineNodes
    .filter((o) => o.projectId === store.activeProjectId)
    .sort((a, b) => a.sortOrder - b.sortOrder)
)

/** 按线路分组的拖拽列表 */
const mainLineNodes = computed(() => projectOutline.value.filter((o) => o.lineType === 'main'))
const sideLineNodes = computed(() => projectOutline.value.filter((o) => o.lineType === 'side'))
const characterLineNodes = computed(() => projectOutline.value.filter((o) => o.lineType === 'character'))

const lineColorMap: Record<string, string> = { main: '#8f3b2f', side: '#2d6f9f', character: '#1d6d56' }

function resetForm() {
  Object.assign(form, { id: '', lineType: 'main' as const, chapterNo: projectOutline.value.length + 1, title: '', goal: '', hook: '', twist: '', sortOrder: projectOutline.value.length + 1 })
  editingId.value = ''
}

function editOutline(node: OutlineNode) {
  Object.assign(form, node)
  editingId.value = node.id
}

async function addOutline() {
  resetForm()
  form.title = quickAdd.title || '新剧情节点'
  form.goal = '承接上一章冲突，推进主角目标，并埋下一个可回收伏笔。'
  await saveOutline()
  quickAdd.title = ''
}

async function saveOutline() {
  const saved = await store.save('outlineNodes', { ...form, title: form.title || '未命名剧情节点' })
  editOutline(saved)
}

async function removeOutline(id: string) {
  if (!window.confirm('确认删除这条资产？原始预解析报告不会被删除。')) return
  await store.remove('outlineNodes', id)
}

async function onDragEnd() {
  // 拖拽后更新 sortOrder
  let order = 1
  for (const node of projectOutline.value) {
    if (node.sortOrder !== order) {
      await store.save('outlineNodes', { ...node, sortOrder: order })
    }
    order++
  }
}
</script>

<template>
  <section class="asset-view">
    <div class="asset-workbench">
      <div class="asset-list">
        <div class="asset-form inline">
          <input v-model="quickAdd.title" placeholder="剧情节点" />
          <button @click="addOutline"><Plus />添加节点</button>
        </div>

        <!-- 可视化时间轴 -->
        <TimelineChart :nodes="projectOutline" @select="editOutline" />

        <!-- 拖拽排序列表 -->
        <draggable
          :list="mainLineNodes"
          item-key="id"
          handle=".drag-handle"
          @end="onDragEnd"
        >
          <template #item="{ element: node }">
            <article
              class="asset-item selectable"
              :class="{ active: editingId.value === node.id }"
              @click="editOutline(node)"
            >
              <div>
                <span class="drag-handle"><GripVertical :size="16" /></span>
                <strong>第{{ node.chapterNo }}章 {{ node.title }}</strong>
                <span class="line-tag" :style="{ background: lineColorMap.main }">{{ node.lineType }}</span>
              </div>
              <p>{{ node.goal }}</p>
            </article>
          </template>
        </draggable>

        <div v-if="sideLineNodes.length > 0" class="line-section">
          <h3 class="line-label" :style="{ color: lineColorMap.side }">副线</h3>
          <article
            v-for="node in sideLineNodes"
            :key="node.id"
            class="asset-item selectable"
            :class="{ active: editingId.value === node.id }"
            @click="editOutline(node)"
          >
            <div><strong>{{ node.title }}</strong><span class="line-tag" :style="{ background: lineColorMap.side }">副线</span></div>
            <p>{{ node.goal }}</p>
          </article>
        </div>

        <div v-if="characterLineNodes.length > 0" class="line-section">
          <h3 class="line-label" :style="{ color: lineColorMap.character }">人物线</h3>
          <article
            v-for="node in characterLineNodes"
            :key="node.id"
            class="asset-item selectable"
            :class="{ active: editingId.value === node.id }"
            @click="editOutline(node)"
          >
            <div><strong>{{ node.title }}</strong><span class="line-tag" :style="{ background: lineColorMap.character }">人物线</span></div>
            <p>{{ node.goal }}</p>
          </article>
        </div>
      </div>

      <div class="asset-form editor-form">
        <h2>大纲节点</h2>
        <label>线路
          <select v-model="form.lineType">
            <option value="main">主线</option>
            <option value="side">副线</option>
            <option value="character">人物线</option>
          </select>
        </label>
        <label>章节号<input v-model.number="form.chapterNo" type="number" /></label>
        <label>排序<input v-model.number="form.sortOrder" type="number" /></label>
        <label>标题<input v-model="form.title" /></label>
        <label>章节目标<textarea v-model="form.goal" rows="4" /></label>
        <label>爽点/悬念<textarea v-model="form.hook" rows="3" /></label>
        <label>剧情转折<textarea v-model="form.twist" rows="3" /></label>
        <div class="toolbar">
          <button @click="saveOutline"><CheckCircle2 />保存</button>
          <button class="ghost" @click="resetForm">新建节点</button>
          <button v-if="form.id" class="danger-button" @click="removeOutline(form.id)"><Trash2 />删除</button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.drag-handle {
  cursor: grab;
  color: #b0a594;
  display: inline-flex;
  margin-right: 4px;
}
.drag-handle:active {
  cursor: grabbing;
}
.line-tag {
  display: inline-block;
  color: #fff;
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 999px;
}
.line-section {
  margin-top: 10px;
}
.line-label {
  margin: 0 0 6px;
  font-size: 14px;
}
</style>

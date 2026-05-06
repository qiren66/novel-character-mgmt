<script setup lang="ts">
import { computed, reactive } from 'vue'
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from 'lucide-vue-next'
import { useWorkspaceStore } from '../stores/workspace'

const store = useWorkspaceStore()

const quickAdd = reactive({ title: '' })
const form = reactive({
  id: '',
  title: '',
  plantedChapter: '',
  setupNotes: '',
  plannedRevealChapter: '',
  status: 'planned' as 'planned' | 'planted' | 'revealed' | 'archived'
})
const editingId = reactive({ value: '' })

const projectClues = computed(() => store.foreshadowing.filter((f) => f.projectId === store.activeProjectId))
const projectChapters = computed(() => store.chapters.filter((c) => c.projectId === store.activeProjectId))

/** 检测当前章节是否有待回收伏笔提醒 */
const foreshadowReminders = computed(() => {
  const latestChapterNo = projectChapters.value.length > 0
    ? Math.max(...projectChapters.value.map((c) => c.chapterNo))
    : 0
  return projectClues.value.filter((clue) => {
    if (clue.status === 'revealed' || clue.status === 'archived') return false
    const revealNo = parseInt(String(clue.plannedRevealChapter).replace(/[^0-9]/g, ''), 10)
    return revealNo > 0 && revealNo <= latestChapterNo
  })
})

function resetForm() {
  Object.assign(form, { id: '', title: '', plantedChapter: '', setupNotes: '', plannedRevealChapter: '', status: 'planned' as const })
  editingId.value = ''
}

function editClue(clue: (typeof projectClues.value)[number]) {
  Object.assign(form, clue)
  editingId.value = clue.id
}

async function addClue() {
  resetForm()
  form.title = quickAdd.title || '新伏笔'
  form.plantedChapter = '第一章'
  form.setupNotes = '等待铺垫'
  form.plannedRevealChapter = '后续章节'
  await saveClue()
  quickAdd.title = ''
}

async function saveClue() {
  const saved = await store.save('foreshadowing', { ...form, title: form.title || '未命名伏笔' })
  editClue(saved)
}

async function removeClue(id: string) {
  if (!window.confirm('确认删除这条资产？原始预解析报告不会被删除。')) return
  await store.remove('foreshadowing', id)
}

async function markRevealed(id: string) {
  const clue = projectClues.value.find((c) => c.id === id)
  if (!clue) return
  await store.save('foreshadowing', { ...clue, status: 'revealed' })
}
</script>

<template>
  <section class="asset-view">
    <!-- 伏笔回收提醒横幅 -->
    <div v-if="foreshadowReminders.length > 0" class="reminder-banner">
      <AlertTriangle :size="18" />
      <div>
        <strong>伏笔回收提醒</strong>
        <p>以下伏笔已到达计划回收章节，请在正文中呼应或回收：</p>
        <ul>
          <li v-for="clue in foreshadowReminders" :key="clue.id">
            <strong>{{ clue.title }}</strong>
            <span>（计划回收：{{ clue.plannedRevealChapter }}）</span>
            <button @click="markRevealed(clue.id)">标记已回收</button>
          </li>
        </ul>
      </div>
    </div>

    <div class="asset-workbench">
      <div class="asset-list">
        <div class="asset-form inline">
          <input v-model="quickAdd.title" placeholder="伏笔名称" />
          <button @click="addClue"><Plus />添加伏笔</button>
        </div>
        <article
          v-for="clue in projectClues"
          :key="clue.id"
          class="asset-item selectable"
          :class="{ active: editingId.value === clue.id, 'reminder-item': foreshadowReminders.some(r => r.id === clue.id) }"
          @click="editClue(clue)"
        >
          <div><strong>{{ clue.title }}</strong><span>{{ clue.status }}</span></div>
          <p>{{ clue.plantedChapter }} → {{ clue.plannedRevealChapter }}</p>
        </article>
      </div>
      <div class="asset-form editor-form">
        <h2>伏笔管理</h2>
        <label>伏笔名称<input v-model="form.title" /></label>
        <label>埋入章节<input v-model="form.plantedChapter" /></label>
        <label>铺垫说明<textarea v-model="form.setupNotes" rows="4" /></label>
        <label>计划回收章节<input v-model="form.plannedRevealChapter" /></label>
        <label>状态
          <select v-model="form.status">
            <option value="planned">计划中</option>
            <option value="planted">已埋入</option>
            <option value="revealed">已回收</option>
            <option value="archived">已归档</option>
          </select>
        </label>
        <div class="toolbar">
          <button @click="saveClue"><CheckCircle2 />保存</button>
          <button class="ghost" @click="resetForm">新建伏笔</button>
          <button v-if="form.id" class="danger-button" @click="removeClue(form.id)"><Trash2 />删除</button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.reminder-banner {
  display: flex;
  gap: 12px;
  background: #fff8eb;
  border: 1px solid #c78a2f;
  border-radius: 8px;
  padding: 14px 16px;
  margin-bottom: 14px;
}
.reminder-banner strong {
  color: #8f3b2f;
}
.reminder-banner ul {
  margin: 6px 0 0;
  padding-left: 20px;
}
.reminder-banner li {
  margin: 4px 0;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}
.reminder-banner button {
  font-size: 12px;
  min-height: 24px;
  padding: 0 8px;
}
.reminder-item {
  border-color: #c78a2f !important;
}
</style>

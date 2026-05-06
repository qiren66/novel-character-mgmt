<script setup lang="ts">
import { computed, reactive } from 'vue'
import { CheckCircle2, Plus, Trash2 } from 'lucide-vue-next'
import { useWorkspaceStore } from '../stores/workspace'

const store = useWorkspaceStore()

const quickAdd = reactive({ title: '', content: '' })
const form = reactive({ id: '', category: '核心规则', title: '', content: '', taboo: '', locked: false })
const editingId = reactive({ value: '' })

const projectWorld = computed(() => store.worldRules.filter((w) => w.projectId === store.activeProjectId))

function resetForm() {
  Object.assign(form, { id: '', category: '核心规则', title: '', content: '', taboo: '', locked: false })
  editingId.value = ''
}

function editWorldRule(rule: (typeof projectWorld.value)[number]) {
  Object.assign(form, { id: rule.id, category: rule.category, title: rule.title, content: rule.content, taboo: rule.taboo, locked: rule.locked })
  editingId.value = rule.id
}

async function addWorldRule() {
  resetForm()
  form.title = quickAdd.title || '新世界观规则'
  form.content = quickAdd.content || '规则内容'
  await saveWorldRule()
  quickAdd.title = ''
  quickAdd.content = ''
}

async function saveWorldRule() {
  const saved = await store.save('worldRules', { ...form, title: form.title || '未命名规则' })
  editWorldRule(saved)
}

async function removeWorldRule(id: string) {
  if (!window.confirm('确认删除这条资产？原始预解析报告不会被删除。')) return
  await store.remove('worldRules', id)
}
</script>

<template>
  <section class="asset-view">
    <div class="asset-workbench">
      <div class="asset-list">
        <div class="asset-form compact">
          <input v-model="quickAdd.title" placeholder="规则标题" />
          <textarea v-model="quickAdd.content" placeholder="规则内容与禁忌" />
          <button @click="addWorldRule"><Plus />快速添加</button>
        </div>
        <article
          v-for="rule in projectWorld"
          :key="rule.id"
          class="asset-item selectable"
          :class="{ active: editingId.value === rule.id }"
          @click="editWorldRule(rule)"
        >
          <div><strong>{{ rule.title }}</strong><span>{{ rule.locked ? '已锁定' : '待确认' }}</span></div>
          <p>{{ rule.category }} · {{ rule.content }}</p>
        </article>
      </div>
      <div class="asset-form editor-form">
        <h2>世界观规则</h2>
        <label>分类<input v-model="form.category" /></label>
        <label>标题<input v-model="form.title" /></label>
        <label>规则内容<textarea v-model="form.content" rows="5" /></label>
        <label>禁忌词/禁忌规则<textarea v-model="form.taboo" rows="3" /></label>
        <label class="check-row"><input v-model="form.locked" type="checkbox" />锁定为强约束</label>
        <div class="toolbar">
          <button @click="saveWorldRule"><CheckCircle2 />保存</button>
          <button class="ghost" @click="resetForm">新建规则</button>
          <button v-if="form.id" class="danger-button" @click="removeWorldRule(form.id)"><Trash2 />删除</button>
        </div>
      </div>
    </div>
  </section>
</template>

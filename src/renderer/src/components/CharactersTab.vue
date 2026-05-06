<script setup lang="ts">
import { computed, reactive } from 'vue'
import {
  CheckCircle2,
  Lock,
  Plus,
  Trash2
} from 'lucide-vue-next'
import { useWorkspaceStore } from '../stores/workspace'

const store = useWorkspaceStore()

const quickAdd = reactive({ name: '', personality: '' })
const form = reactive({
  id: '',
  name: '',
  basics: '',
  personality: '',
  habits: '',
  catchphrases: '',
  relationships: '',
  timeline: '',
  secrets: '',
  samples: '',
  locked: false,
  appearancesText: ''
})
const editingId = reactive({ value: '' })

const projectCharacters = computed(() => store.characters.filter((c) => c.projectId === store.activeProjectId))

function resetForm() {
  Object.assign(form, {
    id: '', name: '', basics: '', personality: '', habits: '', catchphrases: '',
    relationships: '', timeline: '', secrets: '', samples: '', locked: false, appearancesText: ''
  })
  editingId.value = ''
}

function editCharacter(character: (typeof projectCharacters.value)[number]) {
  Object.assign(form, {
    id: character.id, name: character.name, basics: character.basics,
    personality: character.personality, habits: character.habits, catchphrases: character.catchphrases,
    relationships: character.relationships, timeline: character.timeline, secrets: character.secrets,
    samples: character.samples, locked: character.locked, appearancesText: character.appearances.join('\n')
  })
  editingId.value = character.id
}

async function addCharacter() {
  resetForm()
  form.name = quickAdd.name || '新人物'
  form.personality = quickAdd.personality || '目标清晰，有稳定的行为逻辑。'
  await saveCharacter()
  quickAdd.name = ''
  quickAdd.personality = ''
}

async function saveCharacter() {
  const saved = await store.save('characters', {
    id: form.id || undefined,
    name: form.name || '未命名人物',
    basics: form.basics, personality: form.personality, habits: form.habits,
    catchphrases: form.catchphrases, relationships: form.relationships, timeline: form.timeline,
    secrets: form.secrets, samples: form.samples, locked: form.locked,
    appearances: form.appearancesText.split('\n').map((s) => s.trim()).filter(Boolean)
  })
  editCharacter(saved)
}

async function removeCharacter(id: string) {
  if (!window.confirm('确认删除这条资产？原始预解析报告不会被删除。')) return
  await store.remove('characters', id)
}
</script>

<template>
  <section class="asset-view">
    <div class="asset-workbench">
      <div class="asset-list">
        <div class="asset-form compact">
          <input v-model="quickAdd.name" placeholder="人物姓名" />
          <textarea v-model="quickAdd.personality" placeholder="核心性格与行为逻辑" />
          <button @click="addCharacter"><Plus />快速添加</button>
        </div>
        <article
          v-for="character in projectCharacters"
          :key="character.id"
          class="asset-item selectable"
          :class="{ active: editingId.value === character.id }"
          @click="editCharacter(character)"
        >
          <div><strong>{{ character.name }}</strong><span><Lock v-if="character.locked" :size="14" />{{ character.locked ? '已锁定' : '待确认' }}</span></div>
          <p>{{ character.personality || character.basics || '暂无描述' }}</p>
        </article>
      </div>
      <div class="asset-form editor-form">
        <h2>人物档案</h2>
        <label>姓名<input v-model="form.name" /></label>
        <label>基础信息<textarea v-model="form.basics" rows="3" /></label>
        <label>核心性格<textarea v-model="form.personality" rows="3" /></label>
        <label>行为习惯<textarea v-model="form.habits" rows="3" /></label>
        <label>口头禅<textarea v-model="form.catchphrases" rows="2" /></label>
        <label>人物关系<textarea v-model="form.relationships" rows="3" /></label>
        <label>成长时间轴<textarea v-model="form.timeline" rows="3" /></label>
        <label>秘密/伏笔<textarea v-model="form.secrets" rows="3" /></label>
        <label>对话/描写样本<textarea v-model="form.samples" rows="3" /></label>
        <label>出场记录<textarea v-model="form.appearancesText" rows="3" placeholder="每行一条" /></label>
        <label class="check-row"><input v-model="form.locked" type="checkbox" />锁定为强约束</label>
        <div class="toolbar">
          <button @click="saveCharacter"><CheckCircle2 />保存</button>
          <button class="ghost" @click="resetForm">新建空档案</button>
          <button v-if="form.id" class="danger-button" @click="removeCharacter(form.id)"><Trash2 />删除</button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import {
  BookOpen,
  Brain,
  Database,
  Download,
  FileInput,
  FileSearch,
  KeyRound,
  Network,
  PenLine,
  Plus,
  ShieldCheck,
  Trash2,
  UsersRound
} from 'lucide-vue-next'
import { useWorkspaceStore } from '../stores/workspace'

const store = useWorkspaceStore()
const projectTitle = ref('')

async function createProject() {
  const project = await window.novelAPI.projects.create({
    title: projectTitle.value || '新的长篇小说',
    genre: '未分类',
    synopsis: '从一句灵感开始。'
  })
  store.activeProjectId = project.id
  projectTitle.value = ''
  await store.refreshAll()
}

async function exportAll() {
  await window.novelAPI.projects.export()
}

async function deleteAll() {
  await window.novelAPI.projects.deleteAll()
  await store.refreshAll()
}
</script>

<template>
  <aside class="sidebar">
    <div class="brand">
      <div class="brand-mark">写</div>
      <div>
        <strong>AI小说创作助手</strong>
        <span>本地优先 MVP</span>
      </div>
    </div>

    <section class="project-box">
      <label>当前项目</label>
      <select v-model="store.activeProjectId" @change="store.refreshAll()">
        <option v-for="project in store.projects" :key="project.id" :value="project.id">{{ project.title }}</option>
      </select>
      <div class="inline-form">
        <input v-model="projectTitle" placeholder="新项目名称" />
        <button title="新建项目" @click="createProject"><Plus :size="18" /></button>
      </div>
    </section>

    <nav>
      <button :class="{ active: store.activeTab === 'write' }" @click="store.activeTab = 'write'"><PenLine />写作台</button>
      <button :class="{ active: store.activeTab === 'analysis' }" @click="store.activeTab = 'analysis'"><FileSearch />预解析</button>
      <button :class="{ active: store.activeTab === 'characters' }" @click="store.activeTab = 'characters'"><UsersRound />人物档案</button>
      <button :class="{ active: store.activeTab === 'world' }" @click="store.activeTab = 'world'"><Network />世界观</button>
      <button :class="{ active: store.activeTab === 'outline' }" @click="store.activeTab = 'outline'"><BookOpen />大纲</button>
      <button :class="{ active: store.activeTab === 'foreshadowing' }" @click="store.activeTab = 'foreshadowing'"><Brain />伏笔</button>
      <button :class="{ active: store.activeTab === 'ai' }" @click="store.activeTab = 'ai'"><KeyRound />AI接入</button>
      <button :class="{ active: store.activeTab === 'audit' }" @click="store.activeTab = 'audit'"><ShieldCheck />校验</button>
      <button :class="{ active: store.activeTab === 'truth' }" @click="store.activeTab = 'truth'"><Database />故事真相</button>
    </nav>

    <div class="sidebar-actions">
      <button @click="store.importFile"><FileInput />导入TXT/DOCX</button>
      <button @click="exportAll"><Download />导出全部数据</button>
      <button class="danger" @click="deleteAll"><Trash2 />删除本地数据</button>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { reactive } from 'vue'
import { AlertTriangle, ShieldCheck } from 'lucide-vue-next'
import { useWorkspaceStore } from '../stores/workspace'

const store = useWorkspaceStore()
const scope = reactive({ value: 'chapter' as 'chapter' | 'fullbook' })

async function scanFullbook() {
  store.issues = await window.novelAPI.audit.scan({ projectId: store.activeProjectId, text: 'fullbook', scope: 'fullbook' })
}

async function scanCurrentChapter() {
  // 获取当前写作台内容进行单章扫描
  store.issues = await window.novelAPI.audit.scan({ projectId: store.activeProjectId, text: '请从写作台触发单章扫描', scope: 'chapter' })
}
</script>

<template>
  <section class="asset-view">
    <div class="audit-header">
      <h2><ShieldCheck :size="20" />一致性校验</h2>
      <div class="toolbar">
        <button :class="{ primary: scope.value === 'chapter' }" @click="scope.value = 'chapter'; scanCurrentChapter()">单章扫描</button>
        <button :class="{ primary: scope.value === 'fullbook' }" @click="scope.value = 'fullbook'; scanFullbook()">全本扫描</button>
      </div>
    </div>

    <article v-for="issue in store.issues" :key="issue.id" class="issue" :class="issue.severity">
      <AlertTriangle />
      <div>
        <strong>{{ issue.message }}</strong>
        <p>{{ issue.suggestion }}</p>
        <span class="issue-type">{{ issue.type }}</span>
      </div>
    </article>
    <p v-if="store.issues.length === 0" class="empty">暂无校验问题。点击上方按钮执行扫描。</p>
  </section>
</template>

<style scoped>
.audit-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
}
.audit-header h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 18px;
}
.issue-type {
  display: inline-block;
  margin-top: 4px;
  border-radius: 999px;
  background: #efe0c8;
  color: #755233;
  padding: 2px 8px;
  font-size: 11px;
}
</style>

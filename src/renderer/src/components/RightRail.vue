<script setup lang="ts">
import { computed } from 'vue'
import { ShieldCheck } from 'lucide-vue-next'
import { useWorkspaceStore } from '../stores/workspace'

const store = useWorkspaceStore()

const projectCharacters = computed(() => store.characters.filter((item) => item.projectId === store.activeProjectId))
const projectWorld = computed(() => store.worldRules.filter((item) => item.projectId === store.activeProjectId))
const projectOutline = computed(() => store.outlineNodes.filter((item) => item.projectId === store.activeProjectId))
const projectClues = computed(() => store.foreshadowing.filter((item) => item.projectId === store.activeProjectId))
const projectChapters = computed(() => store.chapters.filter((item) => item.projectId === store.activeProjectId))
</script>

<template>
  <aside class="right-rail">
    <h2>资产快照</h2>
    <dl>
      <dt>人物</dt><dd>{{ projectCharacters.length }}</dd>
      <dt>世界观</dt><dd>{{ projectWorld.length }}</dd>
      <dt>大纲节点</dt><dd>{{ projectOutline.length }}</dd>
      <dt>伏笔</dt><dd>{{ projectClues.length }}</dd>
      <dt>章节</dt><dd>{{ projectChapters.length }}</dd>
    </dl>
    <div class="compliance">
      <ShieldCheck />
      <strong>红线模块不可关闭</strong>
      <p>前置指令审核、后置内容审核、本地日志、导出与删除均在主进程强制执行。</p>
    </div>
    <div class="compliance muted">
      <strong>MVP 状态</strong>
      <p>当前可用：写作台、资产录入、导入、基础校验、AI直连生成。深度解析、自动融合、商业级审核会显示为暂未开放。</p>
    </div>
    <pre>{{ store.status }}</pre>
  </aside>
</template>

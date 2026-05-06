<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { CheckCircle2 } from 'lucide-vue-next'
import { useWorkspaceStore } from './stores/workspace'
import Sidebar from './components/Sidebar.vue'
import RightRail from './components/RightRail.vue'
import WriteTab from './components/WriteTab.vue'
import AnalysisTab from './components/AnalysisTab.vue'
import CharactersTab from './components/CharactersTab.vue'
import WorldTab from './components/WorldTab.vue'
import OutlineTab from './components/OutlineTab.vue'
import ForeshadowingTab from './components/ForeshadowingTab.vue'
import AIConfigTab from './components/AIConfigTab.vue'
import AuditTab from './components/AuditTab.vue'
import TruthFilesTab from './components/TruthFilesTab.vue'
import ComplianceDialog from './components/ComplianceDialog.vue'

const store = useWorkspaceStore()
const showCompliance = ref(false)
const booting = ref(true)

watch(() => store.toast, (val) => {
  if (val) setTimeout(() => { store.toast = '' }, 2000)
})

onMounted(async () => {
  // [临时注入] 首次启动时自动写入 API Key，注入后自动清除
  if (!localStorage.getItem('compliance-accepted') && !localStorage.getItem('pending-api-keys')) {
    localStorage.setItem('pending-api-keys', JSON.stringify({
      'MiniMax 海螺AI': 'sk-api-brzP_0s1r4WPW4DE3hjutVTHS4dpJvMGGTIZLoJA0i04xGqK2twnVZUpYCERteiMyuPEf5JnbLK0kSiMr6kqOpC98DvzZrIvEJS-7-_db0iL1-coMarPB8M',
      '小米 MiMo': 'sk-c83dz3f26l7zo3t3mjy4dydun70714yt0hdm17mufrf1jwtg'
    }))
  }
  try {
    await store.boot()
  } catch (e) {
    console.error('Boot failed:', e)
  } finally {
    booting.value = false
  }
  const accepted = localStorage.getItem('compliance-accepted')
  if (!accepted) showCompliance.value = true
})

function onComplianceAccept() {
  localStorage.setItem('compliance-accepted', '1')
  showCompliance.value = false
}
</script>

<template>
  <main v-if="booting" class="shell booting">
    <p>正在初始化本地加密数据库...</p>
  </main>
  <main v-else class="shell">
    <Transition name="toast">
      <div v-if="store.toast" class="toast">{{ store.toast }}</div>
    </Transition>
    <ComplianceDialog :visible="showCompliance" @accept="onComplianceAccept" />
    <Sidebar />

    <section class="workspace">
      <header class="topbar">
        <div>
          <h1>{{ store.activeProject?.title || '创作工作台' }}</h1>
          <p>{{ store.activeProject?.synopsis }}</p>
        </div>
        <div class="status">
          <CheckCircle2 :size="18" /> 本地加密存储
        </div>
      </header>

      <WriteTab v-if="store.activeTab === 'write'" />
      <AnalysisTab v-else-if="store.activeTab === 'analysis'" />
      <CharactersTab v-else-if="store.activeTab === 'characters'" />
      <WorldTab v-else-if="store.activeTab === 'world'" />
      <OutlineTab v-else-if="store.activeTab === 'outline'" />
      <ForeshadowingTab v-else-if="store.activeTab === 'foreshadowing'" />
      <AIConfigTab v-else-if="store.activeTab === 'ai'" />
      <AuditTab v-else-if="store.activeTab === 'audit'" />
      <TruthFilesTab v-else-if="store.activeTab === 'truth'" />
      <WriteTab v-else />
    </section>

    <RightRail />
  </main>
</template>

<style scoped>
.toast {
  position: fixed;
  top: 20px;
  left: 50%;
  transform: translateX(-50%);
  background: #2d3748;
  color: #fff;
  padding: 12px 24px;
  border-radius: 8px;
  font-size: 14px;
  z-index: 9999;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

.toast-enter-active,
.toast-leave-active {
  transition: all 0.3s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(-10px);
}
</style>

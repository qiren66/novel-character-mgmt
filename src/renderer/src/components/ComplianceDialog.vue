<script setup lang="ts">
import { ChevronDown, ChevronRight, Info, X } from 'lucide-vue-next'
import { ref } from 'vue'

const props = defineProps<{
  visible: boolean
}>()

const emit = defineEmits<{
  (e: 'accept'): void
}>()

const expanded = ref(false)
const currentStep = ref(0)
const agreed = ref(false)

const steps = [
  {
    title: '用户协议',
    content: `本应用仅为辅助创作工具，不主张用户创作内容的版权。AI 生成内容的版权归属由用户与对应 AI 厂商约定，应用不承担连带责任。禁止利用本工具生成违法违规、侵犯他人权益的内容。所有用户创作数据默认本地存储，未经用户明确书面授权，绝不会将创作数据用于任何模型训练。`
  },
  {
    title: '版权声明',
    content: `若导入第三方版权作品进行续写参考，仅可用于个人非盈利创作，禁止商业侵权。内置内容安全审核模块会自动检测并拦截大段抄袭内容。您对使用本应用创作的原创作品享有完整的著作权。`
  },
  {
    title: '数据与隐私',
    content: `所有创作数据以 AES-256-GCM 加密存储在本地设备。API Key 仅加密保存在本地，绝对禁止上传至任何云端服务器。所有 AI 请求均从您的设备直连对应厂商服务器。您可随时一键导出或删除全部本地数据。本应用不收集任何用户数据。`
  }
]

function accept() {
  localStorage.setItem('compliance-accepted', '1')
  emit('accept')
}
</script>

<template>
  <div v-if="visible" class="compliance-banner">
    <div class="banner-main">
      <Info :size="16" class="banner-icon" />
      <span class="banner-text">
        首次使用提醒：请阅读
        <strong>用户协议、版权声明、数据隐私政策</strong>
      </span>
      <button class="toggle-btn" @click="expanded = !expanded">
        <component :is="expanded ? ChevronDown : ChevronRight" :size="14" />
        {{ expanded ? '收起' : '查看详情' }}
      </button>
      <label class="check-row">
        <input v-model="agreed" type="checkbox" />
        我已阅读并同意
      </label>
      <button class="accept-btn" :disabled="!agreed" @click="accept">确认</button>
      <button class="close-btn" @click="emit('accept')"><X :size="14" /></button>
    </div>

    <div v-if="expanded" class="banner-detail">
      <div v-for="(step, index) in steps" :key="index" class="detail-section">
        <h4
          :class="{ clickable: true, open: currentStep === index }"
          @click="currentStep = currentStep === index ? -1 : index"
        >
          <component :is="currentStep === index ? ChevronDown : ChevronRight" :size="12" />
          {{ step.title }}
        </h4>
        <p v-if="currentStep === index">{{ step.content }}</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.compliance-banner {
  grid-column: 1 / -1;
  background: linear-gradient(135deg, #fff8eb 0%, #f5efe4 100%);
  border-bottom: 2px solid #d4a85c;
  font-size: 13px;
  color: #5f4520;
  flex-shrink: 0;
}
.banner-main {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 16px;
  flex-wrap: wrap;
}
.banner-icon {
  color: #b8860b;
  flex-shrink: 0;
}
.banner-text {
  flex: 1;
  min-width: 200px;
}
.toggle-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: #e8dfc8;
  color: #5f4520;
  font-size: 12px;
  padding: 3px 10px;
  border-radius: 4px;
  cursor: pointer;
}
.toggle-btn:hover {
  background: #d9cebb;
}
.check-row {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  cursor: pointer;
}
.check-row input {
  width: 14px;
  height: 14px;
}
.accept-btn {
  background: #8f3b2f;
  color: #fff;
  font-size: 12px;
  padding: 3px 14px;
  border-radius: 4px;
  cursor: pointer;
}
.accept-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.close-btn {
  display: inline-flex;
  align-items: center;
  background: transparent;
  color: #9a8b7a;
  padding: 2px;
  border-radius: 4px;
  cursor: pointer;
}
.close-btn:hover {
  color: #5f4520;
  background: #e8dfc8;
}
.banner-detail {
  padding: 8px 16px 12px;
  border-top: 1px solid #e5d8c6;
  background: #fdf8ee;
}
.detail-section h4 {
  margin: 6px 0 2px;
  font-size: 13px;
  font-weight: 600;
  color: #8f3b2f;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 4px;
}
.detail-section p {
  margin: 4px 0 8px 16px;
  font-size: 12px;
  line-height: 1.6;
  color: #5f4520;
}
</style>

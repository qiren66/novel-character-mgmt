import { computed, reactive, ref } from 'vue'
import { useWorkspaceStore } from '../stores/workspace'

export function useProvider() {
  const store = useWorkspaceStore()
  const message = ref('')
  const form = reactive({
    providerId: '',
    name: '',
    baseUrl: '',
    apiKey: '',
    model: '',
    headers: '{}',
    enabled: true
  })

  const selectedProvider = computed(() => store.providers.find((p) => p.id === form.providerId))
  const needsKey = computed(() => {
    const provider = selectedProvider.value
    return provider ? !['ollama', 'vllm'].includes(provider.type) : false
  })
  const ready = computed(() => Boolean(form.providerId && form.model && (!needsKey.value || selectedProvider.value?.apiKeyCipher || form.apiKey)))

  function syncFromStore() {
    const provider = selectedProvider.value
    if (!provider) return
    form.name = provider.name
    form.baseUrl = provider.baseUrl
    form.model = provider.defaultModel
    form.headers = provider.headersJson || '{}'
    form.enabled = provider.enabled
    form.apiKey = ''
  }

  function selectProvider(id: string) {
    form.providerId = id
    syncFromStore()
  }

  async function save(showToast = true) {
    const provider = selectedProvider.value
    if (!provider) return
    try {
      JSON.parse(form.headers || '{}')
    } catch {
      message.value = '附加请求头必须是合法 JSON。'
      return
    }
    await window.novelAPI.entity.upsert('providers', {
      ...provider,
      name: form.name || provider.name,
      baseUrl: form.baseUrl || provider.baseUrl,
      defaultModel: form.model || provider.defaultModel,
      headersJson: form.headers || '{}',
      enabled: form.enabled,
      ...(form.apiKey ? { apiKeyPlain: form.apiKey } : {})
    })
    form.apiKey = ''
    await store.refreshAll()
    if (showToast) message.value = '配置已本地 AES 加密保存。'
  }

  async function test() {
    await save(false)
    message.value = '测试中...'
    const result = await window.novelAPI.ai.test({ providerId: form.providerId, model: form.model })
    message.value = result.message
  }

  return { form, message, selectedProvider, needsKey, ready, syncFromStore, selectProvider, save, test }
}

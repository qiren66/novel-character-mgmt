import { reactive } from 'vue'
import { useWorkspaceStore } from '../stores/workspace'

export function useAssetForm<T extends Record<string, unknown>>(initialState: T) {
  const store = useWorkspaceStore()
  const form = reactive({ ...initialState }) as T
  const editingId = reactive<Record<string, string>>({})

  function resetForm(key: string) {
    Object.assign(form, { ...initialState, id: '' })
    editingId[key] = ''
  }

  async function save(kind: string, data: Record<string, unknown>) {
    const saved = await store.save(kind, { id: form.id || undefined, ...data })
    return saved
  }

  async function remove(kind: string, id: string) {
    if (!window.confirm('确认删除这条资产？原始预解析报告不会被删除。')) return
    await store.remove(kind, id)
  }

  return { form, editingId, resetForm, save, remove }
}

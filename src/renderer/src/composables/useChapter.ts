import { useWorkspaceStore } from '../stores/workspace'

export function useChapter() {
  const store = useWorkspaceStore()

  async function saveChapter(data: { title: string; goal: string; content: string; generationSource?: string }) {
    return store.saveChapter(data)
  }

  return { saveChapter }
}

import { defineStore } from 'pinia'

export const useLogsStore = defineStore('logs', {
  state: () => ({
    callLogs: [] as Array<{
      id: string
      providerId: string
      model: string
      scene: string
      tokenEstimate: number
      promptSummary: string
      responseSummary: string
      blocked: boolean
      createdAt: string
    }>,
    loaded: false
  }),
  actions: {
    async load() {
      if (this.loaded) return
      this.callLogs = await window.novelAPI.entity.list('callLogs')
      this.loaded = true
    },
    async refresh() {
      this.callLogs = await window.novelAPI.entity.list('callLogs')
      this.loaded = true
    }
  }
})

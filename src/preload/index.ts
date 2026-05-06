import { contextBridge, ipcRenderer } from 'electron'

const api = {
  status: () => ipcRenderer.invoke('app:status'),
  projects: {
    create: (payload: unknown) => ipcRenderer.invoke('projects:create', payload),
    list: () => ipcRenderer.invoke('projects:list'),
    export: () => ipcRenderer.invoke('projects:export'),
    deleteAll: () => ipcRenderer.invoke('projects:deleteAll'),
    injectKey: (payload: unknown) => ipcRenderer.invoke('providers:injectKey', payload)
  },
  entity: {
    list: (kind: string) => ipcRenderer.invoke('entity:list', kind),
    upsert: (kind: string, data: unknown) => ipcRenderer.invoke('entity:upsert', { kind, data }),
    remove: (kind: string, id: string) => ipcRenderer.invoke('entity:remove', { kind, id })
  },
  memory: {
    index: (payload: unknown) => ipcRenderer.invoke('memory:index', payload),
    search: (payload: unknown) => ipcRenderer.invoke('memory:search', payload)
  },
  ai: {
    test: (payload: unknown) => ipcRenderer.invoke('ai:test', payload),
    generate: (payload: unknown) => ipcRenderer.invoke('ai:generate', payload),
    contextPreview: (payload: unknown) => ipcRenderer.invoke('ai:contextPreview', payload)
  },
  analysis: {
    start: (payload: unknown) => ipcRenderer.invoke('analysis:start', payload),
    list: (projectId: string) => ipcRenderer.invoke('analysis:list', projectId),
    applyStep: (payload: unknown) => ipcRenderer.invoke('analysis:applyStep', payload),
    discardStep: (payload: unknown) => ipcRenderer.invoke('analysis:discardStep', payload),
    updateStep: (payload: unknown) => ipcRenderer.invoke('analysis:updateStep', payload),
    deepAnalysis: (payload: unknown) => ipcRenderer.invoke('analysis:deepAnalysis', payload),
    benchmark: (payload: unknown) => ipcRenderer.invoke('analysis:benchmark', payload),
    polish: (payload: unknown) => ipcRenderer.invoke('analysis:polish', payload)
  },
  audit: {
    scan: (payload: unknown) => ipcRenderer.invoke('audit:scan', payload)
  },
  chapters: {
    save: (payload: unknown) => ipcRenderer.invoke('chapters:save', payload)
  },
  import: {
    file: () => ipcRenderer.invoke('import:file')
  },
  sync: {
    analyze: (payload: unknown) => ipcRenderer.invoke('sync:analyze', payload),
    pending: (projectId: string) => ipcRenderer.invoke('sync:pending', projectId),
    apply: (suggestionId: string) => ipcRenderer.invoke('sync:apply', suggestionId),
    dismiss: (suggestionId: string) => ipcRenderer.invoke('sync:dismiss', suggestionId)
  },
  truthFiles: {
    list: (projectId: string) => ipcRenderer.invoke('truth-files:list', projectId),
    get: (projectId: string, kind: string) => ipcRenderer.invoke('truth-files:get', projectId, kind),
    refresh: (payload: unknown) => ipcRenderer.invoke('truth-files:refresh', payload),
    upsert: (payload: unknown) => ipcRenderer.invoke('truth-files:upsert', payload)
  }
}

contextBridge.exposeInMainWorld('novelAPI', api)

export type NovelAPI = typeof api

import { defineStore } from 'pinia'

export type GenerationPhase = 'outline_confirm' | 'plot_decompose' | 'draft_generate' | 'polish_optimize' | 'completed'

export const useGenerationStore = defineStore('generation', {
  state: () => ({
    phase: 'outline_confirm' as GenerationPhase,
    outline: '',
    plotBreakdown: '',
    draftContent: '',
    polishedContent: '',
    busy: false
  }),
  actions: {
    reset() {
      this.phase = 'outline_confirm'
      this.outline = ''
      this.plotBreakdown = ''
      this.draftContent = ''
      this.polishedContent = ''
      this.busy = false
    },
    advance(phase: GenerationPhase) {
      this.phase = phase
    }
  }
})

import type { NovelAPI } from '../../preload'

declare global {
  interface Window {
    novelAPI: NovelAPI
  }
}

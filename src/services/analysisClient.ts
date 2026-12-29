import {
  analysisKey, nextVisibleInput, type AnalysisInput, type AnalysisResult,
} from '../engine/analysis'
import type { AnalysisRequest, AnalysisResponse } from '../engine/analysis.worker'

export interface AnalysisWorker {
  postMessage: (message: AnalysisRequest) => void
  terminate: () => void
  onmessage: ((event: MessageEvent<AnalysisResponse>) => void) | null
  onerror: ((event: ErrorEvent) => void) | null
  onmessageerror: ((event: MessageEvent) => void) | null
}

const createWorker = (): AnalysisWorker =>
  new Worker(new URL('../engine/analysis.worker.ts', import.meta.url), { type: 'module' })

/** One owner for all assists; cancellation terminates CPU work, not just its callback. */
export class AnalysisClient {
  private cache = new Map<string, AnalysisResult>()
  /** What is left of the latest plan, by position. Never evicted, so a long plan is always finished. */
  private activePlan = new Map<string, AnalysisResult>()
  private nextId = 0
  private cancelActive: (() => void) | null = null

  constructor(private factory: () => AnalysisWorker = createWorker) {}

  clear() {
    this.cancelActive?.()
    this.cache.clear()
    this.activePlan.clear()
  }

  dispose() { this.clear() }

  request(input: AnalysisInput, signal: AbortSignal): Promise<AnalysisResult> {
    this.cancelActive?.()
    if (signal.aborted) return Promise.reject(new DOMException('Analysis cancelled', 'AbortError'))
    const key = analysisKey(input)
    const planned = this.activePlan.get(key)
    if (planned) return Promise.resolve(planned)
    const cached = this.cache.get(key)
    if (cached) {
      this.remember(input, cached)
      return Promise.resolve(cached)
    }
    return new Promise((resolve, reject) => {
      const worker = this.factory()
      const id = ++this.nextId
      let settled = false
      const finish = (result?: AnalysisResult, error?: Error) => {
        if (settled) return
        settled = true
        clearTimeout(timeout)
        signal.removeEventListener('abort', cancel)
        worker.terminate()
        this.cancelActive = null
        if (error) reject(error)
        else if (result) {
          this.remember(input, result)
          resolve(result)
        }
      }
      const cancel = () => finish(undefined, new DOMException('Analysis cancelled', 'AbortError'))
      const timedOut = () => finish(undefined, new Error('Board analysis worker timed out.'))
      let timeout = setTimeout(timedOut, 5000)
      this.cancelActive = cancel
      signal.addEventListener('abort', cancel, { once: true })
      worker.onmessage = ({ data }) => {
        if (data.id !== id) return
        if (settled) return
        if ('pending' in data) {
          clearTimeout(timeout)
          timeout = setTimeout(timedOut, 5000)
        } else if ('error' in data) finish(undefined, new Error(data.error))
        else finish(data.result)
      }
      worker.onerror = event => finish(undefined, new Error(event.message || 'Board analysis worker failed.'))
      worker.onmessageerror = () => finish(undefined, new Error('Board analysis response could not be read.'))
      try {
        worker.postMessage({ id, input })
      } catch (error) {
        finish(undefined, error instanceof Error ? error : new Error(String(error)))
      }
    })
  }

  /**
   * Following a plan to its goal always gains something, but swapping plans
   * halfway can undo it, so each position on the way keeps the rest of the plan.
   */
  private remember(input: AnalysisInput, result: AnalysisResult) {
    const key = analysisKey(input)
    this.cache.delete(key)
    this.cache.set(key, result)
    if (this.cache.size > 64) this.cache.delete(this.cache.keys().next().value!)
    this.activePlan.clear()
    if (result.status !== 'found' && result.status !== 'won') return
    this.activePlan.set(key, result)
    let state = input
    for (let i = 0; i < result.plan.length - 1; i++) {
      const next = nextVisibleInput(state, result.plan[i])
      if (!next) break
      state = next
      this.activePlan.set(analysisKey(state), { ...result, plan: result.plan.slice(i + 1) })
    }
  }
}

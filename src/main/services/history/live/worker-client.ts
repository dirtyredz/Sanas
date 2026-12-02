import { Worker } from 'node:worker_threads'
import { outPath } from '../../../paths/out-path'
import type { RetrievalQuery, RetrievalReply, WarmUp } from './protocol'

/** One in-flight query, no unbounded message queue. Timeouts recycle a stalled worker. */
export class HistoryWorker {
  private worker: Worker | null = null
  private pending: {
    message: RetrievalQuery
    resolve: (r: RetrievalReply | null) => void
    timer: ReturnType<typeof setTimeout> | undefined
  } | null = null
  private warmUp: WarmUp | null = null
  private seq = 0
  private ready = false
  private retiring: Promise<void> | null = null
  private startup: ReturnType<typeof setTimeout> | undefined
  isReady(): boolean {
    return this.ready
  }
  constructor(private path: string) {}
  start(): void {
    if (this.worker || this.retiring) return
    try {
      const worker = (this.worker = new Worker(outPath('main', 'history-worker.js'), {
        workerData: { path: this.path },
      }))
      this.startup = setTimeout(() => this.dispose(), 2000)
      worker.on('message', (r: RetrievalReply | { ready: true }) => {
        if (this.worker !== worker) return
        if ('ready' in r) {
          this.ready = true
          clearTimeout(this.startup)
          this.startup = undefined
          // The worker handles messages in order: the warm-up runs before a waiting query.
          if (this.warmUp) this.post(this.warmUp)
          if (this.pending) this.send()
          return
        }
        if (this.pending?.message.id === r.id) {
          clearTimeout(this.pending.timer)
          this.pending.resolve(r)
          this.pending = null
        }
      })
      worker.on('error', () => {
        if (this.worker === worker) this.dispose()
      })
      worker.on('exit', () => {
        if (this.worker === worker) this.dispose()
      })
    } catch {
      this.dispose()
    }
  }
  /** Starts the worker and readies it for one meeting's job (protocol.ts `WarmUp`); repeated
   *  on every restart of the worker. */
  warm(w: Omit<WarmUp, 'warm'>): void {
    this.warmUp = { ...w, warm: true }
    this.start()
    if (this.ready) this.post(this.warmUp)
  }
  /** A query made while the worker is still starting waits for it; the caller's deadline
   *  decides whether the answer still counts. */
  query(q: Omit<RetrievalQuery, 'id'>): Promise<RetrievalReply | null> {
    this.start()
    if (!this.worker || this.pending) return Promise.resolve(null)
    return new Promise((resolve) => {
      this.pending = { message: { ...q, id: ++this.seq }, resolve, timer: undefined }
      if (this.ready) this.send()
    })
  }
  private send(): void {
    this.pending!.timer = setTimeout(() => this.dispose(), 250)
    this.post(this.pending!.message)
  }
  private post(message: RetrievalQuery | WarmUp): void {
    try {
      this.worker!.postMessage(message)
    } catch {
      this.dispose()
    }
  }
  dispose(): void {
    const worker = this.worker
    this.worker = null
    this.ready = false
    clearTimeout(this.startup)
    this.startup = undefined
    if (this.pending) {
      clearTimeout(this.pending.timer)
      this.pending.resolve(null)
      this.pending = null
    }
    // Native SQLite may finish its current query before termination settles. Do not
    // accumulate replacement workers while that previous read is still running.
    if (worker) {
      this.retiring = worker
        .terminate()
        .then(
          () => {},
          () => {},
        )
        .finally(() => {
          this.retiring = null
        })
    }
  }
  async close(): Promise<void> {
    this.dispose()
    await this.retiring
  }
}
let worker: HistoryWorker | null = null
export function historyWorker(path: string): HistoryWorker {
  return (worker ??= new HistoryWorker(path))
}
export function stopHistoryWorker(): void {
  worker?.dispose()
  worker = null
}

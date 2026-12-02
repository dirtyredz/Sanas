import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { pullSources } from '../../meetings/assist/suggestion/source-pull'
import { LiveEvidence, type EvidencePath } from './live-evidence'
import type { LiveRetrieval } from './policy'
import type { RetrievalQuery, RetrievalReply } from './protocol'

interface Call {
  q: Omit<RetrievalQuery, 'id'>
  resolve: (r: RetrievalReply | null) => void
}
let calls: Call[]
let now: number
let evidence: LiveEvidence
const worker = {
  query: (q: Omit<RetrievalQuery, 'id'>) =>
    new Promise<RetrievalReply | null>((resolve) => calls.push({ q, resolve })),
}
const retrieval = (word: string, said = 1): LiveRetrieval => ({
  search: [['apigee']],
  subject: [{ forms: [word], said }],
  identifiers: [{ term: 'Apigee', forms: ['apigee'], pattern: /\bapigee\b/iu } as never],
})
const reply = (text: string, version = 'v1'): RetrievalReply => ({
  id: 0,
  text,
  snippets: text ? 1 : 0,
  queryMs: 3,
  version,
})
const flush = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await Promise.resolve()
}
async function ask(r: LiveRetrieval, budget = 10): Promise<{ text: string; path?: EvidencePath }> {
  let path: EvidencePath | undefined
  const handle = evidence.request(r, budget, undefined, (_e, p) => (path = p))
  const text = await handle.ready
  return { text, path }
}
async function speculated(r: LiveRetrieval, answer: RetrievalReply | null): Promise<void> {
  evidence.speculate(() => [r])
  vi.advanceTimersByTime(0)
  calls.at(-1)!.resolve(answer)
  await flush()
}

beforeEach(() => {
  vi.useFakeTimers()
  calls = []
  now = 0
  evidence = new LiveEvidence({ jobId: 3, meetingId: 71 }, worker, () => now)
})
afterEach(() => vi.useRealTimers())

it('answers a request from a speculated reply with the same signature, without the worker', async () => {
  const text = '\n\nHistorical same-job evidence:\n[transcript: Auth · 2026-10-01 · 12s]\nbearer'
  await speculated(retrieval('auth'), reply(text))
  expect(calls).toHaveLength(1)
  expect(calls[0].q).toMatchObject({ jobId: 3, meetingId: 71, search: [['apigee']] })
  const hit = await ask(retrieval('auth'))
  expect(hit).toEqual({ text, path: 'cache' })
  expect(calls).toHaveLength(1)
  // What reached the request is exactly the reply, so provenance names what the prompt holds.
  const pulled = pullSources({ window: [] }, 'q', hit.text)
  expect(pulled.sourcePull.pastMeetings).toEqual(['[transcript: Auth · 2026-10-01 · 12s]'])
  expect(pulled.context).toBe(text)
  // Any difference in the query (here how often a subject word is said) is a different signature.
  const other = ask(retrieval('auth', 2))
  expect(calls).toHaveLength(2)
  calls[1].resolve(reply('other'))
  expect(await other).toEqual({ text: 'other', path: 'query' })
})

it('caches an empty reply but never a failed one', async () => {
  await speculated(retrieval('auth'), reply(''))
  expect(await ask(retrieval('auth'))).toEqual({ text: '', path: 'cache' })
  const failed = { ...reply(''), version: undefined }
  await speculated(retrieval('token'), failed)
  const again = ask(retrieval('token'))
  expect(calls).toHaveLength(3)
  calls[2].resolve(reply('token'))
  expect((await again).path).toBe('query')
})

it('joins a speculated query still in flight instead of asking twice', async () => {
  evidence.speculate(() => [retrieval('auth')])
  vi.advanceTimersByTime(0)
  const joined = ask(retrieval('auth'))
  calls[0].resolve(reply('auth'))
  expect(await joined).toEqual({ text: 'auth', path: 'joined' })
  expect(calls).toHaveLength(1)
})

it('runs a different request right after the speculation in flight and holds speculation back for it', async () => {
  evidence.speculate(() => [retrieval('auth')])
  vi.advanceTimersByTime(0)
  const real = ask(retrieval('token'), 25)
  expect(calls).toHaveLength(1) // one query in flight at a time
  evidence.speculate(() => [retrieval('drift')])
  vi.advanceTimersByTime(0)
  calls[0].resolve(reply('auth'))
  await flush()
  expect(calls.map((c) => c.q.subject[0].forms[0])).toEqual(['auth', 'token'])
  calls[1].resolve(reply('token'))
  expect(await real).toEqual({ text: 'token', path: 'query' })
  await flush()
  // Speculation resumes only once the request is answered.
  expect(calls.map((c) => c.q.subject[0].forms[0])).toEqual(['auth', 'token', 'drift'])
})

it('runs only the latest burst of speculation, one query at a time, skipping cached ones', async () => {
  await speculated(retrieval('auth'), reply('auth'))
  evidence.speculate(() => [retrieval('stale')])
  evidence.speculate(() => [retrieval('auth'), retrieval('token'), retrieval('drift')])
  vi.advanceTimersByTime(0)
  expect(calls.map((c) => c.q.subject[0].forms[0])).toEqual(['auth', 'token'])
  calls[1].resolve(reply('token'))
  await flush()
  expect(calls.map((c) => c.q.subject[0].forms[0])).toEqual(['auth', 'token', 'drift'])
})

it('keeps a small bounded cache, least recently used out first', async () => {
  for (let i = 0; i < 17; i++) await speculated(retrieval(`w${i}`), reply(`w${i}`))
  expect((await ask(retrieval('w16'))).path).toBe('cache')
  const first = ask(retrieval('w0'))
  calls.at(-1)!.resolve(reply('w0'))
  expect((await first).path).toBe('query')
})

it('drops cached evidence on clear, on changed history and with age', async () => {
  await speculated(retrieval('auth'), reply('auth'))
  evidence.clear()
  const cleared = ask(retrieval('auth'))
  calls.at(-1)!.resolve(reply('auth'))
  expect((await cleared).path).toBe('query')

  await speculated(retrieval('token'), reply('token', 'v2')) // history changed: auth is gone
  const changed = ask(retrieval('auth'))
  calls.at(-1)!.resolve(reply('auth', 'v2'))
  expect((await changed).path).toBe('query')
  expect((await ask(retrieval('token'))).path).toBe('cache')

  now += 30_001
  const aged = ask(retrieval('token'))
  calls.at(-1)!.resolve(reply('token', 'v2'))
  expect((await aged).path).toBe('query')
})

it('never keeps or shares a reply that was in flight across a clear (a new identity)', async () => {
  evidence.speculate(() => [retrieval('auth')])
  vi.advanceTimersByTime(0)
  evidence.clear()
  const after = ask(retrieval('auth')) // not joined: it waits, then asks for itself
  calls[0].resolve(reply('old'))
  await flush()
  expect(calls).toHaveLength(2)
  calls[1].resolve(reply('new'))
  expect(await after).toEqual({ text: 'new', path: 'query' })
  // The pre-clear reply was not cached either.
  expect((await ask(retrieval('auth'))).text).toBe('new')
})

it('freezes as before: a late reply never attaches to its request', async () => {
  const late = ask(retrieval('auth'))
  vi.advanceTimersByTime(10)
  calls[0].resolve(reply('late'))
  expect((await late).text).toBe('')
  await flush()
  // The late reply is still kept for the next request making the same query.
  expect(await ask(retrieval('auth'))).toEqual({ text: 'late', path: 'cache' })
})

import { afterAll, expect, it } from 'vitest'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { REFERENCE_DOC_MAX_CHARS } from '@shared/jobs/reference-doc'
import { importReferenceDocFile } from './import-file'

await mkdir(resolve('.tmp'), { recursive: true })
const directory = await mkdtemp(resolve('.tmp/refdoc-test-'))
afterAll(() => rm(directory, { recursive: true, force: true }))
async function file(name: string, content: string | Buffer): Promise<string> {
  const path = join(directory, name)
  await writeFile(path, content)
  return path
}

it('reads UTF-8 .md/.txt, strips a BOM and keeps the file name', async () => {
  const path = await file('Notes.md', '﻿# Plan\nCafé')
  expect(await importReferenceDocFile(path)).toEqual({ name: 'Notes.md', text: '# Plan\nCafé' })
})

it('accepts exactly the cap and rejects one character more without truncating', async () => {
  const ok = await file('max.txt', 'a'.repeat(REFERENCE_DOC_MAX_CHARS))
  expect((await importReferenceDocFile(ok)).text).toHaveLength(REFERENCE_DOC_MAX_CHARS)
  const over = await file('over.txt', 'a'.repeat(REFERENCE_DOC_MAX_CHARS + 1))
  await expect(importReferenceDocFile(over)).rejects.toThrow('60,000')
})

it('rejects other extensions, invalid UTF-8 and empty files', async () => {
  await expect(importReferenceDocFile(await file('a.pdf', 'x'))).rejects.toThrow('.txt or .md')
  await expect(
    importReferenceDocFile(await file('bad.txt', Buffer.from([0xff, 0xfe, 0x41]))),
  ).rejects.toThrow('UTF-8')
  await expect(importReferenceDocFile(await file('empty.md', '  \n'))).rejects.toThrow('empty')
})

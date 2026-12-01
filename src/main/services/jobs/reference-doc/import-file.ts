import { basename, extname } from 'node:path'
import { REFERENCE_DOC_MAX_CHARS } from '@shared/jobs/reference-doc'
import { readBounded } from '../resume/read-bounded'

const NOT_TEXT = 'Choose a .txt or .md file.'

/** Reads a local .txt/.md as UTF-8 for the job reference doc. Only the IPC import handler
 *  (after the native picker) may call this; nothing else reads the file. Rejects, never
 *  truncates, text over the cap. */
export async function importReferenceDocFile(
  path: string,
): Promise<{ name: string; text: string }> {
  const extension = extname(path).toLowerCase()
  if (extension !== '.txt' && extension !== '.md') throw new Error(NOT_TEXT)
  const tooLarge = `Reference doc exceeds ${REFERENCE_DOC_MAX_CHARS.toLocaleString('en-US')} characters.`
  const buffer = await readBounded(path, REFERENCE_DOC_MAX_CHARS * 4, {
    notFile: NOT_TEXT,
    tooLarge,
  })
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(buffer)
  } catch {
    throw new Error('The file is not valid UTF-8 text.')
  }
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
  if (!text.trim()) throw new Error('The file is empty.')
  if (text.length > REFERENCE_DOC_MAX_CHARS) throw new Error(tooLarge)
  return { name: basename(path).slice(0, 255), text }
}

import type { JobReferenceDoc } from '@shared/jobs/reference-doc'
import { isUnsortedJob, UNSORTED_REFERENCE_DOC_MESSAGE } from '@shared/jobs/unsorted'
import { getDb } from '../../index'

/** The job's reference document, or null when it has none. */
export function getJobReferenceDoc(jobId: number): JobReferenceDoc | null {
  const row = getDb()
    .prepare(
      'SELECT name, text, imported_at AS importedAt FROM job_reference_docs WHERE job_id = ?',
    )
    .get(jobId) as JobReferenceDoc | undefined
  return row ?? null
}

/** Replaces the job's reference document. Callers validate first. The Unsorted bucket takes
 *  none (it holds unrelated calls), as with the resume. */
export function setJobReferenceDoc(jobId: number, name: string, text: string): JobReferenceDoc {
  const db = getDb()
  const job = db.prepare('SELECT name FROM jobs WHERE id = ?').get(jobId) as
    { name: string } | undefined
  if (!job) throw new Error('Job not found.')
  if (isUnsortedJob(job)) throw new Error(UNSORTED_REFERENCE_DOC_MESSAGE)
  db.prepare(
    `INSERT INTO job_reference_docs (job_id, name, text) VALUES (?, ?, ?)
     ON CONFLICT(job_id) DO UPDATE SET name = excluded.name, text = excluded.text,
       imported_at = datetime('now')`,
  ).run(jobId, name, text)
  return getJobReferenceDoc(jobId)!
}

export function removeJobReferenceDoc(jobId: number): void {
  getDb().prepare('DELETE FROM job_reference_docs WHERE job_id = ?').run(jobId)
}

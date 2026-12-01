import { useEffect, useState } from 'react'
import { REFERENCE_DOC_MAX_CHARS, type JobReferenceDoc as Doc } from '@shared/jobs/reference-doc'
import { errorText } from '../../../lib/ipc-error'
import { formatWhen } from '../../../lib/format/format-time'

/**
 * The job's local reference document. Nothing reads a file until the Import/Replace button is
 * clicked; mount only reads what is already saved. New meetings freeze the saved text at
 * Start; meetings already running keep theirs.
 */
export function JobReferenceDoc({ jobId }: { jobId: number }): React.JSX.Element {
  const [doc, setDoc] = useState<Doc | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    window.sanas.jobs
      .getReferenceDoc(jobId)
      .then((saved) => active && setDoc(saved))
      .catch((e) => active && setError(errorText(e)))
    return () => {
      active = false
    }
  }, [jobId])

  const run = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  const importDoc = (): Promise<void> =>
    run(async () => {
      const imported = await window.sanas.jobs.importReferenceDoc(jobId)
      if (imported) setDoc(imported) // cancelled: keep what was saved
    })
  const remove = (): Promise<void> =>
    run(async () => {
      await window.sanas.jobs.removeReferenceDoc(jobId)
      setDoc(null)
    })

  return (
    <section className="card job-reference-doc">
      <h2>Reference doc</h2>
      <p className="muted">
        Optional. Pick a local .txt or .md file (up to{' '}
        {REFERENCE_DOC_MAX_CHARS.toLocaleString('en-US')} characters) when the job's background
        changes. It is read only when you click the button, saved here, and frozen into each new
        meeting for this job at Start; meetings already started keep theirs.
      </p>
      {doc ? (
        <p>
          <strong>{doc.name}</strong> · {doc.text.length.toLocaleString('en-US')} characters ·
          Imported {formatWhen(doc.importedAt)}
        </p>
      ) : (
        <p className="muted">No reference doc imported.</p>
      )}
      <button className="btn" disabled={busy} onClick={() => void importDoc()}>
        {doc ? 'Replace…' : 'Import…'}
      </button>{' '}
      {doc && (
        <button className="btn" disabled={busy} onClick={() => void remove()}>
          Remove
        </button>
      )}
      <p role="alert">{error}</p>
    </section>
  )
}

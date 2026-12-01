/** A job's local reference document (.txt/.md the owner imports by hand). */
export const REFERENCE_DOC_MAX_CHARS = 60_000

export interface JobReferenceDoc {
  name: string
  text: string
  /** ISO-ish SQLite UTC timestamp (`YYYY-MM-DD HH:MM:SS`). */
  importedAt: string
}

/** v16: one optional local reference document per job (extracted text and file name only; never
 *  the source path). Start reads it once into the meeting's frozen system prompt. Frozen
 *  migration: the 60000 mirrors REFERENCE_DOC_MAX_CHARS when it shipped. */
export const jobReferenceDocSchema = `
CREATE TABLE job_reference_docs (
  job_id INTEGER PRIMARY KEY REFERENCES jobs(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 255),
  text TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 60000),
  imported_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`

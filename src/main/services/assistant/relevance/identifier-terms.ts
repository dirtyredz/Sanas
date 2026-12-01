// Committed curation for the reference-doc identifier gate (doc-identifiers.ts). Owner ruling
// (docs/DECISIONS.md, "A2 gate (c)"): the reference document is background, never a topic, so it
// opens only when the exchange names one of the doc's own identifiers. Shape rules alone cannot
// tell a platform name said in every meeting (ATLAS) from a subject identifier (Boomi), so these
// lists curate the derived set. Additions apply only when the document itself contains them.

/** Generic technology, vendor and organisation words a work meeting says in passing: never an
 *  identifier, whatever their shape in the document. */
export const GENERIC_TERMS: readonly string[] = `
api apis json jsonb yaml xml csv http https rest url urls uri uuid uuids id ids ui ux sdk cli
sql postgres postgresql mysql sqlite redis kafka docker kubernetes git github gitlab jira
confluence sharepoint teams outlook excel word powerpoint onedrive microsoft azure aws gcp
google amazon openai anthropic claude chatgpt gpt llm llms ai ml rai mcp rag langchain
langgraph landgraf graph python java javascript typescript react node fastapi flask django
pydantic oauth oauth2 jwt saml sso tls ssl tcp dns vpn env dev prod uat qa staging readme
markdown docx pdf databricks snowflake spark entra okta
basic center centre story nuclear asset suite enhancement spike
`
  .split(/\s+/)
  .filter(Boolean)

/** Platform names the job's meetings say constantly; the job's own name and company line are
 *  excluded the same way at Start. A candidate naming one of these is not an identifier. */
export const PLATFORM_TERMS: readonly string[] = [
  'ATLAS',
  'WPC',
  'Work Package Creator',
  'work standards',
]

/** Subject words no shape rule finds (or finds only in one spelling): their spoken forms are
 *  part of the pattern. A space means an optional separator ("write back" = writeback); '|'
 *  adds spellings heard or typed for the same term (the first is the one the doc must hold). */
export const SUBJECT_TERMS: readonly string[] = [
  'write back',
  'AS9',
  'emergent|emergant',
  'Apigee',
  'Boomi',
  'NxA',
  'NextAxiom',
  'X-NxA-Service',
  'attest',
  'OLE',
  'versionNum',
  '7200',
  '119999',
]

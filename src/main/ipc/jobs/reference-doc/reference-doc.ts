import { BrowserWindow, dialog, ipcMain } from 'electron'
import { IPC } from '@shared/ipc'
import {
  getJobReferenceDoc,
  removeJobReferenceDoc,
  setJobReferenceDoc,
} from '../../../db/repos/job/job-reference-doc'
import { importReferenceDocFile } from '../../../services/jobs/reference-doc/import-file'
import { requireId } from '../../validate'
import { requireLibrarySender } from '../validate'

/** A job's reference doc. The file is read only here, on the explicit Import click: main's
 *  native picker supplies the path; the renderer never names one. */
export function registerJobReferenceDocIpc(): void {
  ipcMain.handle(IPC.JobsGetReferenceDoc, (e, jobId: unknown) => {
    requireLibrarySender(e)
    return getJobReferenceDoc(requireId(jobId, 'job id'))
  })
  ipcMain.handle(IPC.JobsRemoveReferenceDoc, (e, jobId: unknown) => {
    requireLibrarySender(e)
    removeJobReferenceDoc(requireId(jobId, 'job id'))
  })
  ipcMain.handle(IPC.JobsImportReferenceDoc, async (e, jobId: unknown) => {
    requireLibrarySender(e)
    const id = requireId(jobId, 'job id')
    const parent = BrowserWindow.fromWebContents(e.sender)
    if (!parent) throw new Error('File picker window is unavailable.')
    const result = await dialog.showOpenDialog(parent, {
      title: 'Choose a reference document',
      properties: ['openFile'],
      filters: [{ name: 'Text or Markdown', extensions: ['txt', 'md'] }],
    })
    if (result.canceled || !result.filePaths[0]) return null
    const { name, text } = await importReferenceDocFile(result.filePaths[0])
    return setJobReferenceDoc(id, name, text)
  })
}

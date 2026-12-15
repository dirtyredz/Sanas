import { afterEach, expect, it, vi } from 'vitest'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { SpeakerEditor } from './SpeakerEditor'

type Props = { children?: ReactNode; onBlur?: (e: { target: { value: string } }) => void }
function nodes(node: ReactNode): ReactElement<Props>[] {
  if (Array.isArray(node)) return node.flatMap(nodes)
  if (!isValidElement<Props>(node)) return []
  return [node, ...nodes(node.props.children)]
}
afterEach(() => vi.unstubAllGlobals())

it('live (merge off) offers rename only and saves the name against the live meeting', async () => {
  const renameSpeaker = vi.fn(async () => undefined)
  vi.stubGlobal('window', { sanas: { meetings: { renameSpeaker } } })
  const onChanged = vi.fn()
  const props = { meetingId: 83, speakers: [0, 2], names: new Map([[2, 'Robin']]), onChanged }
  const live = nodes(SpeakerEditor({ ...props, merge: false }))
  expect(live.filter((n) => n.type === 'select')).toHaveLength(0)
  const inputs = live.filter((n) => n.type === 'input')
  expect(inputs).toHaveLength(2)
  inputs[0].props.onBlur!({ target: { value: 'Brandon' } })
  await vi.waitFor(() => expect(onChanged).toHaveBeenCalled())
  expect(renameSpeaker).toHaveBeenCalledWith(83, 0, 'Brandon')
  // the saved-meeting editor keeps merge
  expect(nodes(SpeakerEditor(props)).filter((n) => n.type === 'select')).toHaveLength(2)
})

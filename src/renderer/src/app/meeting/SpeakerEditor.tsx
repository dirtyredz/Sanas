/** Rename (and, on a saved meeting, merge) the diarized speakers of a meeting. Live passes
 *  merge={false}: merging rewrites saved segments under the running transcript. */
export function SpeakerEditor({
  meetingId,
  speakers,
  names,
  onChanged,
  merge = true,
}: {
  meetingId: number
  speakers: number[]
  names: ReadonlyMap<number, string>
  onChanged: () => void
  merge?: boolean
}): React.JSX.Element | null {
  if (speakers.length === 0) return null
  return (
    <div className="speaker-editor">
      {speakers.map((sp) => (
        <span key={sp} className="speaker-row">
          <input
            key={names.get(sp) ?? ''}
            placeholder={`S${sp + 1}`}
            aria-label={`Name for speaker ${sp + 1}`}
            defaultValue={names.get(sp) ?? ''}
            onBlur={(e) =>
              window.sanas.meetings.renameSpeaker(meetingId, sp, e.target.value).then(onChanged)
            }
          />
          {merge && speakers.length > 1 && (
            <select
              value=""
              aria-label={`Merge speaker ${sp + 1} into`}
              title="Merge this speaker into another (fixes diarization drift)"
              onChange={(e) => {
                if (e.target.value === '') return
                window.sanas.meetings
                  .mergeSpeakers(meetingId, sp, Number(e.target.value))
                  .then(onChanged)
              }}
            >
              <option value="">merge into…</option>
              {speakers
                .filter((o) => o !== sp)
                .map((o) => (
                  <option key={o} value={o}>
                    {names.get(o) ?? `S${o + 1}`}
                  </option>
                ))}
            </select>
          )}
        </span>
      ))}
    </div>
  )
}

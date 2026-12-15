import { useEffect, useState } from 'react'
import type { SpeakerIdentityStatus } from '@shared/meeting/speaker-identity'

type ReadNames = (meetingId: number) => Promise<{ speaker: number; name: string }[]>
interface Known {
  meetingId: number
  names: Map<number, string>
}
const NONE: ReadonlyMap<number, string> = new Map()

/**
 * The live meeting's saved speaker names. Main reads the same rows for every suggestion
 * snapshot, so a rename made here reaches the next prompt without any extra plumbing. Names
 * only count for the meeting they were read for; a late reply after the meeting changed is
 * discarded.
 */
export function useLiveSpeakerNames(meetingId: number | null): {
  names: ReadonlyMap<number, string>
  reload: () => void
} {
  const [known, setKnown] = useState<Known | null>(null)
  const [version, setVersion] = useState(0)
  useEffect(
    () => loadSpeakerNames(meetingId, window.sanas.meetings.speakerNames, setKnown),
    [meetingId, version],
  )
  return { names: liveSpeakerNames(known, meetingId), reload: () => setVersion((v) => v + 1) }
}

export function liveSpeakerNames(
  known: Known | null,
  meetingId: number | null,
): ReadonlyMap<number, string> {
  return meetingId !== null && known?.meetingId === meetingId ? known.names : NONE
}

/** The effect body, exported for tests; returns the cleanup that discards a stale reply. */
export function loadSpeakerNames(
  meetingId: number | null,
  read: ReadNames,
  setKnown: (known: Known) => void,
): (() => void) | undefined {
  if (meetingId === null) return undefined
  let current = true
  read(meetingId)
    .then(
      (rows) =>
        current && setKnown({ meetingId, names: new Map(rows.map((r) => [r.speaker, r.name])) }),
    )
    .catch(() => undefined) // labels fall back to S1/S2, as main's snapshot does
  return () => {
    current = false
  }
}

/**
 * Diarized other-speaker IDs heard so far (never the owner's own voice), in label order. In mono
 * the owner is whoever main has pinned this session (the same ids the transcript labels use);
 * while a reconnect has left the owner's new voice unconfirmed, nobody is offered, since that
 * voice cannot be told apart from the other speakers until it is pinned.
 */
export function nameableSpeakers(
  lines: readonly { speaker: number; isUser: boolean }[],
  identity?: Pick<SpeakerIdentityStatus, 'identityNeedsConfirmation' | 'selectedSpeakerIds'>,
): number[] {
  if (identity?.identityNeedsConfirmation) return []
  const isOwner = (l: { speaker: number; isUser: boolean }): boolean =>
    identity ? identity.selectedSpeakerIds.includes(l.speaker) : l.isUser
  return [
    ...new Set(lines.filter((l) => l.speaker >= 0 && !isOwner(l)).map((l) => l.speaker)),
  ].sort((a, b) => a - b)
}

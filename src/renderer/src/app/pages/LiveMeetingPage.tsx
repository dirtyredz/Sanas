import { LiveSpeakerControls } from '../meeting/speakers/LiveSpeakerControls'
import { SpeakerEditor } from '../meeting/SpeakerEditor'
import { nameableSpeakers, useLiveSpeakerNames } from '../../lib/meeting/useLiveSpeakerNames'
import { useJobHasResume } from '../../lib/meeting/useJobHasResume'
import {
  contextDraftAfterStart,
  interviewChecked,
  meetingStartOptions,
} from '../../lib/meeting/start/start-selection'
import { MEETING_CONTEXT_MAX_CHARS } from '@shared/meeting/meeting-context'
import {
  rememberJob,
  selectionAfterReload,
  startableJobs,
} from '../../lib/meeting/start/job-choices'
import { startCapturedMeeting } from '../../lib/meeting/start/start-captured-meeting'
import { MeetingContextEditor } from '../../lib/meeting/context/MeetingContextEditor'
import { useEffect, useRef, useState } from 'react'
import type { Job, MeetingSource } from '@shared/types'
import { startCapture, type CaptureSession } from '../../audio/mic'
import { useTranscript } from '../../lib/meeting/useTranscript'
import { clockRunning } from '../../lib/meeting/meeting-state'
import { speakerDisplay } from '../../lib/format/speaker-label'
import { formatClock } from '../../lib/format/format-time'
import { errorText } from '../../lib/ipc-error'
import { IconLaptop, IconPeople } from '../../lib/icons'

const SOURCES: {
  value: MeetingSource
  label: string
  hint: string
  icon: () => React.JSX.Element
}[] = [
  {
    value: 'this-pc',
    label: 'This PC',
    hint: 'This PC requires the other participant to arrive through captured system output. Check the call output device.',
    icon: IconLaptop,
  },
  {
    value: 'elsewhere',
    label: 'Elsewhere',
    hint: 'Another laptop or in the room. Everyone comes through the mic — mark your own voice once it is heard.',
    icon: IconPeople,
  },
]

export function LiveMeetingPage({ visible = true }: { visible?: boolean }): React.JSX.Element {
  const { lines, state } = useTranscript()
  const { names: speakerNames, reload: reloadSpeakerNames } = useLiveSpeakerNames(state.meetingId)
  const micRef = useRef<CaptureSession | null>(null)
  const [source, setSource] = useState<MeetingSource>('elsewhere')
  const [sysAudio, setSysAudio] = useState(false)
  const [busy, setBusy] = useState(false)
  const [micError, setMicError] = useState('')
  const [notice, setNotice] = useState('')
  const [jobs, setJobs] = useState<Job[]>([])
  const [jobId, setJobId] = useState<number | ''>('')
  const choiceChanged = useRef(false)
  // the job's saved resume is snapshotted by main at Start; here only its presence matters,
  // to default Interview on. `interviewOverride` is the user's explicit choice, if any.
  const jobHasResume = useJobHasResume(jobId, visible)
  const [interviewOverride, setInterviewOverride] = useState<boolean | undefined>(undefined)
  const interview = interviewChecked(interviewOverride, jobHasResume)

  // Meeting context typed before Start. Local state on purpose: this page stays mounted across
  // tab switches and job changes, so the draft survives them (not an app restart); it is
  // cleared only once a Start is confirmed live, when the text lives with the meeting.
  const [contextDraft, setContextDraft] = useState('')
  const [elapsedMs, setElapsedMs] = useState(0)
  // set when Pause is pressed so the clock stops before main confirms (see clockRunning)
  const [pausing, setPausing] = useState(false)
  // elapsed counts listening time only: a pause folds the run so far into `banked`
  const banked = useRef(0)
  const runningSince = useRef(0)
  const scrollRef = useRef<HTMLDivElement>(null)

  const live = state.status === 'live'
  const paused = state.status === 'paused'
  const active = live || paused
  const ticking = clockRunning(state.status, pausing)

  useEffect(() => {
    if (!live) setPausing(false) // main confirmed (or the meeting ended): the request is settled
  }, [live])

  useEffect(() => {
    // this page stays mounted while hidden, so reload the jobs each time it is shown
    if (!visible) return
    window.sanas.jobs.list().then((all) => {
      const choices = startableJobs(all)
      setJobs(choices)
      // remember last-used job across sessions
      setJobId((current) =>
        selectionAfterReload(localStorage, choices, choiceChanged.current ? current : undefined),
      )
    })
    window.sanas.settings.get().then((s) => setSource(s.meetingSource))
  }, [visible])

  useEffect(() => {
    setInterviewOverride(undefined) // a different job starts from its own default
  }, [jobId])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
  }, [lines])

  // the clock runs only while ticking; pausing banks the run and stops it
  useEffect(() => {
    if (!ticking) return
    runningSince.current = Date.now()
    const t = setInterval(
      () => setElapsedMs(banked.current + (Date.now() - runningSince.current)),
      1000,
    )
    return () => {
      banked.current += Date.now() - runningSince.current
      setElapsedMs(banked.current)
      clearInterval(t)
    }
  }, [ticking])

  // the mic stops whenever we are not live — including a pause forced by main after a
  // lost connection, which the Pause button never ran
  useEffect(() => {
    if (!live && micRef.current) {
      micRef.current.stop()
      micRef.current = null
    }
  }, [live])
  useEffect(() => () => void micRef.current?.stop(), [])

  /** Opens the mic (and loopback in This PC mode) for the chosen source. */
  const capture = async (): Promise<CaptureSession> => {
    const settings = await window.sanas.settings.set({ meetingSource: source })
    return startCapture(settings.audioDeviceId, source === 'this-pc')
  }

  const start = async (): Promise<void> => {
    setBusy(true)
    setMicError('')
    setNotice('')
    banked.current = 0
    setElapsedMs(0)
    // held here, not in micRef, until main confirms the meeting: whatever is still in
    // this variable at the end was never adopted and has to be released, or the mic stays
    // open with nothing holding a reference to it
    let mic: CaptureSession | null = null
    try {
      // capture first — the meeting needs to know mono vs stereo (loopback)
      const opened = await startCapturedMeeting(
        source,
        (channels) =>
          window.sanas.meeting.start(
            jobId === '' ? undefined : jobId,
            channels,
            meetingStartOptions(interviewOverride, contextDraft),
          ),
        (st) => st.status === 'live',
      )
      mic = opened.capture
      const st = opened.result
      setContextDraft((draft) => contextDraftAfterStart(draft, st.status === 'live'))
      if (st.status === 'live') {
        setInterviewOverride(undefined) // the next meeting starts from the job's default
        micRef.current = mic
        setSysAudio(mic.channels === 2)
        if (source === 'this-pc' && mic.channels === 1) {
          setNotice(
            'System audio is unavailable, so this is mic-only: every voice is diarized. Mark your own voice below.',
          )
        }
        mic = null // adopted
      }
    } catch (e) {
      setMicError(errorText(e))
    } finally {
      await mic?.stop()
      setBusy(false)
    }
  }

  const pause = async (): Promise<void> => {
    setBusy(true)
    setPausing(true)
    try {
      await micRef.current?.stop()
      micRef.current = null
      await window.sanas.meeting.pause()
    } catch (e) {
      setPausing(false) // still live in main's eyes, so the clock goes on
      throw e
    } finally {
      setBusy(false)
    }
  }

  const resume = async (): Promise<void> => {
    setBusy(true)
    setMicError('')
    let mic: CaptureSession | null = null // released below unless main adopts it
    try {
      await micRef.current?.stop() // never leave one behind
      micRef.current = null
      mic = await capture()
      // main refuses a topology this meeting did not start with (loopback can fail
      // independently on any attempt), so tell it what we actually got
      const st = await window.sanas.meeting.resume(mic.channels)
      if (st.status === 'live') {
        await mic.activate()
        micRef.current = mic
        mic = null // adopted
        setSysAudio(micRef.current.channels === 2)
      }
      // still paused — the reason is in state.error, and the finally releases the mic
    } catch (e) {
      setMicError(errorText(e))
    } finally {
      await mic?.stop()
      setBusy(false)
    }
  }

  // The pause hotkey fired while paused. Main cannot reopen the mic, so the window runs the
  // same Resume as the button; `latest` keeps the handler on this render's state.
  const latest = useRef({ paused, busy, resume })
  latest.current = { paused, busy, resume }
  useEffect(
    () =>
      window.sanas.meeting.onResumeRequest(() => {
        if (latest.current.paused && !latest.current.busy) void latest.current.resume()
      }),
    [],
  )

  const stop = async (): Promise<void> => {
    setBusy(true)
    await micRef.current?.stop()
    micRef.current = null
    await window.sanas.meeting.stop()
    setBusy(false)
  }

  const sourceHint = SOURCES.find((s) => s.value === source)?.hint ?? ''

  return (
    <div className="live-page">
      <div className="live-toolbar">
        <h2>Live</h2>
        {!active && (
          <label title="Use your saved Interview profile for this meeting">
            <input
              type="checkbox"
              checked={interview}
              disabled={busy}
              onChange={(e) => setInterviewOverride(e.target.checked)}
            />{' '}
            Interview
          </label>
        )}
        <div className="segmented" role="radiogroup" aria-label="Where is the meeting?">
          {SOURCES.map(({ value, label, hint, icon: Icon }) => (
            <button
              key={value}
              role="radio"
              aria-checked={source === value}
              className={source === value ? 'active' : ''}
              disabled={active}
              title={hint}
              onClick={() => setSource(value)}
            >
              <Icon />
              {label}
            </button>
          ))}
        </div>
        {!active && (
          <button className="btn btn-primary" onClick={start} disabled={busy}>
            ● Start listening
          </button>
        )}
        {live && (
          <button className="btn btn-pause" onClick={pause} disabled={busy}>
            ❙❙ Pause
          </button>
        )}
        {paused && (
          <button className="btn btn-primary" onClick={resume} disabled={busy}>
            ▶ Resume
          </button>
        )}
        {active && (
          <button className="btn btn-stop" onClick={stop} disabled={busy}>
            ■ Stop
          </button>
        )}
        {active && (
          <span className="listening">
            <span className={`dot ${live ? 'live' : 'paused'}`} />
            {live ? (sysAudio ? 'mic + system audio' : 'mic only') : 'paused — nothing captured'}
            <span className="elapsed">{formatClock(elapsedMs)}</span>
          </span>
        )}
      </div>
      <div className="live-setup">
        <label className="field live-job">
          <span className="label">Job</span>
          <select
            value={jobId}
            disabled={active}
            aria-label="Job"
            onChange={(e) => {
              choiceChanged.current = true
              const value = e.target.value
              rememberJob(localStorage, value)
              setJobId(value === '' ? '' : Number(value))
            }}
          >
            <option value="">Unsorted</option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name}
              </option>
            ))}
          </select>
        </label>
        {state.meetingId !== null ? (
          <details className="card live-context">
            <summary>Meeting context</summary>
            <MeetingContextEditor meetingId={state.meetingId} />
          </details>
        ) : (
          <label className="field live-context">
            <span className="label">Meeting context</span>
            <textarea
              rows={3}
              maxLength={MEETING_CONTEXT_MAX_CHARS}
              value={contextDraft}
              disabled={busy}
              placeholder="Agenda, attendees, goals, talking points…"
              onChange={(e) => setContextDraft(e.target.value)}
            />
            <small>
              For this meeting only: saved with it at Start, and still editable from the overlay’s
              Context while it runs.
            </small>
          </label>
        )}
      </div>
      {!active && (
        <p className="muted source-hint">
          {sourceHint}{' '}
          {jobId === ''
            ? 'Unsorted meetings start without a resume.'
            : jobHasResume
              ? "This job's saved resume will be attached."
              : 'This job has no saved resume (add one on its Resume tab in Jobs).'}
        </p>
      )}

      {micError && <p className="notice warn">{micError}</p>}
      {state.error && <p className="notice warn">{state.error}</p>}
      {state.automaticAnswerWarning && (
        <p className="notice warn">{state.automaticAnswerWarning}</p>
      )}
      {state.captureWarning && <p className="notice warn">{state.captureWarning}</p>}
      {notice && <p className="notice warn">{notice}</p>}

      {active && state.speakerIdentity && (
        <LiveSpeakerControls
          identity={state.speakerIdentity}
          heardIds={lines.map((line) => line.speaker)}
        />
      )}
      {active && state.meetingId !== null && (
        <SpeakerEditor
          meetingId={state.meetingId}
          speakers={nameableSpeakers(lines, state.speakerIdentity?.selectedSpeakerIds)}
          names={speakerNames}
          onChanged={reloadSpeakerNames}
          merge={false}
        />
      )}

      <div className="transcript" ref={scrollRef}>
        {lines.length === 0 && (
          <p className="empty">
            {live
              ? 'Listening — say something…'
              : paused
                ? 'Paused. Resume when you are ready.'
                : 'Start listening to see the live transcript.'}
          </p>
        )}
        {lines.map((l, i) => {
          const isUser = state.speakerIdentity
            ? state.speakerIdentity.selectedSpeakerIds.includes(l.speaker)
            : l.isUser
          return (
            <p key={i} className={`line ${l.interim ? 'interim' : ''}`}>
              <span className="ts">{formatClock(l.tStartMs)}</span>
              <span className={`who ${isUser ? 'me' : ''}`}>
                {l.speaker >= 0 || isUser ? speakerDisplay(l.speaker, isUser, speakerNames) : ''}
              </span>
              <span className="text">{l.text}</span>
            </p>
          )
        })}
      </div>
    </div>
  )
}

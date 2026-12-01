/** v17: the meeting's frozen assistance mode (shared/meeting/assistance-mode.ts), written once
 *  by `createMeeting` at Start. The row cannot otherwise tell an explicit Interview choice with
 *  no resume or profile from a work meeting. Existing meetings are backfilled from the signals
 *  they kept (Mock, a resume or profile snapshot); an explicit choice made before this column
 *  existed is not recoverable. Reads go through `getMeetingGrounding`. */
export const meetingAssistanceModeSchema = `
  ALTER TABLE meetings ADD COLUMN assistance_mode TEXT NOT NULL DEFAULT 'work'
    CHECK (assistance_mode IN ('work', 'interview'));
  UPDATE meetings SET assistance_mode = 'interview'
    WHERE practice = 1 OR resume_text != '' OR interview_profile != '';
`

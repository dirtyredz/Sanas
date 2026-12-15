export const LOCAL_SHORTCUTS = [
  { keys: 'Ctrl+1', action: 'Focus Suggestions', target: 'suggestions' },
  { keys: 'Ctrl+2', action: 'Focus Agent chat', target: 'chat' },
  { keys: 'Ctrl+3', action: 'Screen capture choices', target: 'capture' },
  { keys: 'Ctrl+6', action: 'Meeting context', target: 'context' },
  { keys: 'Ctrl+,', action: 'Overlay preferences', target: 'preferences' },
  { keys: 'Esc', action: 'Close popover or release focus', target: 'escape' },
] as const

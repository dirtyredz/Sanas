import type { MeetingState } from '@shared/types'
import { IconOverlay } from '../../lib/icons'
import { describeMeetingStatus } from '../../lib/meeting/meeting-status'
import { NAV, type Page } from './pages'

/** The quiet bubble: the app's mark, same geometry as build/icon.svg. */
function BrandMark(): React.JSX.Element {
  return (
    <svg className="brand-mark" viewBox="0 0 1024 1024" aria-hidden="true">
      <rect className="brand-mark-tile" width="1024" height="1024" rx="230" />
      <path
        className="brand-mark-bubble"
        d="M250 250H774A60 60 0 0 1 834 310V610A60 60 0 0 1 774 670H500L330 820V670H250A60 60 0 0 1 190 610V310A60 60 0 0 1 250 250Z"
      />
      <path className="brand-mark-bars" d="M350 400V520M450 370V550M550 420V500M650 450V470" />
    </svg>
  )
}

/** The library window's top bar: identity, page navigation, the meeting status and the
 *  overlay toggle with its global hotkey. */
export function AppHeader({
  page,
  onNavigate,
  meeting,
  overlayHotkey,
  onToggleOverlay,
}: {
  page: Page
  onNavigate: (page: Page) => void
  meeting: Pick<MeetingState, 'status' | 'error' | 'captureWarning'>
  overlayHotkey: string
  onToggleOverlay: () => void
}): React.JSX.Element {
  const status = describeMeetingStatus(meeting)
  return (
    <header className="app-header">
      <div className="brand">
        <BrandMark />
        <span className="brand-name">Sanas</span>
      </div>
      <nav className="app-nav" aria-label="Pages">
        {NAV.map(({ page: p, label, icon: Icon }) => (
          <button
            key={p}
            type="button"
            className={`app-nav-item${page === p ? ' active' : ''}`}
            aria-current={page === p ? 'page' : undefined}
            title={label}
            onClick={() => onNavigate(p)}
          >
            <Icon />
            <span className="app-nav-label">{label}</span>
          </button>
        ))}
      </nav>
      <div className="app-header-actions">
        <button
          type="button"
          className={`meeting-pill meeting-pill--${status.tone}`}
          title={`${status.detail} Open Live.`}
          onClick={() => onNavigate('live')}
        >
          <span className={`dot ${status.tone}`} aria-hidden="true" />
          <span role="status">{status.label}</span>
        </button>
        <button
          type="button"
          className="btn btn-sm overlay-toggle"
          title="Show or hide the overlay"
          onClick={onToggleOverlay}
        >
          <IconOverlay />
          <span className="overlay-toggle-label">Overlay</span>
          {overlayHotkey && <kbd className="kbd">{overlayHotkey}</kbd>}
        </button>
      </div>
    </header>
  )
}

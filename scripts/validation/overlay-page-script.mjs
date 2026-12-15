// Source injected into the overlay page by the steering probe. Timestamps come from the renderer
// clock, aligned to frames (requestAnimationFrame) so they match what the owner can read.
// Suggestion and chat text never leave the page: only a hash signature and lengths are kept.
// Each Enter is tied to its own answer: the first REQUESTED answer (not a Whisper or Next point)
// whose data-answer-id is newer than every id on the page when the probe armed. Its first
// readable selected frame is the timing; a concurrent automatic arrival never counts.
export const PAGE_SCRIPT = `(() => {
  if (window.__steer) return true
  const q = (s) => document.querySelector(s)
  const hash = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return h }
  const area = () => q('.overlay-composer textarea')
  const idOf = (v) => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null }
  const AUTOMATIC = ['Whisper', 'Next point']
  const suggestion = () => {
    const box = q('.suggestion-content')
    const text = box ? box.innerText.trim() : ''
    const idx = (q('.suggestion-index') || {}).textContent || ''
    const labelEl = box ? box.querySelector('.suggestion-label, .ov-visually-hidden') : null
    const label = labelEl ? (labelEl.textContent || '').trim() : ''
    return {
      sig: idx + '|' + text.length + '|' + hash(text),
      readable: text.length >= 20 && !(box && box.querySelector('.ov-message--error')),
      id: box ? idOf(box.getAttribute('data-answer-id')) : null,
      requested: label !== '' && !AUTOMATIC.includes(label),
    }
  }
  const maxKnownId = () => {
    const ids = [...document.querySelectorAll('[data-answer-id], [data-target-id]')].map((el) => idOf(el.getAttribute('data-answer-id') ?? el.getAttribute('data-target-id')))
    const own = suggestion().id
    return Math.max(-1, own ?? -1, ...ids.filter((n) => n !== null))
  }
  const turnNodes = () => document.querySelectorAll('.chat-thread .chat-turn')
  const s = { t0: null, ackAt: null, sugAt: null, replyAt: null, replyLen: 0, armed: false, base: '', baseTurns: 0, baseMaxId: -1, answerId: null }
  const check = (now) => {
    if (!s.armed || s.t0 === null) return
    const ta = area()
    const send = q('.composer-send')
    const turns = turnNodes()
    if (s.ackAt === null && ((ta && ta.readOnly) || (send && send.getAttribute('aria-busy')) || turns.length > s.baseTurns)) s.ackAt = now
    const sg = suggestion()
    if (s.answerId === null && sg.requested && sg.id !== null && sg.id > s.baseMaxId) s.answerId = sg.id
    if (s.sugAt === null && sg.readable && sg.id !== null && sg.id === s.answerId) s.sugAt = now
    const last = turns[turns.length - 1]
    if (s.replyAt === null && turns.length > s.baseTurns && last) {
      const reply = last.querySelector('.chat-reply')
      const text = reply ? reply.innerText.trim() : ''
      if (text.length > 0 && !last.querySelector('.updating') && !last.querySelector('.ov-message--error')) { s.replyAt = now; s.replyLen = text.length }
    }
  }
  const schedule = () => requestAnimationFrame((now) => check(now))
  new MutationObserver(schedule).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true })
  document.addEventListener('keydown', (e) => {
    if (s.armed && s.t0 === null && e.key === 'Enter' && e.target === area()) s.t0 = performance.now()
  }, true)
  window.__steer = {
    arm() { Object.assign(s, { t0: null, ackAt: null, sugAt: null, replyAt: null, replyLen: 0, armed: true, base: suggestion().sig, baseTurns: turnNodes().length, baseMaxId: maxKnownId(), answerId: null }) },
    get() { return { ...s, complete: s.t0 !== null && s.ackAt !== null && s.sugAt !== null && s.replyAt !== null } },
    suggestionState() { const sg = suggestion(); const box = q('.suggestion-content'); return { sig: sg.sig, readable: sg.readable, length: box ? box.innerText.trim().length : 0 } },
    live() { const ta = area(); return !!ta && !ta.disabled },
    idle() { const ta = area(); return !!ta && !ta.readOnly && !document.querySelector('.chat-thread .updating') },
    composerEmpty() { const ta = area(); return !!ta && ta.value === '' },
    turns() { return turnNodes().length },
    rect(sel) {
      const el = q(sel)
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    },
    compact() {
      const inView = (sel) => { const el = q(sel); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1 }
      return {
        viewport: window.innerWidth + 'x' + window.innerHeight,
        ...this.layoutCounts(),
        actionsReachable: inView('.overlay-composer textarea') && inView('.composer-send') && inView('[aria-label="Add note"]'),
      }
    },
    rectByText(sel, text) {
      const el = [...document.querySelectorAll(sel)].find((e) => e.textContent.trim() === text)
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    },
    pinTexts() { return [...document.querySelectorAll('.pin-popover .context-actions > span')].map((e) => e.textContent) },
    pinPopoverText() { const d = q('[aria-label="Pinned context"]'); return d ? d.innerText : null },
    layoutCounts() {
      const shown = (sel) => [...document.querySelectorAll(sel)].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 })
      return {
        primaryPanes: shown('section[aria-label="Suggestions"], section[aria-label="Agent chat"]').length,
        transcriptSurfaces: shown('[aria-label*="ranscript" i], [class*="transcript" i]').length,
      }
    },
    async layout() {
      const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const selectedId = () => { const b = q('.suggestion-content'); return b ? b.getAttribute('data-answer-id') : null }
      const forward = () => q('[aria-label="Next answer"]') || q('.new-answer')
      const go = async (btn) => {
        const target = btn.getAttribute('data-target-id')
        btn.click()
        await frames()
        return target ? selectedId() === target : null
      }
      let selectionChanged = null
      const prev = q('[aria-label="Previous answer"]')
      const next = forward()
      if (prev && !prev.disabled) {
        selectionChanged = await go(prev)
        const back = forward()
        if (back && !back.disabled) back.click()
      } else if (next && !next.disabled) {
        selectionChanged = await go(next)
      }
      await frames()
      const ta = area()
      if (ta) ta.focus()
      return {
        ...this.layoutCounts(),
        navigationReturnsToTyping: !!ta && document.activeElement === ta,
        navigationSelectionChanged: selectionChanged,
      }
    },
  }
  return true
})()`

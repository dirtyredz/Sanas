// Minimal Chrome DevTools Protocol client over the global WebSocket (Node >= 22). Loopback only.

export const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export async function findTarget(port, urlPart, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`)
      const hit = (await res.json()).find((t) => t.type === 'page' && t.url.includes(urlPart))
      if (hit) return hit
    } catch {
      /* debug port not up yet */
    }
    await pause(1000)
  }
  return null
}

export async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true })
    ws.addEventListener('error', () => reject(new Error('CDP connection failed')), { once: true })
  })
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data)
    const slot = pending.get(msg.id)
    if (!slot) return
    pending.delete(msg.id)
    if (msg.error) slot.reject(new Error(msg.error.message))
    else slot.resolve(msg.result)
  })
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const n = ++id
      pending.set(n, { resolve, reject })
      ws.send(JSON.stringify({ id: n, method, params }))
    })
  const evaluate = async (expression) => {
    const out = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    })
    if (out.exceptionDetails) throw new Error('Page script failed: ' + out.exceptionDetails.text)
    return out.result.value
  }
  const key = (type, extra) => send('Input.dispatchKeyEvent', { type, ...extra })
  return {
    send,
    evaluate,
    close: () => ws.close(),
    insertText: (text) => send('Input.insertText', { text }),
    pressEnter: async () => {
      const k = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 }
      await key('rawKeyDown', k)
      await key('keyUp', k)
    },
    click: async (x, y) => {
      const m = { x, y, button: 'left', clickCount: 1 }
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...m })
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...m })
    },
    screenshot: async () =>
      Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
  }
}

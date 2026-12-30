export const STATUS_URL = 'https://status.deepseek.com/'

/** 从 Next.js flight payload 取出 active_changes；结构不认识就抛错，绝不当作“无事件”。 */
export function parseActiveChanges(html) {
  const re = /self\.__next_f\.push\(\[1,\s*("[^"\\]*(?:\\[\s\S][^"\\]*)*")\]\)/g
  const flight = [...html.matchAll(re)].map(m => JSON.parse(m[1])).join('')
  const key = /"active_changes"\s*:\s*/.exec(flight)
  if (!key) throw new Error('active_changes not found')
  const start = key.index + key[0].length
  if (flight[start] !== '[') throw new Error('active_changes is not an array: ' + flight.slice(start, start + 40))
  let depth = 0, quoted = false
  for (let i = start; i < flight.length; i++) {
    const c = flight[i]
    if (quoted) { if (c === '\\') i++; else if (c === '"') quoted = false }
    else if (c === '"') quoted = true
    else if (c === '[' || c === '{') depth++
    else if ((c === ']' || c === '}') && --depth === 0) return JSON.parse(flight.slice(start, i + 1))
  }
  throw new Error('active_changes is truncated')
}

/** 唯一的状态映射：取最新一条未解决事件，决定级别与标题。 */
export function mapStatus(changes, now = Date.now()) {
  const stamp = c => Math.max(0, ...[c.start_at_seconds, ...(c.updates ?? []).map(u => u.at_seconds)]
    .filter(s => Number.isFinite(s) && s * 1000 <= now))
  const open = changes.map(c => {
    if (!c || typeof c.status !== 'string') throw new Error('unknown change shape')
    return c
  }).filter(c => c.status !== 'resolved' && c.status !== 'completed')
    .sort((a, b) => stamp(b) - stamp(a))
  const latest = open[0]
  if (!latest) return { level: 'ok', title: null }
  const level = { investigating: 'down', identified: 'down', monitoring: 'degraded', scheduled: 'degraded', ongoing: 'degraded' }[latest.status]
  if (!level) throw new Error('unknown status: ' + latest.status)
  return { level, title: typeof latest.title === 'string' ? latest.title : null }
}

export function createPoller({ intervalMs, fetchImpl = fetch, now = Date.now, warn = () => {} }) {
  let good = null, failed = false, timer, stopped = false
  const abort = new AbortController()
  async function refresh() {
    try {
      const res = await fetchImpl(STATUS_URL, {
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(10000)]),
        headers: { accept: 'text/html' }, cache: 'no-store',
      })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      good = { ...mapStatus(parseActiveChanges(await res.text()), now()), at: now() }
      failed = false
    } catch (error) {
      failed = true
      if (!stopped) warn('deepseek-status: ' + error.message)
    }
  }
  async function loop() {
    await refresh()
    if (!stopped) timer = setTimeout(loop, intervalMs)
  }
  return {
    refresh, start: loop,
    stop() { stopped = true; clearTimeout(timer); abort.abort() },
    snapshot() {
      const base = { pollIntervalMs: intervalMs, stale: failed }
      if (!good) return { ...base, level: 'unknown', title: null, ageMs: null }
      const ageMs = Math.max(0, now() - good.at)
      // 过期的“正常”不可信：超过 max(10 分钟, 3 个周期) 降为未知
      const expired = failed && good.level === 'ok' && ageMs > Math.max(600000, intervalMs * 3)
      return { ...base, level: expired ? 'unknown' : good.level, title: good.title, ageMs }
    },
  }
}

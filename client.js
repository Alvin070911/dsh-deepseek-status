window.__ModuleLoader__.load({
  id: 'dsh-deepseek-status',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const LOOK = {
      ok: ['正常', 'success-primary'], degraded: ['降级', 'warn-primary'],
      down: ['异常', 'error-primary'], unknown: ['未知', null],
    }

    function createStore() {
      let state = { level: 'unknown', title: null, ageMs: null, stale: false, receivedAt: Date.now() }
      let timer, stopped = false
      const listeners = new Set(), abort = new AbortController()
      const emit = next => { state = next; listeners.forEach(f => f()) }
      async function poll() {
        let wait = 5000
        try {
          const res = await fetch(new URL('deepseek-status/snapshot', document.baseURI),
            { signal: AbortSignal.any([abort.signal, AbortSignal.timeout(8000)]), cache: 'no-store' })
          if (!res.ok) throw new Error('HTTP ' + res.status)
          const data = await res.json()
          if (!Object.hasOwn(LOOK, data.level)) throw new Error('bad snapshot')
          emit({ ...data, receivedAt: Date.now() })
          if (data.ageMs !== null || data.stale) wait = data.pollIntervalMs
        } catch {
          const age = state.ageMs === null ? 0 : state.ageMs + Date.now() - state.receivedAt
          const expired = state.level === 'ok' && age > 600000
          emit({ ...state, stale: true, level: expired ? 'unknown' : state.level })
          wait = 60000
        }
        if (!stopped) timer = setTimeout(poll, wait)
      }
      void poll()
      return {
        get: () => state,
        subscribe(f) { listeners.add(f); return () => listeners.delete(f) },
        stop() { stopped = true; clearTimeout(timer); abort.abort() },
      }
    }

    // 读取会话标题栏的位置，把控件放在它下方左侧；没有会话面板时隐藏
    function useAnchor() {
      const [pos, setPos] = React.useState(null)
      React.useEffect(() => {
        let frame = 0, watched = null
        const resize = new ResizeObserver(() => schedule())
        function measure() {
          frame = 0
          const header = document.querySelector('[data-conversation-header-leading]')?.parentElement
          if (header !== watched) {
            resize.disconnect()
            watched = header
            if (header) { resize.observe(header); resize.observe(document.body) }
          }
          const r = header?.getBoundingClientRect()
          const next = r && r.width ? { left: Math.round(r.left) + 12, top: Math.round(r.bottom) + 8 } : null
          setPos(old => old?.left === next?.left && old?.top === next?.top ? old : next)
        }
        function schedule() { if (!frame) frame = requestAnimationFrame(measure) }
        const mutation = new MutationObserver(schedule)
        mutation.observe(document.body, { childList: true, subtree: true })
        window.addEventListener('resize', schedule)
        document.addEventListener('transitionend', schedule, true)
        measure()
        return () => {
          cancelAnimationFrame(frame); resize.disconnect(); mutation.disconnect()
          window.removeEventListener('resize', schedule)
          document.removeEventListener('transitionend', schedule, true)
        }
      }, [])
      return pos
    }

    function Widget({ store }) {
      const s = React.useSyncExternalStore(store.subscribe, store.get)
      const pos = useAnchor()
      const [open, setOpen] = React.useState(false)
      const [, tick] = React.useState(0)
      const root = React.useRef(null), button = React.useRef(null)
      React.useEffect(() => {
        const id = setInterval(() => tick(n => n + 1), 30000)
        return () => clearInterval(id)
      }, [])
      React.useEffect(() => { if (!pos) setOpen(false) }, [pos])
      React.useEffect(() => {
        if (!open) return
        const outside = e => { if (!root.current?.contains(e.target)) setOpen(false) }
        const esc = e => {
          if (e.key !== 'Escape') return
          e.preventDefault(); e.stopPropagation() // 避免 Esc 同时触发宿主快捷键
          setOpen(false); button.current?.focus()
        }
        document.addEventListener('pointerdown', outside, true)
        window.addEventListener('keydown', esc, true)
        return () => {
          document.removeEventListener('pointerdown', outside, true)
          window.removeEventListener('keydown', esc, true)
        }
      }, [open])
      if (!pos) return null

      const [word, token] = LOOK[s.level]
      const color = token ? `var(--dsw-alias-state-${token})` : 'var(--dsw-alias-label-tertiary)'
      const minutes = s.ageMs === null ? null : Math.floor((s.ageMs + Date.now() - s.receivedAt) / 60000)
      const updated = minutes === null ? '尚未成功读取' : minutes < 1 ? '更新于 不到 1 分钟前' : `更新于 ${minutes} 分钟前`
      const surface = { background: 'var(--dsw-alias-bg-base)', border: '0.5px solid var(--dsw-alias-border-l2)', color: 'var(--dsw-alias-label-primary)' }
      return h('div', { ref: root, style: { position: 'fixed', ...pos, fontSize: 12, lineHeight: '18px', WebkitAppRegion: 'no-drag' } },
        h('button', {
          ref: button, type: 'button', 'aria-expanded': open,
          'aria-label': `DeepSeek 服务状态：${word}${s.stale ? '（数据可能过期）' : ''}`,
          onClick: () => setOpen(v => !v),
          style: { ...surface, display: 'flex', alignItems: 'center', gap: 6, padding: '2px 9px', borderRadius: 12, font: 'inherit', cursor: 'pointer' },
        },
        // 数据过期时显示空心圆
        h('span', { 'aria-hidden': true, style: { width: 9, height: 9, boxSizing: 'border-box', borderRadius: '50%', border: `2px solid ${color}`, background: s.stale ? 'transparent' : color } }),
        word),
        open && h('div', {
          role: 'dialog', 'aria-label': 'DeepSeek 服务状态',
          style: { ...surface, position: 'absolute', top: '100%', left: 0, marginTop: 6, padding: 12, borderRadius: 8,
            width: 240, maxWidth: `calc(100vw - ${pos.left + 36}px)`, boxShadow: '0 6px 20px rgb(0 0 0 / .16)', overflowWrap: 'anywhere' },
        },
        h('div', { style: { fontWeight: 600 } }, `DeepSeek 服务${word}`),
        h('div', { style: { color: 'var(--dsw-alias-label-tertiary)' } }, updated + (s.stale ? '（刷新失败）' : '')),
        s.title && h('div', { style: { marginTop: 8 } }, s.title),
        h('a', {
          href: 'https://status.deepseek.com/', target: '_blank', rel: 'noopener',
          style: { display: 'inline-block', marginTop: 8, color: 'var(--dsw-alias-state-business-primary)' },
        }, '查看状态页 ↗')))
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        let store
        ctx.effect(() => { store = createStore(); return () => store.stop() })
        ctx.slots.inject('shell.overlay', () => ctx.slots.register(
          { name: 'shell.overlay', id: 'deepseek-status' },
          () => h(Widget, { store })))
      },
    }
  },
})

import { createPoller } from './status.js'

export const inject = ['webServer']

export function apply(ctx, config = {}) {
  const raw = Number(config.pollIntervalMs ?? 60000)
  const intervalMs = Number.isFinite(raw) ? Math.min(3600000, Math.max(15000, raw)) : 60000
  // 配置变更会先执行清理再重新 apply，因此始终只有一个定时器
  ctx.effect(() => {
    const poller = createPoller({ intervalMs, warn: m => ctx.logger?.warn(m) })
    const dispose = ctx.webServer.register({
      kind: 'exact', path: '/deepseek-status/snapshot', auth: 'required',
      handler(req, res) {
        if (req.method !== 'GET') { res.writeHead(405, { allow: 'GET' }); res.end(); return }
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
        res.end(JSON.stringify(poller.snapshot()))
      },
    })
    void poller.start()
    return () => { poller.stop(); dispose() }
  })
}

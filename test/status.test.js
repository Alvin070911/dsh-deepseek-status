import test from 'node:test'
import assert from 'node:assert/strict'
import { parseActiveChanges, mapStatus, createPoller } from '../status.js'

const page = data => {
  const flight = `1:["$",null,${JSON.stringify(data)}]\n`
  const cut = 20 // 模拟跨 chunk 切分
  return [flight.slice(0, cut), flight.slice(cut)].map(p => `<script>self.__next_f.push([1,${JSON.stringify(p)}])</script>`).join('')
}
const change = (status, at, title = status) => ({ status, title, start_at_seconds: at })

test('解析与映射', () => {
  assert.deepEqual(parseActiveChanges(page({ active_changes: [change('monitoring', 1, 'a ] "b"')] }))[0].title, 'a ] "b"')
  assert.equal(mapStatus([]).level, 'ok')
  assert.equal(mapStatus([change('monitoring', 1), change('identified', 2)]).level, 'down')
  assert.equal(mapStatus([change('scheduled', 1)]).level, 'degraded')
  assert.throws(() => mapStatus([change('new-thing', 1)]))
  assert.throws(() => parseActiveChanges(page({})))
  assert.throws(() => parseActiveChanges(page({ active_changes: '$5' })))
})

test('失败时保留快照，过期的正常降为未知', async () => {
  let time = 1000, fail = false
  const poller = createPoller({ intervalMs: 60000, now: () => time,
    fetchImpl: async () => { if (fail) throw new Error('down'); return new Response(page({ active_changes: [] })) } })
  assert.equal(poller.snapshot().level, 'unknown')
  await poller.refresh()
  fail = true; time += 120000; await poller.refresh()
  assert.deepEqual([poller.snapshot().level, poller.snapshot().stale], ['ok', true])
  time += 600000
  assert.equal(poller.snapshot().level, 'unknown')
})

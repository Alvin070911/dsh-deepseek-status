// 联网检查真实页面能否解析：npm run probe
import { STATUS_URL, parseActiveChanges, mapStatus } from './status.js'
const changes = parseActiveChanges(await (await fetch(STATUS_URL)).text())
console.log(mapStatus(changes), changes)

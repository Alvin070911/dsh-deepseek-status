# dsh-deepseek-status

在 DSH Web 对话区左上角显示 DeepSeek 官方服务状态。点圆点看详情，点“查看状态页 ↗”才跳转。

## 安装
需要系统中有 pnpm（没有则先运行 `npm i -g pnpm`）。

    dsh plugin --profile web add github:Alvin070911/dsh-deepseek-status

安装后重启 `dsh web` 并刷新页面。卸载：`dsh plugin --profile web remove dsh-deepseek-status`

## 配置
`cordis.patch.yml` 中的 `pollIntervalMs`：默认 60000，超出 15000–3600000 会被收敛到边界。

## 定位方式
注册到 `shell.overlay`，用 `position: fixed` 放在会话标题栏下方 8px、左侧 12px。
位置来自 DOM 属性 `data-conversation-header-leading` 的父元素；它不是公开接口，DSH 改版后找不到时控件会隐藏。
没有会话面板时（如其他主页面）也会隐藏。

## 状态映射（status.js 的 mapStatus）
| 最新一条未解决事件 | 显示 |
|---|---|
| 无 | 绿 正常 |
| monitoring / scheduled / ongoing | 黄 降级 |
| investigating / identified | 红 异常 |
| 从未成功读取 | 灰 未知 |

“最新”按事件最近一次更新时间判断，所以较新的维护公告会盖过较早的未解决故障。

## 已知限制
- 上游页面结构变化（找不到 `active_changes`、不是数组、出现未知状态值）按读取失败处理：
  从未成功过显示“未知”；否则保留上次结果，圆点变空心。过期超过 max(10 分钟, 3 个周期) 的“正常”改为“未知”。
- 解析器按 Flashduty 公开 API 字段编写，尚未用状态页原始 HTML 验证。请先克隆本仓库并运行 `npm run probe`。
  如果无事件时上游返回 `null` 而不是 `[]`，插件会一直显示“未知”。
- 未提供 `conversation.view` 回退：它是切换式标签页，做不到常驻悬浮。`shell.overlay` 不存在时插件不显示。
- 未使用 `progressAnchor`（0.4.0-rc.2 源码中未找到）。版本限制由 `engines.dsh: ^0.4.0-rc.1` 声明，不含 0.4.1-alpha。
- 已在 DSH 0.4.0-rc.2 网页版用模拟数据验证加载和弹层开关；有聊天消息的会话、桌面版、状态页跳转未验证。窄窗口下控件可能压住聊天内容。
- 界面文字仅中文。

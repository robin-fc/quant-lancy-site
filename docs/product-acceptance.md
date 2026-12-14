# Quant Lancy 产品与验收

定位：可自托管、可复现的加密资产现货单向做多策略研究工具，不下实盘订单。

核心路径：模板或规则 JSON（可选用户模型解析自然语言）→检查编辑条件→演示/CSV/JSON/Binance 已收盘 OHLCV→本金、双边手续费与滑点→本地回测→权益/指标/交易→本地保存比较、完整 JSON 与 CSV 导出。

设计约束：基础功能不依赖帐号、数据库或密钥；AI 仅浏览器直连 OpenAI chat/completions 协议，不代理任意 URL，不自动降级模板。Key 仅内存，不导出。历史价格不发送模型。

算法约定：收盘信号下一根开盘成交；按收盘估值；末根强平费用进入权益；止损跳空按更差开盘、同根止盈止损均触发优先止损；不在平仓同根重新建仓。严格拒绝重复/无序/缺口/无时区时间及不合法 OHLCV，不静默修补。年化和波动指标仅研究用途，小样本不可外推。

参考：已联网核对 [Backtesting.py 仓库](https://github.com/kernc/backtesting.py)（AGPL-3.0）与[执行规则文档](https://kernc.github.io/backtesting.py/doc/backtesting/backtesting.html)，参考下一根开盘和双边成本的流程，未复制代码或引入依赖。[Binance 官方行情文档](https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints)用于核对 UTC、开盘时间唯一性与每页 1000 根限制。

初始检查：Git 工作区无修改；Next 16.2.4；已读本地 layouts/pages、metadata 文档；未发现多语言包或静态翻译裁剪，无新增翻译机制。原版本登录门槛、隐藏运营者 Key/模板降级、成交时点及强平权益将修复。

## 完成内容

- `/` 改为明确的策略研究入口；`/backtest` 为无登录本地工作台。支持模板、可读条件预览、严格校验的 JSON 规则编辑、可选自然语言解析、数据检查、费用/滑点/本金、本地回测、权益曲线、指标、交易分页、保存比较与导出恢复。
- CSV / JSON 导入、固定生成的合成数据、Binance 真实已收盘历史三种来源分开标记。拒绝重复、无序、缺口、无时区、无效高低价、布尔值冒充数值、CSV 重复表头/列数不齐。周期变化要求重新加载；修改输入不会改写原结果快照。
- 修正收盘信号成交延迟、买入费用预算、双边滑点和手续费、期末强平权益、最大回撤、平价 RSI。无亏损而有盈利时收益因子为 null，极端溢出年化为 null；不伪造为 0。
- 模型由用户填写服务商、HTTPS Base URL、模型与 Key，浏览器直连 OpenAI Chat Completions 协议，45 秒超时与取消。请求前校验配置；模型输出逐层重建受支持字段，拒绝执行代码。Key 仅内存且可清除，不提供持久化、不使用运营者默认 Key、不假装模板是 AI。
- 保留公开行情 API 与主流交易对行情页，修复旧页面响应字段不匹配和不存在的详情链接，新增刷新、筛选、取消与恢复指引。原帐号/策略/信号入口重定向工作台；旧模型代理返回 410。兼容的 Supabase API 保留但不参与基础路径。
- 建立 `/guide` 公开方法/隐私/来源/自托管说明、真实 title/description、canonical、OG/Twitter、1200×630 PNG、SoftwareApplication JSON-LD、robots/sitemap；本地编辑器 noindex，参数页和 API 排除抓取。统一通过 NEXT_PUBLIC_SITE_URL 生成站点源地址。
- 修复原 ESLint FlatCompat 与 Next 16 不兼容；移除构建时 Google Fonts 下载依赖。移除原 Vercel 信号 cron，未配置 CRON_SECRET 的旧 cron POST 返回 503。
- 新增 [MIT LICENSE](../LICENSE)、公开 `/license.txt` 和 [第三方来源说明](../THIRD_PARTY_NOTICES.md)。无新增运行依赖，无复制参考产品代码；真实行情及第三方依赖不受本仓库 MIT 许可覆盖。

## 检查结果（2026-12-14，Asia/Shanghai）

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| `npm run lint` | 通过，0 错误/警告 | [lint.log](lint.log) |
| `npm run test` | 13/13 通过 | [test.log](test.log) |
| `npm run build` | Next 16.2.4 Turbopack 通过，TypeScript 通过 | [build.log](build.log) |
| HTTP 页面/SEO/公开图片 | 200；canonical/OG 站点源一致，工作台 noindex、sitemap 排除编辑器；image/png 1200×630；再次解析最终生产 HTML，首页/方法/行情/工作台均含真实 PNG 的 OG 与 Twitter 标签 | [http-acceptance.json](http-acceptance.json) |
| API 输入与旧路径 | 无效周期/范围/数量 400；旧模型生成 410；未启用 cron 503；许可文本 200 | 同上 |
| 快照复现 | 演示与真实 Binance 快照由最终引擎重新计算，权益精确一致，逐笔盈亏和等于资金变动，无模型配置字段 | [reproducibility-acceptance.json](reproducibility-acceptance.json) |
| Git 差异 | `git diff --check` 通过 | 当前工作区，仅 quant-lancy-site 文件 |

运行环境原沙箱无法读取系统 npm 所在目录，已通过自动审批允许的 `npm.cmd run ...` 执行同一项目脚本；没有绕过 lint/类型检查或使用 ignoreBuildErrors。

13 项确定性检查覆盖：下一根开盘与末根不新开仓、双边费用/滑点与期末强平、持仓估值和峰值回撤、跳空止损、同根止损优先、未来数据不改变此前结果、零交易/平价 RSI、坏数据与未收盘数据、CSV 时区/空值/预热/成本、指标参数和模型地址、布尔值/非法数值/重复表头/列数、模型未知字段隔离与所有演示周期、无有限值财务指标导出。

## 实际浏览器验收

使用已完成生产构建，在本任务固定端口 `127.0.0.1:3105` 启动，使用内置浏览器实际点击、编辑、选择文件、下载、刷新与导航。没有使用模型凭据、没有请求付费模型。

- 桌面：未加载数据直接运行出现错误；载入双均线演示 240 根后产生 4 笔交易；保存记录、下载完整 JSON、刷新读取、打开快照、重新导入并重新计算均成功。演示最终权益 12513.448927875166，本金 10000，单边手续费 0.1%、滑点 0.05%；这只是合成数据验收值，不是投资表现。
- 手机：390×844 视口实际导入 `acceptance-demo-ohlcv.csv`、回测与交易 CSV 下载；与演示同样得到 12513.45。保存 RSI 与双均线两份记录比较成功。正文无横向溢出（文档宽 390），比较表在自身容器横向滚动。键盘从滑点输入 Tab 到运行按钮，观察到 solid 可见焦点。
- 错误：本金 0 被拒绝；损坏 JSON 显示中文恢复提示；模型未配置点击解析提示填写服务商/模型/Key，当前规则与结果保留。对不存在但形状合法的 Binance 交易对请求失败后，界面提示重试/导入且保留原合成数据，再次运行本地回测成功。
- Binance：实际获取 BTCUSDT 2024-01-01 至 2024-08-27 的 240 根已收盘日线（HTTP 200），RSI 模板产生 1 笔交易，最终权益 9842.329056514507。另成功获取 2024-01-01 至 2024-06-01 的 14688 根 15 分钟 K 线，覆盖分页路径；重试时在同一操作批次点击取消，显示“请求已取消，原数据保留”。
- 公开行情：实际获取行情表并用 BTC 筛选到 BTCUSDT，手机截图留存；首页导航有效。最终回合检查浏览器 error 日志为空。
- 所有临时视口覆盖已 reset；仅关闭本任务创建的浏览器标签。所有本任务启动的生产服务均已关闭，最后确认 3105 无监听。未停止其他任务服务，未提交/推送/部署。

截图均保存在本项目内部：

- [桌面首页](screenshots/desktop-home.jpg)
- [桌面回测与研究比较](screenshots/desktop-backtest.jpg)
- [手机 CSV 导入回测](screenshots/mobile-backtest.jpg)
- [手机真实 Binance 回测](screenshots/mobile-binance-backtest.jpg)
- [手机规则错误](screenshots/mobile-rule-error.jpg)
- [手机未配置模型引导](screenshots/mobile-model-validation.jpg)
- [手机历史请求错误与数据保留](screenshots/mobile-history-error.jpg)
- [手机公开行情筛选](screenshots/mobile-markets.jpg)

复现文件：`docs/fixtures/acceptance-demo-ohlcv.csv`、`acceptance-demo-run.json`、`acceptance-demo-trades.csv`、`acceptance-demo-equity.csv`、`acceptance-binance-run.json`。演示文件明确为合成验收数据；真实历史文件注明 Binance 来源，不把数据再分发权归入 MIT。

## 外部联调与边界

核心本地研究路径、真实公开 Binance 历史和行情路径均已验收。真实外部模型生成未联调：需要最终用户提供有效 Key、模型和允许浏览器 CORS 的服务；当前只实现所述 OpenAI 协议，不支持本地模型直连或任意服务端代理。未用虚假凭据请求模型，也未以模板降级冒充成功。旧 Supabase API 无数据库凭据，未做云存储联调，核心路径不依赖它。

回测仅研究用途，无杠杆、做空、订单簿、部分成交或逐笔路径。盘中止损/止盈时间标为该根收盘时间，执行顺序采用文档中的保守假设；不声称完整交易所仿真。没有多语言 key/包/裁剪逻辑改动，因此无需语言产物逐语言验证。

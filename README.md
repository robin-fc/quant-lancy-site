# Quant Lancy — 加密货币 AI 量化策略平台

AI 驱动的加密货币量化交易分析平台：用自然语言描述策略思路，AI 自动生成结构化策略，一键回测验证，实时获取交易信号。仅供学习研究，不涉及实盘交易。

域名：quant.lancy.site

## 核心功能

- **AI 策略生成**：用自然语言描述交易策略（如"RSI 低于 30 买入，高于 70 卖出"），AI 自动解析为结构化策略定义。无 API Key 时自动降级为模板匹配。
- **策略回测**：选择策略 + 币种 + 周期 + 时间范围，运行历史回测，输出收益曲线、最大回撤、夏普比率、胜率、盈亏比等关键指标。
- **实时信号**：将策略应用于最新行情，生成买入/卖出/持有信号。
- **市场行情**：主流加密货币 24h 行情、K 线数据（数据源：Binance 公共 API）。

## 技术栈

| 类别 | 技术 |
|------|------|
| 框架 | Next.js 16 (App Router) + React 19 |
| 语言 | TypeScript 5 (strict) |
| 样式 | Tailwind CSS v4 (CSS-first) |
| 数据库 | Supabase (PostgreSQL + Auth + RLS) |
| 状态管理 | Zustand |
| 图表 | Recharts |
| 图标 | lucide-react |
| 数据源 | Binance 公共 API（K线/行情，无需 Key） |
| AI | 兼容 OpenAI 格式 API（可选，无 Key 降级为规则引擎） |
| 部署 | Vercel |

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

复制 `.env.example` 为 `.env.local`，填入 Supabase 和 AI 相关配置：

```bash
cp .env.example .env.local
```

必填项：
- `NEXT_PUBLIC_SUPABASE_URL` — Supabase 项目 URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase anon key
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase service role key（仅服务端）

可选项：
- `AGNES_API_KEY` — AI 服务 Key（不填则使用模板降级）
- `CRON_SECRET` — 定时任务密钥

### 3. 初始化数据库

在 Supabase Dashboard 的 SQL Editor 中执行 `supabase/init.sql`，创建所有表、RLS 策略和触发器。

### 4. 本地开发

```bash
npm run dev
```

> 注意：Windows 平台若 Turbopack 原生绑定不可用，开发服务器会自动回退到 WASM 模式（较慢）。生产构建在 Vercel 上使用 Turbopack（Linux 原生绑定），不受影响。本地 webpack 构建可使用 `npm run build:webpack`。

### 5. 部署

推送到 GitHub 后在 Vercel 导入项目，配置环境变量即可自动部署。

## 项目结构

```
src/
├── app/
│   ├── api/              # API 路由（auth/crypto/strategies/backtest/signals/watchlist/cron）
│   ├── dashboard/        # 仪表盘
│   ├── strategies/       # 策略列表/创建/详情
│   ├── backtest/         # 策略回测
│   ├── signals/          # 实时信号
│   ├── markets/          # 市场行情
│   ├── login/ register/  # 认证
│   ├── layout.tsx        # 根布局
│   └── page.tsx          # 落地页
├── components/
│   ├── ui/               # 基础 UI（Button/Card/Badge/Input/Loading）
│   ├── layout/           # Header/Footer
│   └── charts/           # 图表（权益曲线/指标网格）
├── lib/
│   ├── crypto-api.ts     # Binance 数据获取（多域名降级+分页）
│   ├── indicators.ts     # 技术指标计算（SMA/EMA/RSI/MACD/布林带）
│   ├── backtest-engine.ts# 回测引擎 + 信号生成
│   ├── ai-service.ts     # AI 策略生成 + 降级模板
│   ├── supabase.ts       # 双客户端（浏览器/服务端）
│   ├── auth.ts           # 认证
│   ├── api.ts            # 前端鉴权请求封装
│   └── utils.ts          # 工具函数
├── store/auth.ts         # Zustand auth store
└── types/index.ts        # 全局类型 + 常量
supabase/
└── init.sql              # 数据库 schema（5表 + RLS + 触发器）
```

## 支持的策略指标

价格(PRICE)、SMA、EMA、RSI、MACD(线/信号线/柱状图)、布林带(上/中/下轨)、成交量。

操作符：上穿(cross_above)、下穿(cross_below)、大于(greater_than)、小于(less_than)。

## 免责声明

本项目仅供学习研究，所有策略回测和信号均不构成投资建议。加密货币交易风险极高，请谨慎决策。

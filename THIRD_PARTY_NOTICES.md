# 来源与第三方说明

本仓库原创代码按根目录 MIT LICENSE 提供，适用于用户拥有的 Quant Lancy 源码与本次新增实现。原 Git 历史作者记录为 victor；许可证未覆盖不属于仓库贡献者的第三方代码、字体或行情数据。

现有 npm 依赖仍按各自包内 LICENSE / NOTICE 分发（Next.js、React、TypeScript、Tailwind CSS、Recharts、Lucide、Zustand、Supabase 等）。此次未加入第三方运行依赖、未复制第三方产品代码。部署或重新分发依赖时保留其随包许可证。

参考产品：

- [Backtesting.py](https://github.com/kernc/backtesting.py)，AGPL-3.0。仅参考公开工作流与[下一根开盘、双边成本的文档](https://kernc.github.io/backtesting.py/doc/backtesting/backtesting.html)，未复制其代码、未安装其依赖，本项目不是该产品重构或移植。
- [Binance 公开行情文档](https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints)。仅用于核对接口字段、UTC、开盘时间唯一性与分页。真实行情数据及其再分发权不受本仓库 MIT 许可覆盖，应遵守数据提供方条款与用户所在地要求。

`public/social.svg`、由其栅格化的 `public/social.png`、工作台 SVG 权益图与合成演示 OHLCV 均在本次本地实现中生成，不含第三方照片或真实行情数据。系统字体由运行设备提供，仓库不分发字体。验收截图仅展示合成数据与本地测试输入，不声称真实投资收益。

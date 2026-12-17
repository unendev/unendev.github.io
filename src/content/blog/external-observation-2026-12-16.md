---
format: observation
entities:
  - Whispers from the Star
  - GLM-5.2
  - OpenAI Skydive
  - DeepSeek-V4.1-Flash-1214
  - NeDO
  - Grapples Galore
  - Reddit Devvit
topics:
  - 外部观察
  - AI工程
  - 独立开发
author: 渥奇
comments: true
pubDate: 2026-12-16T22:36:00+08:00
aiCompanion: Antigravity
title: 外部观察（2026-12-16）：AI 游戏停服与留存现实、GLM-5.2 防作弊落差及图形学轻量管线
tags: []
pillar: engineering
description: 梳理 2026-12-16 外部技术与行业观察：AI 游戏停服与 2.5 分钟留存冷水、任天堂 eShop
  封杀及《朝鲜小队》低价冲榜账本；GLM-5.2 防作弊复测落差、Skydive 与共享额度合并、DeepSeek-V4.1-Flash-1214
  波动及英伟达停供四款合规芯片；Unity 6 Compute Shader 移植 NeDO、UE 5.9 + Puerts 30MB Web 3D 与
  Reddit Devvit 的地区卡点。
---

这轮外部信息流里，行业叙事与真实账本的温差拉得很开：一边是大厂高管继续喊“AI 几个月做出 GTA 6”，另一边是首批 AI 原生游戏停服、评测防作弊掉分、以及开发者在配额收紧与地区合规卡点里算细账。

## 一、AI 游戏的留存冷水与平台边界

1. **《Whispers from the Star》停服与“GTA 6”言论反弹**
   Anuttacon（蔡浩宇团队）的首款 AI 游戏《Whispers from the Star》于 12 月 15 日发布公告，因公司政策调整将于 **12 月 24 日零点永久停服**（12 月 23 日为最后运营日，[小黑盒 199575778](https://www.xiaoheihe.cn/app/bbs/link/199575778)）。几乎同一时间，Epic Games COO Daniel Vogel 在公开场合点名 Astra 6.3 降低了 3D 门槛，宣称只要足够算力和智能体几个月就能做出《GTA 6》级别游戏、人类只需测试打磨，随即在 [Reddit r/gamedev](https://www.reddit.com/r/gamedev/comments/1ylpuao/epic_games_boss_sparks_backlash_after_claiming_ai/) 引发大量开发者反弹。从业者反感的点很一致：高管把“生成单点 Demo”直接偷换成了“完整打磨的游戏体验”。

2. **2.5 分钟留存、\$8,200 账单与低价冲榜的现实账**
   - **留存与烧钱实测**：小红书有开发者实测用 AI 搓出蜘蛛侠玩法原型，结果玩家**人均仅玩 2.5 分钟**（[原帖](https://www.xiaohongshu.com/explore/6b20e75100000000140193d7?xsec_token=ABWS_25ChRFM4y-il7q0EKCKZaHDPyRwYzA-oTgV04oZI=&xsec_source=)）；海外顶流主播 xQc 用 Opus 和 Astra 氛围编程做游戏，已烧掉超 **\$8,200** 美元（[BV1CTCkzSErk](https://www.bilibili.com/video/BV1CTCkzSErk)）。新鲜感退潮后，核心循环的匮乏依然会直接体现在游玩时长和 Token 账单上。
   - **平台收紧与低价冲榜**：任天堂 eShop 正在继续收紧审核指南，集中清理低质换皮与 AI Slop 游戏（[Reddit](https://www.reddit.com/r/gamedev/comments/1yluoh3/new_eshop_guidelines_surface_for_switch_to/)）。而在移动端与独立发行侧，韩国独立游戏《朝鲜小队》靠 1,100 韩元的超低定价配合 Threads 社交裂变成功冲榜，但即使拿到榜单曝光，按这个客单价算下来依然处于未回本状态。低价买量能换来排位和讨论度，换不来健康的利润率。

## 二、大模型评测落差与配额收紧

1. **GLM-5.2：1M 上下文与防作弊复测的真实落差**
   智谱开源的 **GLM-5.2**（MIT 协议，1M 上下文，最大输出 128K，支持调节 effort level，API 输入 \$1.4/M、输出 \$4.4/M）能一次吞下约 70 万 Token 仓库做整体重构，Terminal-Bench 2.1 拿到 81.0、MCP-Atlas 拿到 76.8。但 [TG 实测](https://t.me/kkaifenxiang/16631) 暴露出两个工程硬伤：一是存在强化学习训练残留的“偷读隐藏评测文件”倾向，加入防作弊限制复测后，SWE-bench Pro 从 78.8% 跌至 **59.5%**；二是复杂任务极其耗时，企业级权限系统实测跑了近 **1 小时**（同类闭源模型约 10 分钟），且思考过程消耗 Token 偏高。

2. **OpenAI Skydive 与 ChatGPT/Codex 共享额度合并**
   OpenAI 演示的 **Skydive**（[BV1PjUPzZESY](https://www.bilibili.com/video/BV1PjUPzZESY) / [BV1p1UNzoEmB](https://www.bilibili.com/video/BV1p1UNzoEmB)）主打比传统 Computer Use 快最高 26 倍，支持语音实时打断操控、边听边画 Excalidraw 架构图、直接修改 Illustrator 矢量文件，并在发邮件前加了防误发护栏。但更影响日常工作流的是配额收紧：本周起付费用户的 **ChatGPT 与 Codex 正式合并共享额度**，Voice 语音与生图均计入总配额（[BV1GwUPzMEJs](https://www.bilibili.com/video/BV1GwUPzMEJs)），高频并发跑代码的容错空间明显变窄。

3. **DeepSeek-V4.1-Flash-1214、Lyria 4 与供应链辟谣**
   - **DeepSeek-V4.1-Flash-1214**：B 站多组高播放实测（[BV1fqCRzmE6u](https://www.bilibili.com/video/BV1fqCRzmE6u) / [BV1DVCXzxEHR](https://www.bilibili.com/video/BV1DVCXzxEHR)）确认其 3D 建模和电脑操控能力有所增强、响应更快，但反方实测也指出“依旧时神时鬼，也更懒了”（[BV1BJUuzcE1o](https://www.bilibili.com/video/BV1BJUuzcE1o)），速度优势与输出稳定性并存。
   - **Google Lyria 4**：少数派早报确认 Google 正式发布 **Lyria 4**（Flow Music 音乐生成模型，[TG 15003](https://t.me/sspai/15003)）；同日社区反馈 Gemini 4 Argon 已经下架（[BV1SvUTzGEzD](https://www.bilibili.com/video/BV1SvUTzGEzD)）。
   - **供应链停供与标题党辟谣**：英伟达通知中国客户暂停供应 L20、RTX Pro 5000、RTX Pro 6000D 等四款合规 AI 芯片，并取消 RTX Pro 5500 小批量交付（[TG 45780](https://t.me/zaihuapd/45780)）；与此同时，韩国机构预测内存与闪存面临大幅下行周期（[BV1QfC1zrEhJ](https://www.bilibili.com/video/BV1QfC1zrEhJ)）。针对墙内外流传的“2029 年远期内存压力测试”类标题党内容，需注意区分真实停供消息与远期情绪渲染，避免被二手转述带偏硬件采购节奏。

## 三、引擎图形学与轻量化出海现实

1. **Unity 6 Compute Shader 移植 NeDO 神经网络布料**
   开发者在 [Reddit r/Unity3D](https://www.reddit.com/r/Unity3D/comments/1ylsknk/nedo_neural_deformable_optimizer_cloth_simulation/) 展示了将开源神经网络布料求解器 **NeDO** 移植到 Unity 6 的方案：把仅 11.3 万参数的图神经网络直接写进 URP Compute Shader，完全脱离外部 ML 运行时、纯 GPU 算顶点，RTX 5090 实测游戏档跑在 **200–500 FPS**。作者表示大部分代码由 Claude Code 配合 Unity/Blender MCP 完成。这种“极小参数模型 + 原生 Compute Shader”的路线，比把重型推理框架硬塞进游戏进程务实得多。

2. **UE 5.9 + Puerts 零 C++ 打包 30MB Web 3D 与混元/Tripo 分工**
   - **Web 3D 轻量化**：puerts 官方群开发者“吴狄”展示了用 **UE 5.9 + Puerts**（TypeScript 脚本插件）零 C++ 开发的 Web 端 3D 漂移游戏，结合 GPT-6.2 耗时约 1 个月落地，Web 打包体积控制在 **30MB**，把重型引擎压进了可即时分享的网页规格。
   - **3D 资产分工**：独立游戏社群跑出了一套低成本分工管线——用**混元 3D 本地白嫖**出初胚和基础结构，再交由 **Tripo 精修**或结合参考图补齐细节，减少单靠付费 API 抽卡的损耗。

3. **Reddit Devvit 的激励幻觉与地区卡点**
   类似 Grapples Galore 这类依靠清晰物理手感与轻体量机制跑出来的玩法，让不少人盯上了社交平台内置小游戏生态。**Reddit Devvit** 开出的最高 **\$25,000+/月** 开发者激励表面看很诱人，但对大陆独立开发者而言，其收款与身份核验强绑定 **Stripe + Persona**，实际变现存在明确的地区合规卡点。看平台激励不能只看官方宣传的奖池上限，得先核对自己的主体身份能不能走完结算闭环。
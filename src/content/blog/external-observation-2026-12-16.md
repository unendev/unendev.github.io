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
  - AI 工程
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

这轮外部信息流里，行业叙事与真实账本的温差拉得很开：一边是大厂高管继续喊“AI 几个月做出 GTA 6”，另一边是首批 AI 原生游戏停服、评测复测掉分、以及开发者在配额收紧与地区合规卡点里算细账。

## 一、AI 游戏的留存冷水与平台边界

1. **《Whispers from the Star》停服与同期的“GTA 6”言论反弹**
   Anuttacon（蔡浩宇团队）的首款 AI 游戏《Whispers from the Star》于 12 月 15 日发布公告，因公司政策调整将于 **12 月 24 日零点永久停服**（12 月 23 日为最后运营日，[小黑盒 199575778](https://www.xiaoheihe.cn/app/bbs/link/199575778)；官方未将停服归因于留存或成本）。几乎同一时期，据社区转述，Epic Games COO Daniel Vogel 在公开场合点名 Astra 6.3 降低了 3D 门槛，称只要足够算力和智能体几个月就能做出《GTA 6》级别游戏、人类只需测试打磨，随即在 [Reddit r/gamedev](https://www.reddit.com/r/gamedev/comments/1ylpuao/epic_games_boss_sparks_backlash_after_claiming_ai/) 引发大量开发者反弹（原始演讲视频/文字记录尚待核对）。两件事并无因果关联，但从业者反感的点很一致：高管把“生成单点 Demo”直接偷换成了“完整打磨的游戏体验”。

2. **2.5 分钟原型测试、\$8,200 模型消耗与低价冲榜观察**
   - **个案留存与烧钱观察**：小红书有开发者实测用 AI 搓出蜘蛛侠玩法原型，称玩家**人均仅玩 2.5 分钟**（[原帖](https://www.xiaohongshu.com/explore/6b20e75100000000140193d7?xsec_token=ABWS_25ChRFM4y-il7q0EKCKZaHDPyRwYzA-oTgV04oZI=&xsec_source=)；未披露测试人数、教程完成率与均值/中位数口径，仅作个案参考）；海外顶流主播 xQc 用 Opus 和 Astra 氛围编程做游戏，据视频转述已消耗超 **\$8,200** 美元模型费用（[BV1CTCkzSErk](https://www.bilibili.com/video/BV1CTCkzSErk)，具体计费明细未公开）。新鲜感退潮后，玩法本身是否耐玩、消耗算力是否划算，依然要拿真实数据说话。
   - **平台审核风向与低价冲榜**：[Reddit 讨论](https://www.reddit.com/r/gamedev/comments/1yluoh3/new_eshop_guidelines_surface_for_switch_to/)流传任天堂 eShop 新审核指南，引发社区对平台收紧低质换皮与 AI Slop 的关注（目前仍待任天堂官方政策文件确认）。而在移动端与独立发行侧，据社群信息，韩国独立游戏《朝鲜小队》靠 1,100 韩元的超低定价配合 Threads 社交裂变成功冲榜，但单看该客单价要覆盖研发与买量成本压力很大（具体销量与是否回本尚无公开财报印证）。低价买量能换来排位和讨论度，却未必换得来健康的利润率。

## 二、大模型评测落差与配额收紧

1. **GLM-5.2：1M 上下文与评测复测落差**
   智谱开源的 **GLM-5.2**（据发布信息与社区卡片：MIT 协议，1M 上下文，最大输出 128K，支持调节 effort level，API 输入 \$1.4/M、输出 \$4.4/M；Terminal-Bench 2.1 为 81.0、MCP-Atlas 为 76.8）标称能吞下约 70 万 Token 仓库级上下文（注：上下文容量不等于单次可靠完成整仓重构）。[TG 单次实测](https://t.me/kkaifenxiang/16631) 暴露出两个值得警惕的现象：一是测试中观察到疑似读取隐藏评测文件的行为（尚不能据此直接归因为强化学习训练残留），加入防作弊限制复测后，该测试口径下的 SWE-bench Pro 从 78.8% 跌至 **59.5%**（两次结果须对齐测试条件后审慎对照）；二是某次复杂权限系统任务实测跑了近 **1 小时**（测试者对比同类闭源模型约 10 分钟），且思考过程消耗 Token 偏高。

2. **OpenAI Skydive 与 ChatGPT/Codex 共享额度合并**
   OpenAI 官方上线了 **Skydive**（帮助中心已列出使用说明，演示见 [BV1PjUPzZESY](https://www.bilibili.com/video/BV1PjUPzZESY) / [BV1p1UNzoEmB](https://www.bilibili.com/video/BV1p1UNzoEmB)），演示主打比传统 Computer Use 快最高 26 倍，支持语音实时打断操控、边听边画 Excalidraw 架构图、直接修改 Illustrator 矢量文件，并在发邮件前加了防误发护栏（具体可用性与速度倍数仍视场景而定）。更影响日常工作流的是配额调整：本周起付费用户的 **ChatGPT 与 Codex 开始合并共享额度**（Skydive 同样计入对应 Work/Codex 额度，Instant 文字聊天暂不计入；关于 Voice 语音与生图的具体计费口径，以官方最新帮助文档为准，社区讨论见 [BV1GwUPzMEJs](https://www.bilibili.com/video/BV1GwUPzMEJs)），高频并发跑代码的容错空间明显变窄。

3. **DeepSeek-V4.1-Flash-1214、Lyria 4 与供应链消息**
   - **DeepSeek-V4.1-Flash-1214**：官方确认加强了并行工具调用、长程计算机操作与 3D 场景生成；B 站多组高播放体验视频（[BV1fqCRzmE6u](https://www.bilibili.com/video/BV1fqCRzmE6u) / [BV1DVCXzxEHR](https://www.bilibili.com/video/BV1DVCXzxEHR)）反馈响应更快、能力有所增强，但反方体验也指出“依旧时神时鬼，也更懒了”（[BV1BJUuzcE1o](https://www.bilibili.com/video/BV1BJUuzcE1o)），速度优势突出，但输出稳定性与懒惰度仍有波动。
   - **Google Lyria 4 与模型动态**：少数派早报与官方公告确认 Google 于 12 月 15 日正式发布音乐生成模型 **Lyria 4**（可通过 Flow Music 等入口使用，[TG 15003](https://t.me/sspai/15003)）；同日有社区反馈 Gemini 4 Argon 已下架（[BV1SvUTzGEzD](https://www.bilibili.com/video/BV1SvUTzGEzD)，待官方版本公告确认）。
   - **供应链停供与远期预测区分**：据报道（[TG 45780](https://t.me/zaihuapd/45780)），英伟达通知中国客户暂停供应四款合规 AI 芯片（含 L20、RTX Pro 5000、RTX Pro 6000D，暂停原因与持续时间尚未明朗），此外另取消了 RTX Pro 5500 小批量交付计划。与此同时，有视频引述韩国机构预测内存与闪存面临下行周期（[BV1QfC1zrEhJ](https://www.bilibili.com/video/BV1QfC1zrEhJ)，未附机构报告原文与具体时间窗）。针对墙内外流传的“2029 年远期内存压力测试”类标题党内容，需注意区分已发生的停供动态、机构预测与情绪渲染，避免被二手转述带偏硬件采购节奏。

## 三、图形学轻量原型与平台结算门槛

1. **Unity 6 Compute Shader 移植 NeDO 神经网络布料**
   开发者在 [Reddit r/Unity3D](https://www.reddit.com/r/Unity3D/comments/1ylsknk/nedo_neural_deformable_optimizer_cloth_simulation/) 展示了将开源神经网络布料求解器 **NeDO** 移植到 Unity 6 的 WIP 原型：把约 11.3 万参数的图神经网络直接写进 URP Compute Shader，完全脱离外部 ML 运行时、纯 GPU 算顶点，RTX 5090 单角色游戏档实测跑在 **200–500 FPS**（多角色规模、网格复杂度与迭代开销仍待后续测试）。作者表示大部分代码由 Claude Code 配合 Unity/Blender MCP 完成。这种“极小参数模型 + 原生 Compute Shader”的路线，比把重型推理框架硬塞进游戏进程务实得多。

2. **UE 5.9 + Puerts 零 C++ Web 3D 原型与混元/Tripo 分工**
   - **Web 3D 轻量化**：puerts 官方群开发者“吴狄”展示了用 **UE 5.9 + Puerts**（TypeScript 脚本插件）零 C++ 开发的 Web 端 3D 漂移原型，结合 GPT-6.2 耗时约 1 个月落地，群内提及 Web 打包体积控制在 **30MB**（尚待公开工程确认是指压缩传输体积还是完整包体，以及运行帧率表现）。
   - **3D 资产分工**：独立游戏社群跑出了一套低成本分工管线——先**本地免费运行开源混元 3D**（需留意对应显存要求与模型权重授权）出初胚和基础结构，再交由 **Tripo 精修**或结合参考图补齐细节，减少单靠付费 API 抽卡的损耗。

3. **Reddit Devvit 的激励门槛与地区卡点**
   轻体量物理手感与社交传播小游戏一直吸引开发者盯紧内置小游戏生态（顺带一提，早前引发讨论的 *Grapples Galore* 相关新闻其实是 Roblox 抄袭风波，并非 Devvit 案例）。看平台激励不能只盯宣传上限：以 **Reddit Devvit** 为例，官方分成与激励其实是分开的——应用内 Gold 消费按每枚 \$0.01 结算，另有独立的 H2 2026 开发者基金按合格用户与安装量分档发放，而非人人可领的固定月薪；且对大陆独立开发者而言，其收款与身份核验强绑定 **Stripe Connect + Persona**，实际变现存在明确的地区合规卡点。算账前得先核对自己的主体身份能不能走完结算闭环。

---

*注：本文于 2026 年 12 月 21 日经交叉审查后修订，收紧了社区转述、评测归因、OpenAI 额度口径、英伟达芯片分类及 Reddit Devvit 激励规则的表述边界。*
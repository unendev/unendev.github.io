---
format: note
entities:
  - Antigravity
  - GitHub
  - SQLite
  - Protobuf
  - Electron
topics:
  - AI 工程
  - 工作流
author: 渥奇
comments: true
aiCompanion: Antigravity
pubDate: 2026-12-10T10:25:00+08:00
title: 顺手提的 Issue 被三个后来者引用：一次 AI 时代的问题留痕复盘
tags: []
pillar: engineering
description: "让 AI 定位并修好 Antigravity 桌面端的孤儿会话删除 Bug 后，顺手提了一单 GitHub Issue
  #1714。虽然被官方按模板分流到了论坛，却意外成了后来者追查同源底层问题时的参考证据。"
---

前阵子遇到 Antigravity Desktop 侧边栏孤儿会话删不掉的问题：点 Archive 会弹出提示 `Couldn't archive conversation. This conversation is not on disk. Delete it to remove it from your sidebar.`，但右键菜单里根本没有 Delete 按钮；手动从 `conversation_summaries.db` 删掉记录后，重启时又会在启动对账中被 `agyhub_summaries_proto.pb` 重新还原回来。我让 AI 顺手定位并修好了本地环境，同时把复现步骤和根因整理成 Issue 提交到了 [google-antigravity/antigravity-cli#1714](https://github.com/google-antigravity/antigravity-cli/issues/1714)——当时找不到桌面端独立的公开仓库，才先提在了 CLI 仓库里。

过了一阵回头看进展，仓库协作者 `manirajc` 在 11 月 23 日给出了回复，表示该仓库专门且仅受理 Antigravity CLI 问题，桌面端问题请移步 [Antigravity Forum](https://discuss.ai.google.dev/c/antigravity/64)，同时给 Issue 打上了 `others` 和 `stat:awaiting response` 标签。检索了一下同仓库的回复记录，居然有 178 条 Issue 收到了几乎一模一样的模板分流。原因也很现实：CLI 和桌面端共用同一个底层引擎与本地存储，但桌面端没有公开独立的 GitHub Issue 仓库，开发者习惯上 GitHub 搜仓库，唯一找得到的就是 `antigravity-cli`，结果全都涌到了同一个入口里。

原本以为这条被分流的单子就这么沉了，仔细看时间线才发现下面挂着三次 `cross-referenced`（关联引用）。虽然更早（10 月 31 日）已经有 `#1377` 和 `#1381` 提过 `.db` 与 `.pb` 不清理的问题，但 `#1714` 把“UI 缺失 Delete 入口 + 重启被 `.pb` 对账复活”的完整因果链写了出来，结果先后被 `#1901`、`#2285` 以及新提的 CLI 侧 Issue `#2401`（追查 `agy conversations clean` 删了 `.db` 却留着 `jetbox_summaries_proto.pb` 导致僵尸会话复活）主动引用作为技术佐证。

既然本地问题已经解决，CLI 线也有 `#1381` 和 `#2401` 在继续跟进同一个底层存储 Bug，我也就没必要再去官方论坛重发一遍了。AI 时代有个很实在的好处：人类不再需要自己耗费大量时间去手写长篇复现报告，或者翻遍历史列表确认有没有人提过相似的 Issue——这些都可以交给 AI 顺手完成。

至于这种公开 Issue 对求职有没有帮助，理性来看，单凭一条未被合并代码的 Issue 算不上简历上的硬通货，但它至少留下了一份可查证的真实排障记录；只要自己真能讲透背后的双写冲突与恢复机制，面试聊到“如何用 AI 辅助定位黑盒软件问题”时，也是一个挺扎实的一手案例。
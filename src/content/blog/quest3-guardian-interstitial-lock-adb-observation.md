---
format: observation
entities:
  - Meta Quest 3
  - Horizon OS
  - Android Debug Bridge
  - Beat Saber
topics:
  - 系统法医
  - 硬件排障
author: 渥奇
comments: true
aiCompanion: Antigravity
pubDate: 2026-12-09T13:57:00+08:00
title: Quest 3 重启三遍仍锁死菜单与透视：当软件状态机把“半截锁定”写进闪存
tags: []
pillar: engineering
description: 一次从“以为是第三方助手或老游戏闪退锅”反转到 dropbox 抓出 DOFF_FROM_GUARDIAN
  状态机死锁的排障观察：为什么普通重启清不掉闪存里的半截状态，以及普通 ADB 权限的边界。
---

今天遇到一个很典型、也很容易把人带偏的 Quest 3 系统故障：头盔从睡眠模式唤醒后卡在初始大厅，右手柄 Meta 菜单键短按毫无反应，双击头盔侧边进不去透视，方向也无法纠正——唯独长按右键还能重置一下视角。

最让人困惑的是**连续重启三遍依然原地锁死**。一开始很容易把锅扣给第三方工具（比如开机自启的 Quest 助手悬浮窗）或者在未知来源里跑了两个多月的旧版《节奏光剑》闪退，但把助手进程停掉、强制重建 `vrshell` 和 `systemux` 之后，戴上头盔依然没有任何变化。

## 从 `dropbox` 抓出真凶：`DOFF_FROM_GUARDIAN` 状态机卡死

接上电脑通过 ADB 读取系统底层快照后，问题立刻不再玄学。在 `dumpsys dropbox` 与 `VrGuardianService` 的状态里，直接抓到了第 3 次重启后（`13:24:01`）的连续异常：

- **三次开机记录**：`13:20:08`、`13:21:24`、`13:23:22` 连续三次 `SYSTEM_BOOT`，其中第一次开机后确实伴随过一次 `com.beatgames.beatsaber` 闪退；
- **超过 15 秒的边界会话超时**：每次进入大厅后不久，`com.oculus.vrshell` 都会触发一条 `soft_error`：`Interstitial session (DOFF_FROM_GUARDIAN) took more than 15.000000s`；
- **安全边界处于失效态**：`VrGuardianService` 内部显示 `No active Safety Bound`、`activeSafetyBound: { expired: true }`，空间网格锚点 `isLocatable: false`。

在 Horizon OS（基于 Android 14）的交互逻辑里，只要系统判定“安全边界弹窗或过渡遮罩还没退出”，就会主动屏蔽右手柄菜单键短按与双击透视（防止用户在边界未就绪时切出），只保留长按右键的应急视角重置。所以不是按键坏了，也不是主大厅本身崩溃，而是**安全边界的状态机把整个壳层锁在了“等待退出”的半截态里**。

## 为什么重启三遍没用？不是“比特翻转”，而是“内存 vs 闪存”

这里有一个很值得记下来的工程常识：**普通重启只会清空内存（RAM），不会抹掉已经写进闪存（Flash）的损坏状态。**

它不是硬件芯片里十亿分之一的“比特翻转”中彩票，而是一个常见的软件状态机持久化打架：当休眠唤醒、摘戴感应（`DOFF`）和应用闪退撞在同一个时间窗口时，系统往本地存储里写下了“边界锁定中”的前半句，却把后面的“解锁完成”信号弄丢了。

于是每次拉闸重启，系统一开机又老老实实从闪存里把这笔半截记录读回内存，原地复现死锁。另外值得注意的是，在未重启前如果仅靠 ADB `am force-stop com.oculus.vrshell` 强杀桌面壳层，底层的原生服务 `orchestrator` 还会因为持有旧 Binder 句柄而每秒报错 `DEAD_OBJECT`，同样无法自愈。

真正有效的解法很干脆——**只清空边界与壳层两块损坏的持久化缓存，不动任何游戏、存档和 Meta 账号**：

```powershell
adb shell "pm clear com.oculus.guardian"
adb shell "pm clear com.oculus.vrshell"
adb reboot
```

整机重启并重新拉起 `orchestrator`、`vrshell` 与 `vrguardianservice` 后，系统只需花几秒重新确认一次地面高度与安全边界，一切立刻恢复。

## 顺带划清一条调试边界

事后复盘这次排查，也能顺便看清标准 ADB Shell 权限的真实边界：

- **能做的**：读取 `dumpsys`、`logcat`、`dropbox` 等一手系统运行日志定位真凶；在状态机写坏时用 `pm clear` 定点清除损坏缓存、用 `am force-stop` 启停异常服务，或者禁用第三方应用的开机自启广播。
- **做不了的**：在没有 Root 权限、Bootloader 锁定的出厂设备上，调试通道无法修改只读分区（`/system`）里的 Meta 官方固件源码，因此也无法从代码层面根治 Horizon OS 自身偶发的状态机竞态 Bug，只能在它卡死时用最短路径把现场复位。
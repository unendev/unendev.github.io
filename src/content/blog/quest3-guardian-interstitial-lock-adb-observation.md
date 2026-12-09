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
title: Quest 3 重启三遍仍锁死菜单与透视：从误判边界缓存到揪出 com.oculus.guidebook 隐形焦点劫持
tags: []
pillar: engineering
description: 一次完整的排障反转实录：最初以为是 DOFF_FROM_GUARDIAN
  状态机写坏闪存，清完边界与壳层缓存重启依然锁死；最终在亮屏佩戴态抓出 FocusPlaceholderActivity 与
  ReprojectedOSDialogFlow，定位并禁用真凶 com.oculus.guidebook 一秒恢复。
---

今天遇到一个很典型、也很容易把人带偏的 Quest 3 系统故障：头盔从睡眠模式唤醒后卡在初始大厅（`虚拟阁`），右手柄 Meta 菜单键短按毫无反应，双击头盔侧边进不去透视，方向也无法纠正——唯独长按右键还能重置一下视角。

最让人困惑的是**连续重启三遍依然原地锁死**。一开始很容易把锅扣给第三方工具（比如开机自启的 Quest 助手悬浮窗）或者在未知来源里跑了两个多月的旧版《节奏光剑》闪退，但把助手进程停掉、强制重建 `vrshell` 和 `systemux` 之后，戴上头盔依然没有任何变化。

## 第一轮排查与弯路：误以为是 `DOFF_FROM_GUARDIAN` 写坏闪存

最初在熄屏状态下通过 ADB 读取 `dumpsys dropbox` 与 `VrGuardianService`，抓到第 3 次重启后（`13:24:01`）的异常线索：

- **三次开机记录**：`13:20:08`、`13:21:24`、`13:23:22` 连续三次 `SYSTEM_BOOT`，第一次开机后伴随过一次 `com.beatgames.beatsaber` 闪退；
- **超过 15 秒的边界会话超时**：`com.oculus.vrshell` 触发 `Interstitial session (DOFF_FROM_GUARDIAN) took more than 15.000000s`；
- **安全边界处于失效态**：`VrGuardianService` 显示 `No active Safety Bound`、`activeSafetyBound: { expired: true }`。

当时很容易得出一个看似自洽的推论：不是“比特翻转”那种硬件抽风，而是普通重启只清内存（RAM）不清闪存（Flash），坏掉的边界状态机持久化在了本地。然而，实际执行 `pm clear com.oculus.guardian`、`pm clear com.oculus.vrshell` 并整机重启后，**依然进不去菜单**。

这说明之前的假设并不成立，真正的卡死点还在别处。

## 亮屏现场反转：隐形 `FocusPlaceholderActivity` 与真凶 `com.oculus.guidebook`

为什么熄屏抓 `dumpsys` 看不出问题？因为很多系统级弹窗一旦摘下头盔熄屏就会隐藏。趁着头盔戴在头上亮屏（`mWakefulness=Awake`）的瞬间再次抓取窗口栈、心跳日志与屏幕截图，真相立刻水落石出：

1. **手柄按键其实 100% 正常**：`ShellSystemButtonEventHandler` 清晰记录了每一次 `SHORT_PRESS inputFocus=true`；
2. **菜单栏其实已经触发，但被强行隐藏**：`ShellService` 显示 `isDesktopVisible: true`、`isNavigatorInvoked: true`，但 `uiPanelList` 为空；
3. **焦点被一个透明占位窗口死死劫持**：`mCurrentFocus` 与 `Window #0` 一直停在 `com.oculus.vrshell/.FocusPlaceholderActivity`（`windowType=2, mOccludesParent=true`），同时 `ShellFrameAnalytics` 持续报告 `activeFlowName: ReprojectedOSDialogFlow`（`IsShowingReprojectedOsDialog`）。
4. **但实时截图里根本没有任何弹窗**：视野里只有空荡荡的房间背景——说明某个系统组件拉起了一个**看不见、按不掉的 OS 级浮层**，把 `FocusPlaceholderActivity` 顶在最前挡死了所有菜单与双击透视。

排查当前活跃的 `isVisible=true` 面板窗口后，目光锁定在了系统自带的新手引导广告牌进程——**`com.oculus.guidebook`（`JITEBillboardActivity`）**。

执行一条命令强制停止它，**1 秒之内，`FocusPlaceholderActivity` 直接消失，窗口焦点立刻回归 `HomeActivity`**。再次戴上头盔，通用菜单与透视全部恢复正常。

彻底断根的处置非常简单，不动任何游戏、存档与账号：

```powershell
adb shell "pm clear com.oculus.guidebook"
adb shell "pm disable-user --user 0 com.oculus.guidebook"
```

## 复盘：从“内存 vs 闪存”到标准 ADB 的能力边界

这次从误判到反转的排查，也留下了两条很实用的经验：

- **别在熄屏态盲猜 UI 死锁**：VR 系统的面板、透明占位焦点（`FocusPlaceholderActivity`）和重投影弹窗在摘下头盔后都会随休眠退场；遇到“重启清缓存仍无解”的 UI 锁死，必须在 `Awake` 佩戴态直接抓 `mCurrentFocus` 和 `ShellFrameAnalytics`。
- **标准 ADB Shell 权限的真实边界**：无 Root 权限的 ADB 改不了 Meta 只读分区（`/system`）里的 Horizon OS 源码 Bug，但它足以穿透 `dumpsys`、`logcat`、`screencap` 拿到一手物证，并通过 `force-stop`、`pm clear` 与 `pm disable-user` 精准摘除卡死的系统浮层组件。
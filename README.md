# 从预览页进入直播间的详细流程分析

## 一、整体流程图

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                            LiveList (直播列表页)                              │
├─────────────────────────────────────────────────────────────────────────────┤
│ 用户点击直播卡片                                                              │
│         ↓                                                                    │
│ handleLiveRoomClick() → 打开 PreviewModal                                    │
│         ↓                                                                    │
│ PreviewModal 渲染后触发 onContainerReady                                     │
│         ↓                                                                    │
│ handleContainerReady() → startPreview()                                      │
│         ↓                                                                    │
│ liveListManager.startPreloadVideoStream({                                    │
│   roomId, isMuteAudio: true, view: containerId                              │
│ })  ← 【预览流开始播放，静音】                                                 │
│         ↓                                                                    │
│ 用户点击"进入直播间"按钮                                                      │
│         ↓                                                                    │
│ handleEnterLive() → sessionStorage.setItem('fromPreview', '1')              │
│                   → navigate('/live-player?liveId=xxx')                      │
│ 【注意：此时不调用 stopPreloadVideoStream，保持预览流】                        │
└─────────────────────────────────────────────────────────────────────────────┘
                                    ↓
┌─────────────────────────────────────────────────────────────────────────────┐
│                            LivePlayer (直播间页)                              │
├─────────────────────────────────────────────────────────────────────────────┤
│ 组件挂载                                                                      │
│         ↓                                                                    │
│ isFromPreviewRef.current = sessionStorage.getItem('fromPreview') === '1'    │
│         ↓                                                                    │
│ useEffect (依赖: liveId, loginUserInfo?.userId)                              │
│         ↓                                                                    │
│ ┌───────────────────┬───────────────────────────────────────┐               │
│ │ 从预览进入        │ 刷新页面进入                           │               │
│ │ (isFromPreview)   │ (!isFromPreview)                      │               │
│ ├───────────────────┼───────────────────────────────────────┤               │
│ │ 直接调用          │ 先调用 startPreviewStream()           │               │
│ │ joinLiveRoom()    │ → startPreloadVideoStream()           │               │
│ │                   │ → 返回耗时后调用 joinLiveRoom()       │               │
│ └───────────────────┴───────────────────────────────────────┘               │
│         ↓                                                                    │
│ joinLive({ liveId }) ← 【真正进房】                                          │
│         ↓                                                                    │
│ setGiftPlayerView({ view: giftPlayerContainerId })                          │
│         ↓                                                                    │
│ 【事件回调】TUIRoomEvents.onUserVideoStateChanged                            │
│         ↓                                                                    │
│ setRemoteVideoView() + muteRemoteAudioStream(false) ← 【设置视频流+取消静音】 │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 二、关键接口调用时序

### 场景 A：从预览页进入直播间

| 时序 | 页面 | 接口/方法 | 说明 |
|------|------|-----------|------|
| 1 | LiveList | `liveListManager.startPreloadVideoStream()` | 用户点击卡片后，预览弹窗容器就绪时调用 |
| 2 | LiveList | `sessionStorage.setItem('fromPreview', '1')` | 用户点击"进入直播间"，标记来源 |
| 3 | LiveList | `navigate('/live-player?liveId=xxx')` | 路由跳转，**不停止预览流** |
| 4 | LivePlayer | 读取 `sessionStorage.getItem('fromPreview')` | 组件初始化时判断来源 |
| 5 | LivePlayer | `joinLive({ liveId })` | **直接进房**（复用预览流） |
| 6 | LivePlayer | `setGiftPlayerView()` | 进房成功后设置礼物特效容器 |
| 7 | LivePlayer | `onUserVideoStateChanged` 回调触发 | 主播视频状态变化 |
| 8 | LivePlayer | `setRemoteVideoView()` | 回调内设置远端视频视图 |
| 9 | LivePlayer | `muteRemoteAudioStream(false)` | 回调内取消远端音频静音 |

### 场景 B：刷新页面直接进入直播间

| 时序 | 页面 | 接口/方法 | 说明 |
|------|------|-----------|------|
| 1 | LivePlayer | `startPreloadVideoStream()` | 先启动预览流 |
| 2 | LivePlayer | `joinLive({ liveId })` | 预览流就绪后进房 |
| 3 | LivePlayer | `setGiftPlayerView()` | 进房成功后设置礼物特效容器 |
| 4 | LivePlayer | `onUserVideoStateChanged` 回调触发 | 主播视频状态变化 |
| 5 | LivePlayer | `setRemoteVideoView()` | 回调内设置远端视频视图 |
| 6 | LivePlayer | `muteRemoteAudioStream(false)` | 回调内取消远端音频静音 |

---

## 三、回调事件订阅时机

```tsx
// LivePlayer.tsx - useEffect 中订阅
useEffect(() => {
  // RoomEngine 事件
  roomEngine.instance?.on(TUIRoomEvents.onAutoPlayFailed, handleAutoPlayFailed);
  roomEngine.instance?.on(TUIRoomEvents.onUserVideoStateChanged, handleUserVideoStateChanged);
  
  // LiveList 事件
  subscribeEvent(LiveListEvent.ON_LIVE_ENDED, handleLiveEnded);
  subscribeEvent(LiveListEvent.ON_KICKED_OUT_OF_LIVE, handleKickedOutOfLive);
  
  return () => { /* 清理订阅 */ };
}, [/* deps */]);
```

| 事件 | 触发时机 | 回调处理 |
|------|----------|----------|
| `onAutoPlayFailed` | 浏览器自动播放策略阻止 | 弹窗提示用户点击确认 |
| `onUserVideoStateChanged` | 主播视频状态变化（开播/关播） | 设置 `setRemoteVideoView` + `muteRemoteAudioStream` |
| `ON_LIVE_ENDED` | 直播结束 | 显示结束遮罩，跳转列表 |
| `ON_KICKED_OUT_OF_LIVE` | 被踢出直播间 | 弹窗提示，跳转列表 |

---

## 四、退房与清理逻辑

```tsx
// 组件卸载时 (useEffect return)
1. liveListManager.stopPreloadVideoStream({ roomId }) // 停止预加载流
2. leaveLive() // 退出直播间

// 主动退出 (handleLeaveLive)
1. leaveLive()
2. setTimeout 500ms
3. navigate('/live-list')
```

---

## 五、关键代码片段

### 5.1 LiveList - 预览流启动

```tsx
// src/views/LiveList/LiveList.tsx

// 开始预览
const startPreview = useCallback(async (liveInfo: LiveInfo, containerId: string) => {
  const liveListManager = getLiveListManager();
  if (!liveListManager || !document.getElementById(containerId)) return;

  try {
    // 先停止可能存在的预加载流
    try {
      await liveListManager.stopPreloadVideoStream({ roomId: liveInfo.liveId });
    } catch (e) { /* ignore */ }
    
    await liveListManager.startPreloadVideoStream({
      roomId: liveInfo.liveId,
      isMuteAudio: true,
      view: containerId,
    });
  } catch (error) {
    console.error('Failed to start preview:', error);
  }
}, [getLiveListManager]);

// 进入直播间（保持预览流）
const handleEnterLive = useCallback(() => {
  if (!previewLive) return;
  setIsPreviewVisible(false);
  sessionStorage.setItem('fromPreview', '1');  // 标记来源
  const newParams = new URLSearchParams(searchParams);
  newParams.set('liveId', previewLive.liveId);
  navigate(`/live-player?${newParams.toString()}`);
}, [previewLive, searchParams, navigate]);
```

### 5.2 LivePlayer - 进房逻辑

```tsx
// src/views/LivePlayer/LivePlayer.tsx

// 判断是否从预览进入
const isFromPreviewRef = useRef((() => {
  const flag = sessionStorage.getItem('fromPreview') === '1';
  if (flag) sessionStorage.removeItem('fromPreview');
  return flag;
})());

// 启动预览流（返回耗时）
const startPreviewStream = useCallback(async (): Promise<number> => {
  if (!liveId) return 0;
  const liveListManager = getLiveListManager();
  if (!liveListManager) return 0;
  const startTime = performance.now();
  console.log(`[Timing] startPreloadVideoStream start`);
  try {
    await liveListManager.startPreloadVideoStream({
      roomId: liveId,
      isMuteAudio: true,
      view: videoContainerIdRef.current,
    });
    const duration = performance.now() - startTime;
    console.log(`[Timing] startPreloadVideoStream completed, duration: ${duration.toFixed(2)}ms`);
    return duration;
  } catch (error) {
    const duration = performance.now() - startTime;
    console.error(`[Timing] startPreloadVideoStream failed, duration: ${duration.toFixed(2)}ms`, error);
    return duration;
  }
}, [liveId, getLiveListManager]);

// 进房
const joinLiveRoom = useCallback(async (previewDuration = 0) => {
  if (!liveId) return;
  const startTime = performance.now();
  console.log(`[Timing] joinLive start`);
  try {
    const liveInfo = await joinLive({ liveId });
    const joinDuration = performance.now() - startTime;
    const totalDuration = previewDuration + joinDuration;
    console.log(`[Timing] joinLive completed, duration: ${joinDuration.toFixed(2)}ms`);
    if (previewDuration > 0) {
      console.log(`[Timing] Total (preview + join): ${totalDuration.toFixed(2)}ms`);
    }
    setGiftPlayerView({ view: giftPlayerContainerIdRef.current });
  } catch (error) {
    // 错误处理...
  }
}, [liveId, joinLive, navigate]);

// 登录完成后进房
useEffect(() => {
  if (!liveId || !loginUserInfo?.userId || hasJoinedRef.current) return;
  hasJoinedRef.current = true;

  if (isFromPreviewRef.current) {
    joinLiveRoom();  // 从预览进入：直接进房
  } else {
    startPreviewStream().then(previewDuration => joinLiveRoom(previewDuration));  // 刷新：先预览再进房
  }
}, [liveId, loginUserInfo?.userId, joinLiveRoom, startPreviewStream]);
```

### 5.3 LivePlayer - 视频状态回调

```tsx
// src/views/LivePlayer/LivePlayer.tsx

const handleUserVideoStateChanged = useCallback(async (event: any) => {
  if (!event?.userId) return;
  try {
    await roomEngine.instance?.setRemoteVideoView({
      userId: event.userId,
      streamType: TUIVideoStreamType.kCameraStream,
      view: videoContainerIdRef.current,
    });
    await roomEngine.instance?.muteRemoteAudioStream({
      userId: event.userId,
      isMute: false,
    });
  } catch (error) {
    console.error('Video setup failed:', error);
  }
}, [roomEngine]);
```

---

## 六、关键设计要点

1. **预览流复用**：从 `LiveList` 进入 `LivePlayer` 时，**不停止预览流**，通过 `sessionStorage` 标记 `fromPreview`，让 `LivePlayer` 跳过重复调用 `startPreloadVideoStream`

2. **耗时统计**：`LivePlayer` 中用 `performance.now()` 记录 `startPreloadVideoStream` 和 `joinLive` 各阶段耗时

3. **视频容器 ID**：使用 `useRef` + `Date.now()` 生成唯一 ID，避免 DOM 冲突

4. **音频控制**：预览时 `isMuteAudio: true`，进房后在 `onUserVideoStateChanged` 回调中 `muteRemoteAudioStream(false)` 取消静音

5. **防重复进房**：使用 `hasJoinedRef` 标记防止重复调用 `joinLive`

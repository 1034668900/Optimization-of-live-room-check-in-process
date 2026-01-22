import React, { useEffect, useCallback, useState, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useLiveListState, LiveGift, BarrageList, BarrageInput, LiveAudienceList, useLiveAudienceState, LiveListEvent, useRoomEngine, useLoginState } from 'tuikit-atomicx-react';
import { IconChevronLeft, MessageBox, Button } from '@tencentcloud/uikit-base-component-react';
import TUIRoomEngine, { TUIRoomEvents, TUIVideoStreamType } from '@tencentcloud/tuiroom-engine-js';
import { LiveHeader } from '@/components/LiveHeader';
import { setGiftPlayerView } from '../../../node_modules/tuikit-atomicx-react/dist/states/LiveGiftState';
import styles from './LivePlayer.module.scss';

const LivePlayer: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const roomEngine = useRoomEngine();
  const { loginUserInfo } = useLoginState();
  const { currentLive, joinLive, leaveLive, subscribeEvent, unsubscribeEvent } = useLiveListState();
  const { audienceCount } = useLiveAudienceState();

  const [liveEndedOverlayVisible, setLiveEndedOverlayVisible] = useState(false);
  const videoContainerIdRef = useRef(`live-player-video-${Date.now()}`);
  const giftPlayerContainerIdRef = useRef(`gift-player-${Date.now()}`);
  const hasJoinedRef = useRef(false);
  const isFromPreviewRef = useRef((() => {
    const flag = sessionStorage.getItem('fromPreview') === '1';
    if (flag) sessionStorage.removeItem('fromPreview');
    return flag;
  })());

  const liveId = searchParams.get('liveId');

  // ============ 工具方法 ============
  const getLiveListManager = useCallback(() => {
    return roomEngine.instance?.getLiveListManager();
  }, [roomEngine]);

  // ============ 进房逻辑 ============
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

  // 进房（previewDuration 为预览耗时，用于计算总耗时）
  const joinLiveRoom = useCallback(async (previewDuration = 0) => {
    if (!liveId) return;
    const startTime = performance.now();
    console.log(`[Timing] joinLive start`);
    try {
      const liveInfo = await joinLive({ liveId });
      const joinDuration = performance.now() - startTime;
      const totalDuration = previewDuration + joinDuration;
      console.log(`[Timing] joinLive completed, duration: ${joinDuration.toFixed(2)}ms, host: ${liveInfo?.liveOwner?.userId}`);
      if (previewDuration > 0) {
        console.log(`[Timing] Total (preview + join): ${totalDuration.toFixed(2)}ms`);
      }
      setGiftPlayerView({ view: giftPlayerContainerIdRef.current });
    } catch (error) {
      const joinDuration = performance.now() - startTime;
      console.error(`[Timing] joinLive failed, duration: ${joinDuration.toFixed(2)}ms`, error);
      hasJoinedRef.current = false;
      MessageBox.alert({
        content: '进入直播间失败',
        confirmText: '确认',
        showClose: false,
        modal: true,
        callback: () => navigate('/live-list'),
      });
    }
  }, [liveId, joinLive, navigate]);

  // 登录完成后进房（预览进入直接进房，刷新先启动预览流再进房）
  useEffect(() => {
    if (!liveId || !loginUserInfo?.userId || hasJoinedRef.current) return;
    hasJoinedRef.current = true;

    if (isFromPreviewRef.current) {
      joinLiveRoom();
    } else {
      startPreviewStream().then(previewDuration => joinLiveRoom(previewDuration));
    }
  }, [liveId, loginUserInfo?.userId, joinLiveRoom, startPreviewStream]);

  // ============ 退房逻辑 ============
  const handleLeaveLive = useCallback(async () => {
    hasJoinedRef.current = false;
    try {
      await leaveLive();
      await new Promise(resolve => setTimeout(resolve, 500));
      navigate('/live-list');
    } catch (error) {
      console.error('Failed to leave live:', error);
      try { await roomEngine.instance?.exitRoom(); } catch (e) { /* ignore */ }
      await new Promise(resolve => setTimeout(resolve, 500));
      navigate('/live-list');
    }
  }, [leaveLive, navigate, roomEngine]);

  // 组件卸载时清理
  useEffect(() => {
    return () => {
      // 停止预加载流
      try {
        const liveListManager = getLiveListManager();
        if (liveListManager && liveId) {
          liveListManager.stopPreloadVideoStream({ roomId: liveId });
        }
      } catch (e) { /* ignore */ }
      // 确保退房
      if (hasJoinedRef.current) {
        hasJoinedRef.current = false;
        leaveLive().catch(() => { });
      }
    };
  }, [leaveLive, getLiveListManager, liveId]);

  // ============ 事件处理 ============
  const handleAutoPlayFailed = useCallback(() => {
    MessageBox.alert({
      content: '自动播放失败，请点击确认开始播放',
      confirmText: '确认',
      showClose: false,
      modal: true,
    });
  }, []);

  const handleKickedOutOfLive = useCallback(() => {
    MessageBox.alert({
      title: '无法观看',
      content: '您已被移出直播间',
      confirmText: '返回首页',
      showClose: false,
      modal: true,
      callback: () => navigate('/live-list'),
    });
  }, [navigate]);

  const handleLiveEnded = useCallback(() => {
    setLiveEndedOverlayVisible(true);
    navigate('/live-list');
  }, [navigate]);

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

  // 事件订阅
  useEffect(() => {
    const bindEvents = () => {
      roomEngine.instance?.on(TUIRoomEvents.onAutoPlayFailed, handleAutoPlayFailed);
      roomEngine.instance?.on(TUIRoomEvents.onUserVideoStateChanged, handleUserVideoStateChanged);
    };

    if (roomEngine.instance) {
      bindEvents();
    } else {
      TUIRoomEngine.once('ready', bindEvents);
    }

    subscribeEvent(LiveListEvent.ON_LIVE_ENDED, handleLiveEnded);
    subscribeEvent(LiveListEvent.ON_KICKED_OUT_OF_LIVE, handleKickedOutOfLive);

    return () => {
      roomEngine.instance?.off(TUIRoomEvents.onAutoPlayFailed, handleAutoPlayFailed);
      roomEngine.instance?.off(TUIRoomEvents.onUserVideoStateChanged, handleUserVideoStateChanged);
      unsubscribeEvent(LiveListEvent.ON_LIVE_ENDED, handleLiveEnded);
      unsubscribeEvent(LiveListEvent.ON_KICKED_OUT_OF_LIVE, handleKickedOutOfLive);
    };
  }, [handleAutoPlayFailed, handleUserVideoStateChanged, handleLiveEnded, handleKickedOutOfLive, roomEngine, subscribeEvent, unsubscribeEvent]);

  return (
    <div className={styles.livePlayer}>
      <LiveHeader className={styles.livePlayer__header} loginButtonVisible={false} />
      <div className={styles.livePlayer__body}>
        <div className={styles.livePlayer__left}>
          <div className={styles.livePlayer__stageHeader}>
            <IconChevronLeft
              className={styles.livePlayer__backBtn}
              size="28"
              onClick={handleLeaveLive}
            />
            <div className={styles.livePlayer__hostAvatar}>
              {currentLive?.liveOwner?.avatarUrl ? (
                <img src={currentLive.liveOwner.avatarUrl} alt="avatar" />
              ) : (
                <span>{(currentLive?.liveOwner?.userName || currentLive?.liveOwner?.userId || 'H').charAt(0)}</span>
              )}
            </div>
            <span className={styles.livePlayer__hostName}>
              {currentLive?.liveOwner?.userName || currentLive?.liveOwner?.userId}
            </span>
          </div>

          {/* 视频容器 - 使用新的容器 ID */}
          <div className={styles.livePlayer__videoContainer}>
            <div
              id={videoContainerIdRef.current}
              className={styles.livePlayer__videoView}
            />
            {/* 特效礼物播放层 */}
            <div
              id={giftPlayerContainerIdRef.current}
              className={styles.livePlayer__giftPlayerView}
            />
            {liveEndedOverlayVisible && (
              <div className={styles.livePlayer__liveEndedOverlay}>
                <div className={styles.livePlayer__liveEndedContent}>
                  <div className={styles.livePlayer__liveEndedIcon}>📺</div>
                  <div className={styles.livePlayer__liveEndedText}>直播已结束</div>
                  <Button type="default" onClick={handleLeaveLive}>返回直播列表</Button>
                </div>
              </div>
            )}
          </div>
          <div className={`${styles.livePlayer__giftContainer} ${liveEndedOverlayVisible ? styles.disabled : ''}`}>
            <LiveGift />
          </div>
        </div>

        <div className={styles.livePlayer__right}>
          <div className={styles.livePlayer__audienceList}>
            <div className={styles.livePlayer__panelTitle}>
              <span>观众列表</span>
              <span className={styles.livePlayer__count}>({audienceCount})</span>
            </div>
            <div className={styles.livePlayer__panelContent}>
              <LiveAudienceList height="100%" />
            </div>
          </div>

          <div className={styles.livePlayer__messageList}>
            <div className={styles.livePlayer__panelTitle}>
              <span>弹幕消息</span>
            </div>
            <div className={styles.livePlayer__messageContent}>
              <BarrageList />
              <BarrageInput />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LivePlayer;

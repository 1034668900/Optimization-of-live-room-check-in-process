import React, { useCallback, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { LiveInfo, LiveList as LiveListView, useLoginState, useRoomEngine } from 'tuikit-atomicx-react';
import { MessageBox } from '@tencentcloud/uikit-base-component-react';
import { LiveHeader } from '@/components/LiveHeader';
import { PreviewModal } from '@/components/PreviewModal';
import styles from './LiveList.module.scss';

const DEFAULT_COLUMN_COUNT = 5;

const LiveList: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { loginUserInfo } = useLoginState();
  const roomEngine = useRoomEngine();

  const [previewContainerId, setPreviewContainerId] = useState(`preview-container-${Date.now()}`);
  const [previewLive, setPreviewLive] = useState<LiveInfo | null>(null);
  const [isPreviewVisible, setIsPreviewVisible] = useState(false);

  // 获取 LiveListManager
  const getLiveListManager = useCallback(() => {
    return roomEngine.instance?.getLiveListManager();
  }, [roomEngine]);

  // 开始预览
  const startPreview = useCallback(async (liveInfo: LiveInfo, containerId: string) => {
    const liveListManager = getLiveListManager();
    if (!liveListManager || !document.getElementById(containerId)) return;

    try {
      // 先停止可能存在的预加载流
      try {
        await liveListManager.stopPreloadVideoStream({ roomId: liveInfo.liveId });
      } catch (e) {
        // ignore
      }
      await liveListManager.startPreloadVideoStream({
        roomId: liveInfo.liveId,
        isMuteAudio: true,
        view: containerId,
      });
    } catch (error) {
      console.error('Failed to start preview:', error);
    }
  }, [getLiveListManager]);

  // 停止预览
  const stopPreview = useCallback(async (liveId: string) => {
    const liveListManager = getLiveListManager();
    if (!liveListManager) return;

    try {
      await liveListManager.stopPreloadVideoStream({ roomId: liveId });
    } catch (error) {
      console.error('Failed to stop preview:', error);
    }
  }, [getLiveListManager]);

  // 点击直播间卡片 - 打开预览
  const handleLiveRoomClick = useCallback((liveInfo: LiveInfo) => {
    if (loginUserInfo?.userId === liveInfo.liveOwner?.userId) {
      MessageBox.alert({ title: '提示', content: '无法观看自己的直播' });
      return;
    }
    setPreviewContainerId(`preview-container-${Date.now()}`);
    setPreviewLive(liveInfo);
    setIsPreviewVisible(true);
  }, [loginUserInfo?.userId]);

  // 预览容器就绪
  const handleContainerReady = useCallback((containerId: string) => {
    if (previewLive) startPreview(previewLive, containerId);
  }, [previewLive, startPreview]);

  // 关闭预览
  const handleClosePreview = useCallback(async () => {
    if (previewLive) await stopPreview(previewLive.liveId);
    setIsPreviewVisible(false);
    setPreviewLive(null);
  }, [previewLive, stopPreview]);

  // 进入直播间（保持预览流）
  const handleEnterLive = useCallback(() => {
    if (!previewLive) return;
    setIsPreviewVisible(false);
    sessionStorage.setItem('fromPreview', '1');
    const newParams = new URLSearchParams(searchParams);
    newParams.set('liveId', previewLive.liveId);
    navigate(`/live-player?${newParams.toString()}`);
  }, [previewLive, searchParams, navigate]);

  return (
    <div className={styles.liveList}>
      <div className={styles.liveList__header}>
        <LiveHeader />
      </div>
      <div className={styles.liveList__content}>
        <LiveListView columnCount={DEFAULT_COLUMN_COUNT} onLiveRoomClick={handleLiveRoomClick} />
      </div>
      <PreviewModal
        visible={isPreviewVisible}
        liveInfo={previewLive}
        containerId={previewContainerId}
        onClose={handleClosePreview}
        onEnter={handleEnterLive}
        onContainerReady={handleContainerReady}
      />
    </div>
  );
};

export default LiveList;

import React, { useCallback, useEffect, useState } from 'react';
import { LiveInfo } from 'tuikit-atomicx-react';
import styles from './PreviewModal.module.scss';

interface PreviewModalProps {
  visible: boolean;
  liveInfo: LiveInfo | null;
  containerId: string;
  onClose: () => void;
  onEnter: () => void;
  onContainerReady?: (containerId: string) => void;
}

export const PreviewModal: React.FC<PreviewModalProps> = ({
  visible,
  liveInfo,
  containerId,
  onClose,
  onEnter,
  onContainerReady,
}) => {
  const [isLoading, setIsLoading] = useState(true);

  const handleOverlayClick = useCallback((e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  }, [onClose]);

  // 弹窗显示时锁定 body 滚动，防止布局抖动
  useEffect(() => {
    if (visible) {
      setIsLoading(true);
      const scrollBarWidth = window.innerWidth - document.documentElement.clientWidth;
      document.body.style.overflow = 'hidden';
      document.body.style.paddingRight = `${scrollBarWidth}px`;
      
      // 模拟加载完成
      const timer = setTimeout(() => setIsLoading(false), 1500);
      
      return () => {
        document.body.style.overflow = '';
        document.body.style.paddingRight = '';
        clearTimeout(timer);
      };
    }
  }, [visible]);

  // 容器挂载后通知父组件
  useEffect(() => {
    if (visible && liveInfo && containerId) {
      onContainerReady?.(containerId);
    }
  }, [visible, liveInfo, containerId, onContainerReady]);

  if (!visible || !liveInfo) return null;

  return (
    <div className={styles.previewModal} onClick={handleOverlayClick}>
      <div className={styles.previewModal__content} onClick={(e) => e.stopPropagation()}>
        {/* 头部 */}
        <div className={styles.previewModal__header}>
          <div className={styles.previewModal__hostInfo}>
            <div className={styles.previewModal__avatar}>
              {liveInfo.liveOwner?.avatarUrl ? (
                <img src={liveInfo.liveOwner.avatarUrl} alt="avatar" />
              ) : (
                <span>{(liveInfo.liveOwner?.userName || liveInfo.liveOwner?.userId || 'H').charAt(0).toUpperCase()}</span>
              )}
            </div>
            <div className={styles.previewModal__hostName}>
              {liveInfo.liveOwner?.userName || liveInfo.liveOwner?.userId}
            </div>
          </div>
          <button className={styles.previewModal__closeBtn} onClick={onClose}>
            ✕
          </button>
        </div>

        {/* 视频预览区域 */}
        <div className={styles.previewModal__videoArea}>
          <div 
            id={containerId}
            className={styles.previewModal__videoContainer}
          />
          
          {/* 加载状态 */}
          {isLoading && (
            <div className={styles.previewModal__loadingOverlay}>
              <div className={styles.previewModal__spinner} />
              <span className={styles.previewModal__loadingText}>加载预览中...</span>
            </div>
          )}
          
          {/* 静音提示 */}
          <div className={styles.previewModal__muteHint}>预览静音</div>
          
          {/* LIVE 标签 */}
          <div className={styles.previewModal__liveTag}>LIVE</div>
        </div>

        {/* 底部 */}
        <div className={styles.previewModal__footer}>
          <div className={styles.previewModal__liveTitle}>
            {liveInfo?.liveName || '直播间'}
          </div>
          <button className={styles.previewModal__enterBtn} onClick={onEnter}>
            进入直播间
          </button>
        </div>
      </div>
    </div>
  );
};

<script setup lang="ts">
import { onLaunch, onShow, onHide } from '@dcloudio/uni-app';
import { initAuth, startHeartbeat, stopHeartbeat } from './stores/treeStore';

onLaunch(() => {
  console.log('心动小树启动');
});

onShow(() => {
  if (initAuth()) startHeartbeat();
});

onHide(() => {
  stopHeartbeat();
});
</script>

<style>
/* ============================================================
   心动小树 · 设计 Tokens（纸艺绘本 / 手帐风）
   详见 docs/心动小树-美术风格提案.md
   ============================================================ */
page {
  background-color: #f6efdd;
  color: #3e2c23;
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', 'Helvetica Neue', sans-serif;
  font-size: 28rpx;

  --paper: #f6efdd;
  --paper-card: #fffbf0;
  --paper-deep: #efe2c6;
  --ink: #3e2c23;
  --ink-soft: #6b5544;
  --ink-mute: #9a8672;
  --line: #d8c7a8;
  --line-soft: #e6d9bf;
  --shadow: rgba(62, 44, 35, 0.14);
  --shadow-hard: rgba(62, 44, 35, 0.22);

  --moss: #7f9e63;
  --moss-deep: #4c6b3f;
  --moss-ink: #5f7f4a;
  --moss-soft: #dce7c8;

  --terra: #a9552f;
  --terra-deep: #8a4425;
  --terra-soft: #f3ddcb;

  --rose: #b9534d;
  --rose-soft: #f6dcd8;

  --mist: #6f8f9b;
  --mist-soft: #dfe9ec;

  --honey: #d9a441;
  --honey-soft: #f7e8c4;

  --cream: #fff9ee;
  --font-display: 'Songti SC', 'STSong', 'Noto Serif CJK SC', 'Source Han Serif SC', 'SimSun', serif;
}

/* 小程序端标签选择器 */
view,
text,
button,
input,
textarea,
scroll-view,
image {
  box-sizing: border-box;
}

/* #ifdef H5 */
/* H5 端 uni-app 会把 view 编译为 uni-view 自定义标签，需要针对标签名补充盒模型 */
uni-view,
uni-text,
uni-button,
uni-input,
uni-textarea,
uni-scroll-view,
uni-image,
uni-swiper,
div {
  box-sizing: border-box;
}
/* #endif */

button {
  padding: 0;
  margin: 0;
  line-height: normal;
  background: transparent;
  border-radius: 0;
}
button::after {
  border: none;
}

/* ---------- 通用纸艺组件 ---------- */
.p-card {
  background: var(--paper-card);
  border: 2rpx solid var(--line);
  border-radius: 20rpx;
  box-shadow: 6rpx 6rpx 0 var(--shadow);
}

.p-title {
  font-family: var(--font-display);
  font-weight: 700;
  color: var(--ink);
  letter-spacing: 1rpx;
}

.p-tag {
  display: inline-flex;
  align-items: center;
  padding: 4rpx 14rpx;
  border-radius: 10rpx;
  font-size: 20rpx;
  font-weight: 600;
  border: 2rpx solid rgba(62, 44, 35, 0.18);
  line-height: 1.5;
}
.p-tag.moss {
  background: var(--moss-soft);
  color: var(--moss-deep);
}
.p-tag.terra {
  background: var(--terra-soft);
  color: var(--terra-deep);
}
.p-tag.rose {
  background: var(--rose-soft);
  color: var(--rose);
}
.p-tag.honey {
  background: var(--honey-soft);
  color: #8a6420;
}
.p-tag.mist {
  background: var(--mist-soft);
  color: #45636e;
}

.p-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10rpx;
  height: 84rpx;
  padding: 0 32rpx;
  border-radius: 18rpx;
  border: 2rpx solid var(--ink);
  box-shadow: 5rpx 5rpx 0 var(--shadow-hard);
  font-size: 28rpx;
  font-weight: 700;
  font-family: var(--font-display);
  letter-spacing: 1rpx;
}
.p-btn-primary {
  background: var(--terra);
  color: var(--cream);
}
.p-btn-moss {
  background: var(--moss-deep);
  color: var(--cream);
}
.p-btn-ghost {
  background: var(--paper-card);
  color: var(--ink);
}
.p-btn:active {
  transform: translate(3rpx, 3rpx);
  box-shadow: 2rpx 2rpx 0 var(--shadow-hard);
}

.p-input {
  width: 100%;
  height: 84rpx;
  background: #fffdf6;
  border: 2rpx solid var(--line);
  border-radius: 16rpx;
  padding: 0 24rpx;
  font-size: 28rpx;
  color: var(--ink);
}
.p-input:focus {
  border-color: var(--moss-deep);
}

.paper-dots {
  background-image: radial-gradient(rgba(62, 44, 35, 0.07) 1.6rpx, transparent 1.6rpx);
  background-size: 16rpx 16rpx;
}
</style>

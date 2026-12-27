<template>
  <view class="login-scene paper-dots">
    <image class="scene-sun" :src="ART.sky.sun" mode="aspectFit" />
    <image class="scene-cloud cloud-1" :src="ART.sky.cloud" mode="aspectFit" />
    <image class="scene-cloud cloud-2" :src="ART.sky.cloud" mode="aspectFit" />
    <image class="scene-hills" :src="ART.sky.hills" mode="scaleToFill" />

    <view class="login-wrap">
      <view class="hero">
        <image class="hero-tree" :src="heroTree" mode="aspectFit" />
      </view>

      <view class="login-card">
        <view class="tape"></view>
        <text class="title p-title">心动小树</text>
        <text class="subtitle">和 TA 一起种一棵会开花的树</text>

        <!-- #ifdef MP-WEIXIN -->
        <button class="wx-btn" :disabled="busy" @tap="onWxLogin">微信一键登录</button>
        <view class="divider"><text>或使用演示账号体验</text></view>
        <!-- #endif -->

        <view class="demo-block">
          <!-- #ifndef MP-WEIXIN -->
          <text class="demo-title">演示账号 · 一键体验</text>
          <!-- #endif -->
          <view class="demo-row">
            <view class="demo-account" @tap="quickLogin('user_A')">
              <view class="stamp stamp-a">澈</view>
              <text class="acc-name">阿澈</text>
              <text class="acc-id">user_A</text>
            </view>
            <view class="demo-account" @tap="quickLogin('user_B')">
              <view class="stamp stamp-b">鹿</view>
              <text class="acc-name">林小鹿</text>
              <text class="acc-id">user_B</text>
            </view>
          </view>

          <view class="divider"><text>或使用自定义用户 ID</text></view>
          <input class="p-input field-gap" v-model="userId" placeholder="输入用户 ID，如 user_C" maxlength="32" />
          <input class="p-input field-gap" v-model="nickname" placeholder="昵称（选填，仅新用户生效）" maxlength="16" />
          <text class="id-hint">ID 必须与对方发起合种时填写的完全一致（区分 user_ 前缀，如对方填的是 ccc 就不要输成 user_ccc）</text>
          <button class="login-btn" :disabled="busy" @tap="onCustomLogin">
            {{ busy ? '进入中...' : '进入小树' }}
          </button>
        </view>

        <text class="tip">用两个账号分别登录就能模拟双人互动：一方操作后 2 小时内另一方再操作，触发「默契暴击」额外 +50 成长值</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import { initAuth, loginDemo, loginByWeixinCode, resolveInitialTree } from '../../stores/treeStore';
import { ART, treeArt } from '../../config/art';

const userId = ref('');
const nickname = ref('');
const busy = ref(false);
const heroTree = treeArt(3);

async function enter() {
  const target = await resolveInitialTree();
  uni.reLaunch({ url: target === 'tree' ? '/pages/tree/index' : '/pages/bind/index' });
}

async function quickLogin(id: string) {
  if (busy.value) return;
  busy.value = true;
  try {
    const ok = await loginDemo(id);
    if (ok) await enter();
  } finally {
    busy.value = false;
  }
}

async function onCustomLogin() {
  if (busy.value) return;
  busy.value = true;
  try {
    const ok = await loginDemo(userId.value, nickname.value);
    if (ok) await enter();
  } finally {
    busy.value = false;
  }
}

async function onWxLogin() {
  if (busy.value) return;
  busy.value = true;
  try {
    const ok = await loginByWeixinCode();
    if (ok) await enter();
  } finally {
    busy.value = false;
  }
}

onLoad(() => {
  if (initAuth()) {
    resolveInitialTree().then((target) => {
      uni.reLaunch({ url: target === 'tree' ? '/pages/tree/index' : '/pages/bind/index' });
    });
  }
});
</script>

<style scoped>
.login-scene {
  position: relative;
  min-height: 100vh;
  padding: 56rpx 36rpx 60rpx;
  display: flex;
  flex-direction: column;
  justify-content: center;
  overflow: hidden;
  background-color: var(--paper);
}
.scene-sun {
  position: absolute;
  top: 64rpx;
  right: 44rpx;
  width: 120rpx;
  height: 120rpx;
  z-index: 0;
}
.scene-cloud {
  position: absolute;
  height: 76rpx;
  z-index: 0;
}
.cloud-1 {
  top: 150rpx;
  left: -20rpx;
  width: 150rpx;
  animation: drift 28s ease-in-out infinite;
}
.cloud-2 {
  top: 90rpx;
  left: 34%;
  width: 112rpx;
  opacity: 0.8;
  animation: drift 36s ease-in-out infinite reverse;
}
@keyframes drift {
  0%,
  100% {
    transform: translateX(0);
  }
  50% {
    transform: translateX(40rpx);
  }
}
.scene-hills {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  width: 100%;
  height: 300rpx;
  z-index: 0;
}

.login-wrap {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.hero {
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 6rpx;
}
.hero-tree {
  width: 300rpx;
  height: 300rpx;
}

.login-card {
  position: relative;
  width: 100%;
  background: var(--paper-card);
  border: 2rpx solid var(--ink);
  border-radius: 24rpx;
  box-shadow: 8rpx 8rpx 0 var(--shadow-hard);
  padding: 60rpx 36rpx 36rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.tape {
  position: absolute;
  top: -20rpx;
  left: 50%;
  margin-left: -70rpx;
  width: 140rpx;
  height: 36rpx;
  background: rgba(217, 164, 65, 0.68);
  border-left: 2rpx dashed rgba(62, 44, 35, 0.28);
  border-right: 2rpx dashed rgba(62, 44, 35, 0.28);
  transform: rotate(-2deg);
}
.title {
  font-size: 52rpx;
  letter-spacing: 4rpx;
  line-height: 1.3;
}
.subtitle {
  margin-top: 8rpx;
  font-size: 26rpx;
  color: var(--ink-soft);
}

.wx-btn {
  margin-top: 36rpx;
  width: 100%;
  height: 88rpx;
  line-height: 84rpx;
  border-radius: 18rpx;
  background: var(--moss-deep);
  color: var(--cream);
  border: 2rpx solid var(--ink);
  box-shadow: 5rpx 5rpx 0 var(--shadow-hard);
  font-size: 30rpx;
  font-weight: 700;
  font-family: var(--font-display);
  letter-spacing: 1rpx;
}
.wx-btn::after {
  border: none;
}

.demo-block {
  width: 100%;
  margin-top: 30rpx;
}
.demo-title {
  display: block;
  font-size: 24rpx;
  color: var(--ink-soft);
  text-align: center;
  margin-bottom: 18rpx;
}
.demo-row {
  display: flex;
  gap: 20rpx;
}
.demo-account {
  flex: 1;
  background: #fffdf6;
  border: 2rpx solid var(--line);
  border-radius: 18rpx;
  padding: 24rpx 0 20rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6rpx;
  box-shadow: 4rpx 4rpx 0 var(--shadow);
}
.demo-account:active {
  transform: translate(2rpx, 2rpx);
  box-shadow: 2rpx 2rpx 0 var(--shadow);
}
.stamp {
  width: 72rpx;
  height: 72rpx;
  border-radius: 50%;
  border: 2rpx solid var(--ink);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 34rpx;
  color: var(--ink);
}
.stamp-a {
  background: var(--moss-soft);
}
.stamp-b {
  background: var(--terra-soft);
}
.acc-name {
  font-size: 28rpx;
  font-weight: 700;
  color: var(--ink);
  font-family: var(--font-display);
}
.acc-id {
  font-size: 20rpx;
  color: var(--ink-mute);
}

.divider {
  display: flex;
  align-items: center;
  gap: 16rpx;
  margin: 28rpx 0 20rpx;
  width: 100%;
}
.divider::before,
.divider::after {
  content: '';
  flex: 1;
  height: 0;
  border-top: 2rpx dashed var(--line);
}
.divider text {
  font-size: 22rpx;
  color: var(--ink-mute);
}
.field-gap {
  margin-bottom: 16rpx;
}
.id-hint {
  display: block;
  margin: -6rpx 4rpx 18rpx;
  font-size: 20rpx;
  line-height: 1.5;
  color: var(--ink-mute);
}
.login-btn {
  margin-top: 8rpx;
  width: 100%;
  height: 88rpx;
  line-height: 84rpx;
  border-radius: 18rpx;
  background: var(--terra);
  color: var(--cream);
  border: 2rpx solid var(--ink);
  box-shadow: 5rpx 5rpx 0 var(--shadow-hard);
  font-size: 30rpx;
  font-weight: 700;
  font-family: var(--font-display);
  letter-spacing: 2rpx;
}
.login-btn::after {
  border: none;
}
.tip {
  margin-top: 26rpx;
  font-size: 22rpx;
  line-height: 1.7;
  color: var(--ink-mute);
  text-align: center;
}
</style>

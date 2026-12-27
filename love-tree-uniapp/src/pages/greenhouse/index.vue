<template>
  <view class="page paper-dots">
    <view class="nav">
      <view class="nav-btn" @tap="goBack">返回</view>
      <text class="nav-title p-title">回忆温室</text>
      <view class="nav-btn placeholder"></view>
    </view>

    <scroll-view scroll-y class="content">
      <view class="intro paper-card">
        <image class="intro-art" :src="ART.ui.greenhouse" mode="aspectFit" />
        <text class="intro-text">每一棵被移栽的小树，都是你们认真了解过彼此的证明</text>
      </view>

      <view v-if="treeState.greenhouse.length === 0" class="empty-card paper-card">
        <image class="empty-art" :src="ART.trees[0]" mode="aspectFit" />
        <text class="empty-title p-title">温室里还空空的</text>
        <text class="empty-sub">当一段合种关系被温柔地移栽到这里，回忆就会生根发芽</text>
      </view>

      <view v-for="g in treeState.greenhouse" :key="g.treeId" class="gh-card paper-card">
        <view class="gh-top">
          <view class="gh-tile">
            <image class="gh-tree" :src="treeArt(g.level)" mode="aspectFit" />
          </view>
          <view class="gh-meta">
            <text class="gh-name p-title">{{ g.treeName }}</text>
            <text class="gh-sub">{{ g.mode === 'solo' ? '个人小树' : '与 ' + g.partnerName }} · 第 {{ g.days }} 天 · Lv.{{ g.level }} {{ g.levelName }}</text>
          </view>
          <text class="gh-exp">{{ g.exp }} 成长值</text>
        </view>
        <view class="gh-divider"></view>
        <view class="gh-bottom">
          <text class="gh-date">移栽时间：{{ formatDateTime(g.transplantedAt) }}</text>
          <text v-if="g.lastLog" class="gh-last">“{{ g.lastLog.text }}”</text>
        </view>
      </view>
    </scroll-view>
  </view>
</template>

<script setup lang="ts">
import { onShow } from '@dcloudio/uni-app';
import { treeState, initAuth, loadGreenhouse } from '../../stores/treeStore';
import { formatDateTime } from '../../utils/format';
import { ART, treeArt } from '../../config/art';

onShow(() => {
  if (!initAuth()) {
    uni.reLaunch({ url: '/pages/login/index' });
    return;
  }
  loadGreenhouse();
});

function goBack() {
  uni.navigateBack({ delta: 1 });
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  background-color: var(--paper);
  display: flex;
  flex-direction: column;
}
.nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 84rpx 28rpx 18rpx;
}
.nav-btn {
  min-width: 110rpx;
  height: 62rpx;
  line-height: 58rpx;
  padding: 0 22rpx;
  text-align: center;
  font-size: 26rpx;
  color: var(--ink);
  background: var(--paper-card);
  border: 2rpx solid var(--line);
  border-radius: 14rpx;
  box-shadow: 3rpx 3rpx 0 var(--shadow);
  font-weight: 600;
}
.nav-btn.placeholder {
  opacity: 0;
  box-shadow: none;
}
.nav-title {
  font-size: 36rpx;
}
.content {
  flex: 1;
  padding: 10rpx 28rpx 60rpx;
  height: calc(100vh - 164rpx);
  height: calc(100dvh - 164rpx);
}
.intro {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 18rpx 22rpx;
  margin-bottom: 20rpx;
  border-radius: 16rpx;
}
.intro-art {
  width: 56rpx;
  height: 56rpx;
  flex-shrink: 0;
}
.intro-text {
  font-size: 24rpx;
  color: var(--ink-soft);
  line-height: 1.55;
}
.empty-card {
  padding: 64rpx 40rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
}
.empty-art {
  width: 170rpx;
  height: 170rpx;
  opacity: 0.85;
}
.empty-title {
  font-size: 30rpx;
}
.empty-sub {
  font-size: 24rpx;
  color: var(--ink-mute);
  text-align: center;
  line-height: 1.6;
}
.gh-card {
  padding: 22rpx;
  margin-bottom: 16rpx;
}
.gh-top {
  display: flex;
  align-items: center;
  gap: 16rpx;
}
.gh-tile {
  width: 92rpx;
  height: 92rpx;
  border-radius: 18rpx;
  background: var(--mist-soft);
  border: 2rpx solid var(--line);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.gh-tree {
  width: 80rpx;
  height: 80rpx;
}
.gh-meta {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.gh-name {
  font-size: 30rpx;
}
.gh-sub {
  font-size: 22rpx;
  color: var(--ink-soft);
  margin-top: 6rpx;
}
.gh-exp {
  font-size: 22rpx;
  color: var(--moss-deep);
  font-weight: 700;
  font-family: var(--font-display);
}
.gh-divider {
  height: 0;
  border-top: 2rpx dashed var(--line-soft);
  margin: 18rpx 0 14rpx;
}
.gh-bottom {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.gh-date {
  font-size: 22rpx;
  color: var(--ink-mute);
}
.gh-last {
  font-size: 24rpx;
  color: var(--ink-soft);
  line-height: 1.6;
}
</style>

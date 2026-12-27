<template>
  <view class="page paper-dots">
    <view class="nav">
      <view v-if="treeState.treeId" class="nav-btn" @tap="goBack">返回</view>
      <view v-else class="nav-btn placeholder"></view>
      <text class="nav-title p-title">我的合种</text>
      <view class="nav-btn" @tap="onLogout">退出</view>
    </view>

    <scroll-view scroll-y class="content">
      <view class="notice paper-card">
        <view class="notice-stamp">{{ nameInitial }}</view>
        <text class="notice-text">当前登录：{{ treeState.user ? treeState.user.nickname : '' }}（{{ treeState.user ? treeState.user.id : '' }}）</text>
      </view>

      <view class="section-title"><text class="p-title">我的小树</text><view class="rule"></view></view>
      <view v-if="soloTree" class="tree-card paper-card">
        <view class="tree-card-top" @tap="enterTree(soloTree.treeId)">
          <view class="tree-tile">
            <image class="tree-mini" :src="treeArt(soloTree.level)" mode="aspectFit" />
          </view>
          <view class="tree-meta">
            <view class="tree-name-row">
              <text class="tree-name p-title">{{ soloTree.treeName }}</text>
              <text class="mode-tag">个人</text>
            </view>
            <text class="tree-sub">个人小树 · 第 {{ soloTree.days }} 天 · Lv.{{ soloTree.level }} {{ soloTree.levelName }}</text>
          </view>
          <text class="tree-exp">{{ soloTree.exp }}/3500</text>
        </view>
        <view class="tree-actions">
          <button class="btn-enter" @tap="enterTree(soloTree.treeId)">照顾我的小树</button>
          <button class="btn-ghost" @tap="onTransplant(soloTree)">移栽到温室</button>
        </view>
      </view>
      <view v-else class="form-card paper-card">
        <text class="label">给自己种一棵小树</text>
        <input class="p-input field-gap" v-model="soloName" placeholder="2-12 个字，如：小北的树" maxlength="12" />
        <button class="btn-bind" :disabled="creating" @tap="onCreateSolo">{{ creating ? '种树中...' : '种下我的小树' }}</button>
        <text class="hint">每人同时最多一棵个人小树，可以浇水、施肥、换装扮；和 TA 结合后，两棵小树的成长值会合并在一起</text>
      </view>

      <template v-if="coupleTrees.length > 0">
        <view class="section-title"><text class="p-title">合种中的小树</text><view class="rule"></view></view>
        <view v-for="t in coupleTrees" :key="t.treeId" class="tree-card paper-card">
          <view class="tree-card-top" @tap="enterTree(t.treeId)">
            <view class="tree-tile">
              <image class="tree-mini" :src="treeArt(t.level)" mode="aspectFit" />
            </view>
            <view class="tree-meta">
              <text class="tree-name p-title">{{ t.treeName }}</text>
              <text class="tree-sub">与 {{ t.partnerName }} 合种第 {{ t.days }} 天 · Lv.{{ t.level }} {{ t.levelName }}</text>
            </view>
            <text class="tree-exp">{{ t.exp }}/3500</text>
          </view>
          <view class="tree-actions">
            <button class="btn-enter" @tap="enterTree(t.treeId)">进入小树</button>
            <button class="btn-ghost" @tap="onTransplant(t)">移栽到温室</button>
          </view>
        </view>
      </template>

      <view class="section-title"><text class="p-title">和 TA 结合</text><view class="rule"></view></view>
      <view class="form-card paper-card">
        <text class="label">TA 的用户 ID</text>
        <input class="p-input field-gap" v-model="partnerId" placeholder="如 user_B" maxlength="64" />
        <text class="label">小树名字（选填）</text>
        <input class="p-input field-gap" v-model="treeName" placeholder="新建或单方小树时生效；双方都有树时保留发起方树名" maxlength="12" />
        <button class="btn-bind" :disabled="binding" @tap="onBind">{{ binding ? '结合中...' : '和 TA 结合' }}</button>
        <text class="hint">双方都有自己的小树 → 合成一棵，成长值相加；只有一方有小树 → 直接共用并保留成长值；都没有 → 按上面的名字种下新树。每人同时最多照顾 {{ maxActive }} 棵小树，对方需先登录过且已实名。</text>
      </view>

      <view class="greenhouse-entry paper-card" @tap="goGreenhouse">
        <view class="gh-left">
          <view class="gh-tile">
            <image class="gh-icon" :src="ART.ui.greenhouse" mode="aspectFit" />
          </view>
          <view>
            <text class="gh-title p-title">回忆温室</text>
            <text class="gh-sub">曾经一起种过的树，都留在这里</text>
          </view>
        </view>
        <text class="gh-count">{{ treeState.greenhouseCount }} 棵 ›</text>
      </view>
    </scroll-view>
  </view>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { onShow, onHide, onUnload } from '@dcloudio/uni-app';
import {
  treeState,
  initAuth,
  loadTreeList,
  bindTree,
  createSoloTree,
  transplantTree,
  logout,
  startHeartbeat,
  stopHeartbeat,
  toast
} from '../../stores/treeStore';
import { ART, treeArt } from '../../config/art';
import type { TreeListItem } from '../../api/types';

const partnerId = ref('');
const treeName = ref('');
const soloName = ref('我的小树');
const binding = ref(false);
const creating = ref(false);
const maxActive = 2;

const nameInitial = computed(() => (treeState.user?.nickname || '我').slice(0, 1));
const soloTree = computed(() => treeState.treeList.find((t) => t.mode === 'solo') || null);
const coupleTrees = computed(() => treeState.treeList.filter((t) => t.mode === 'couple'));

onShow(() => {
  if (!initAuth()) {
    uni.reLaunch({ url: '/pages/login/index' });
    return;
  }
  startHeartbeat();
  loadTreeList();
});

onHide(() => {
  stopHeartbeat();
});

onUnload(() => {
  stopHeartbeat();
});

function goBack() {
  uni.reLaunch({ url: '/pages/tree/index' });
}

function enterTree(treeId: number) {
  uni.reLaunch({ url: '/pages/tree/index?treeId=' + treeId });
}

function onTransplant(t: TreeListItem) {
  uni.showModal({
    title: '移栽到回忆温室',
    content: `确定把「${t.treeName}」移栽到回忆温室吗？移栽后将无法继续浇水互动，但你们的美好记录会永久保存在温室里。`,
    confirmText: '确认移栽',
    success: async (res) => {
      if (!res.confirm) return;
      const ok = await transplantTree(t.treeId);
      if (ok) {
        await loadTreeList();
      }
    }
  });
}

async function onCreateSolo() {
  if (creating.value) return;
  const name = soloName.value.trim();
  if (name.length < 2 || name.length > 12) {
    toast('给小树起个名字吧（2-12 个字）');
    return;
  }
  creating.value = true;
  try {
    const treeId = await createSoloTree(name);
    if (treeId) {
      uni.reLaunch({ url: '/pages/tree/index?treeId=' + treeId });
    }
  } finally {
    creating.value = false;
  }
}

async function onBind() {
  if (binding.value) return;
  if (!partnerId.value.trim()) {
    toast('请输入 TA 的用户 ID');
    return;
  }
  const name = treeName.value.trim();
  if (name && (name.length < 2 || name.length > 12)) {
    toast('小树名字需要 2-12 个字，或留空');
    return;
  }
  binding.value = true;
  try {
    const res = await bindTree(partnerId.value, name || undefined);
    if (res) {
      uni.reLaunch({ url: '/pages/tree/index?treeId=' + res.treeId });
    }
  } finally {
    binding.value = false;
  }
}

function goGreenhouse() {
  uni.navigateTo({ url: '/pages/greenhouse/index' });
}

function onLogout() {
  uni.showModal({
    title: '退出登录',
    content: '确定要退出当前账号吗？',
    success: (res) => {
      if (res.confirm) logout();
    }
  });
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
.notice {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 16rpx 22rpx;
  margin-bottom: 8rpx;
  border-radius: 16rpx;
}
.notice-stamp {
  width: 56rpx;
  height: 56rpx;
  border-radius: 50%;
  background: var(--moss-soft);
  border: 2rpx solid var(--ink);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 26rpx;
  color: var(--ink);
  flex-shrink: 0;
}
.notice-text {
  font-size: 24rpx;
  color: var(--ink-soft);
}
.section-title {
  display: flex;
  align-items: center;
  gap: 16rpx;
  margin: 30rpx 4rpx 16rpx;
}
.section-title text {
  font-size: 30rpx;
}
.section-title .rule {
  flex: 1;
  height: 0;
  border-top: 2rpx dashed var(--line);
}
.empty-card {
  padding: 40rpx 32rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
}
.empty-art {
  width: 150rpx;
  height: 150rpx;
}
.empty-text {
  font-size: 26rpx;
  color: var(--ink-soft);
  text-align: center;
}
.tree-card {
  padding: 22rpx;
  margin-bottom: 16rpx;
}
.tree-card-top {
  display: flex;
  align-items: center;
  gap: 16rpx;
}
.tree-tile {
  width: 96rpx;
  height: 96rpx;
  border-radius: 18rpx;
  background: var(--moss-soft);
  border: 2rpx solid var(--line);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.tree-mini {
  width: 84rpx;
  height: 84rpx;
}
.tree-meta {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.tree-name-row {
  display: flex;
  align-items: center;
  gap: 10rpx;
  min-width: 0;
}
.tree-name {
  font-size: 30rpx;
}
.mode-tag {
  flex-shrink: 0;
  font-size: 18rpx;
  font-weight: 600;
  color: var(--moss-deep);
  background: var(--moss-soft);
  border: 2rpx solid rgba(62, 44, 35, 0.16);
  border-radius: 8rpx;
  padding: 2rpx 10rpx;
}
.tree-sub {
  font-size: 22rpx;
  color: var(--ink-soft);
  margin-top: 6rpx;
}
.tree-exp {
  font-size: 22rpx;
  color: var(--moss-deep);
  font-weight: 700;
  font-family: var(--font-display);
}
.tree-actions {
  display: flex;
  gap: 14rpx;
  margin-top: 20rpx;
}
.btn-enter,
.btn-ghost,
.btn-bind {
  font-family: var(--font-display);
  font-weight: 700;
}
.btn-enter,
.btn-ghost {
  flex: 1;
  height: 68rpx;
  line-height: 64rpx;
  font-size: 26rpx;
  border-radius: 14rpx;
  border: 2rpx solid var(--ink);
}
.btn-enter {
  background: var(--moss-deep);
  color: var(--cream);
  box-shadow: 3rpx 3rpx 0 var(--shadow-hard);
}
.btn-ghost {
  background: var(--paper-card);
  color: var(--rose);
  border-color: var(--rose);
}
.btn-enter::after,
.btn-ghost::after,
.btn-bind::after {
  border: none;
}
.form-card {
  padding: 26rpx 24rpx;
}
.label {
  display: block;
  font-size: 24rpx;
  color: var(--ink-soft);
  font-weight: 600;
  margin: 0 0 10rpx;
}
.field-gap {
  margin-bottom: 20rpx;
}
.btn-bind {
  width: 100%;
  height: 86rpx;
  line-height: 82rpx;
  border-radius: 18rpx;
  background: var(--terra);
  color: var(--cream);
  border: 2rpx solid var(--ink);
  box-shadow: 5rpx 5rpx 0 var(--shadow-hard);
  font-size: 30rpx;
  letter-spacing: 1rpx;
  margin-top: 4rpx;
}
.hint {
  display: block;
  margin-top: 16rpx;
  font-size: 22rpx;
  color: var(--ink-mute);
  line-height: 1.6;
}
.greenhouse-entry {
  margin-top: 26rpx;
  padding: 22rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.gh-left {
  display: flex;
  align-items: center;
  gap: 16rpx;
}
.gh-tile {
  width: 76rpx;
  height: 76rpx;
  border-radius: 18rpx;
  background: var(--moss-soft);
  border: 2rpx solid var(--line);
  display: flex;
  align-items: center;
  justify-content: center;
}
.gh-icon {
  width: 48rpx;
  height: 48rpx;
}
.gh-title {
  display: block;
  font-size: 28rpx;
}
.gh-sub {
  display: block;
  font-size: 22rpx;
  color: var(--ink-soft);
  margin-top: 4rpx;
}
.gh-count {
  font-size: 24rpx;
  color: var(--moss-deep);
  font-weight: 700;
  font-family: var(--font-display);
}
</style>

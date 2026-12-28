<template>
  <view
    v-if="info"
    class="scene paper-dots"
    :class="[`theme-${treeState.theme}`, { 'is-rain': activeEvent === 'rainstorm' }]"
  >
    <!-- 天空装饰：日/月 + 纸云 + 远山 -->
    <image class="sky-orb" :src="skyOrb" mode="aspectFit" />
    <image class="cloud-img cloud-a" :src="ART.sky.cloud" mode="aspectFit" />
    <image class="cloud-img cloud-b" :src="ART.sky.cloud" mode="aspectFit" />
    <image class="hills-img" :src="ART.sky.hills" mode="scaleToFill" />

    <!-- 雨滴层 -->
    <view v-if="activeEvent === 'rainstorm'" class="rain-layer">
      <view
        v-for="n in 14"
        :key="n"
        class="rain-drop"
        :style="{ left: n * 7 + '%', animationDelay: (n % 5) * 0.18 + 's' }"
      ></view>
    </view>

    <!-- 樱花雨：纸花瓣 -->
    <view v-if="treeState.activeEffect === 'sakura'" class="sakura-layer">
      <view
        v-for="n in 14"
        :key="n"
        class="petal"
        :style="{ left: (n * 7) % 95 + '%', animationDelay: (n % 6) * 0.35 + 's' }"
      ></view>
    </view>

    <!-- 烟花雨：上升的纸星 -->
    <view v-if="treeState.activeEffect === 'fireworks'" class="fireworks-layer">
      <view
        v-for="n in 14"
        :key="n"
        class="firework"
        :class="{ alt: n % 2 === 0, big: n % 3 === 0 }"
        :style="{ left: 6 + ((n * 7) % 88) + '%', animationDelay: (n % 5) * 0.4 + 's' }"
      ></view>
    </view>

    <!-- 1. 顶部状态栏 -->
    <view class="top-section">
      <view class="paper-card couple-bar">
        <view class="couple-left">
          <view class="avatar-group">
            <view class="avatar-stamp stamp-me">{{ meInitial }}</view>
            <template v-if="!isSolo">
              <view class="heart-dot"><image class="heart-img" :src="ART.ui.heart" mode="aspectFit" /></view>
              <view class="avatar-stamp stamp-ta">{{ partnerInitial }}</view>
            </template>
            <template v-else>
              <view class="heart-dot heart-dashed"><text class="heart-plus">+</text></view>
              <view class="avatar-stamp stamp-empty" @tap.stop="goBind">TA</view>
            </template>
          </view>
          <view class="couple-meta">
            <view class="title-row">
              <text class="tree-title p-title">{{ info.tree.treeName }}</text>
              <view class="rename-btn" @tap.stop="openRename">
                <image class="rename-icon" :src="ART.ui.pen" mode="aspectFit" />
              </view>
            </view>
            <text class="tree-sub">{{ isSolo ? `我的小树 · 独自照顾第 ${info.tree.days} 天` : `与 ${partnerName} 合种第 ${info.tree.days} 天` }}</text>
          </view>
        </view>
        <view class="theme-switch" @tap="cycleTheme">
          <image class="theme-icon" :src="skyOrb" mode="aspectFit" />
          <text class="theme-mode">{{ treeState.themeMode === 'auto' ? '自动' : '手动' }}</text>
        </view>
      </view>

      <!-- 成长进度 -->
      <view class="paper-card progress-box">
        <view class="progress-top">
          <view class="lv-pill">Lv.{{ currentStage.level }} · {{ currentStage.name }}</view>
          <view class="points-chip" @tap.stop="showPointsGuide">
            <text class="points-label">积分</text>
            <text class="points-num">{{ info.points.balance }}</text>
          </view>
          <text class="exp-num">{{ info.tree.exp }} / {{ currentStage.maxExp }}</text>
        </view>
        <view class="track">
          <view class="fill" :style="{ width: stageProgress + '%' }"></view>
        </view>
        <view class="progress-bottom">
          <text class="reward-hint">阶段奖励 · {{ currentStage.reward }}</text>
          <text v-if="!isSolo && comboCountdown" class="combo-pill">默契窗口 {{ comboCountdown }}</text>
        </view>
        <view v-if="!isSolo && comboCountdown && comboTip" class="combo-tip">{{ comboTip }}</view>
        <view v-if="isSolo" class="solo-tip">这是你的个人小树 · 在「合种」页和 TA 结合后，两棵小树会合并，成长值相加</view>
      </view>
    </view>

    <!-- 2. 中央舞台：成长树插画 + 飘字 + 事件 -->
    <view class="stage-center">
      <view class="float-layer">
        <view
          v-for="tip in treeState.floatTips"
          :key="tip.id"
          class="float-tip"
          :class="{ crit: tip.isCrit }"
        >
          {{ tip.text }}
        </view>
      </view>

      <view v-if="activeEvent !== 'none'" class="event-bubble" @tap="handleEventClick">
        <image class="event-icon" :src="eventIcon" mode="aspectFit" />
        <text class="event-label">
          {{
            activeEvent === 'rainstorm'
              ? '暴雨来袭，点我和 TA 撑伞'
              : activeEvent === 'caterpillar'
              ? '发现虫害，点我和 TA 赶走'
              : info.question && info.question.myAnswered
              ? '树洞问答 · 等 TA 作答'
              : '树洞来信，点开看看'
          }}
        </text>
      </view>

      <view v-if="showWhisper" class="whisper-bubble">
        <text>{{ whisperText }}</text>
      </view>

      <view class="island-wrap" @tap="tapTree">
        <view v-if="info.stock.umbrella > 0" class="umbrella-shield">
          <image class="shield-icon" :src="ART.items.umbrella" mode="aspectFit" />
          <text class="umbrella-count">防雨棚 ×{{ info.stock.umbrella }}</text>
        </view>

        <LivingTree :key="info.tree.id" :level="currentStage.level" :theme="treeState.theme"
          :rain="activeEvent === 'rainstorm'" :cue="cue" :visible="visible" />
      </view>

      <!-- 回溯露快捷条 -->
      <view
        v-if="info.stock.rewind > 0 && (info.daily.waterLeft === 0 || info.daily.fertilizeLeft === 0)"
        class="rewind-chip"
        @tap="onUseRewind"
      >
        <image class="rewind-icon" :src="ART.items.rewind" mode="aspectFit" />
        <text>用时光回溯露恢复今日次数（剩 {{ info.stock.rewind }} 个）</text>
      </view>
    </view>

    <!-- 右侧工具 -->
    <view class="side-tools">
      <view class="side-btn" @tap="showLogs = true">
        <image class="side-icon" :src="ART.ui.log" mode="aspectFit" />
        <text class="side-txt">日志</text>
      </view>
      <view class="side-btn" @tap="goBind">
        <image class="side-icon" :src="ART.ui.tree" mode="aspectFit" />
        <text class="side-txt">合种</text>
      </view>
      <view class="side-btn" @tap="goGreenhouse">
        <image class="side-icon" :src="ART.ui.greenhouse" mode="aspectFit" />
        <text class="side-txt">温室</text>
      </view>
    </view>

    <!-- 3. 底部操作栏 -->
    <view class="paper-card bottom-dock">
      <view class="dock-btn" :class="{ disabled: !canAct('water') }" @tap="care('water')">
        <view class="dock-tile tile-mist">
          <image class="dock-icon" :src="ART.ui.water" mode="aspectFit" />
          <text v-if="info.daily.waterLeft > 0" class="count-badge">{{ info.daily.waterLeft }}</text>
          <text v-else class="count-badge cost-badge">{{ pointsCost('water') }}分</text>
        </view>
        <text class="dock-label">浇水</text>
      </view>

      <view class="dock-btn" :class="{ disabled: !canAct('fertilize') }" @tap="care('fertilize')">
        <view class="dock-tile tile-moss">
          <image class="dock-icon" :src="ART.ui.leaf" mode="aspectFit" />
          <text v-if="info.daily.fertilizeLeft > 0" class="count-badge">{{ info.daily.fertilizeLeft }}</text>
          <text v-else class="count-badge cost-badge">{{ pointsCost('fertilize') }}分</text>
        </view>
        <text class="dock-label">施肥</text>
      </view>

      <view class="dock-btn" @tap="openShop">
        <view class="dock-tile tile-honey">
          <image class="dock-icon" :src="ART.ui.gift" mode="aspectFit" />
          <text v-if="stockTotal > 0" class="count-badge">{{ stockTotal }}</text>
        </view>
        <text class="dock-label">惊喜商城</text>
      </view>

      <!-- #ifdef MP-WEIXIN -->
      <button class="cta-invite" open-type="share">
        <image class="cta-icon" :src="ART.ui.share" mode="aspectFit" />
        <text>喊 TA 来</text>
      </button>
      <!-- #endif -->
      <!-- #ifdef H5 -->
      <button class="cta-invite" @tap="handleH5Invite">
        <image class="cta-icon" :src="ART.ui.share" mode="aspectFit" />
        <text>喊 TA 来</text>
      </button>
      <!-- #endif -->
    </view>

    <!-- 弹窗 A：树洞三观盲答 -->
    <view v-if="showTreeHoleModal && holeQuestion" class="modal-mask" @tap="closeHole">
      <view class="sheet-modal" @tap.stop>
        <view class="sheet-header">
          <image class="sheet-mark" :src="ART.ui.mail" mode="aspectFit" />
          <text class="sheet-title p-title">树洞三观问答</text>
          <text class="sheet-sub">各自作答后解锁对方答案，自然了解彼此</text>
        </view>

        <view class="question-card">
          <text class="q-text">{{ holeQuestion.question }}</text>
        </view>

        <view class="options-list">
          <view
            v-for="(opt, idx) in holeQuestion.options"
            :key="idx"
            class="opt-item"
            :class="{
              selected: holeQuestion.myChoiceIndex === idx,
              partner: holeQuestion.partnerChoiceIndex === idx,
              dim: holeQuestion.myAnswered && holeQuestion.myChoiceIndex !== idx
            }"
            @tap="selectOption(idx)"
          >
            <text class="opt-txt">{{ opt }}</text>
            <view class="opt-tags">
              <text v-if="holeQuestion.myChoiceIndex === idx" class="my-tag">我的选择</text>
              <text v-if="holeQuestion.partnerChoiceIndex === idx" class="partner-tag">{{ partnerName }}的选择</text>
            </view>
          </view>
        </view>

        <view v-if="!holeQuestion.myAnswered && !holeQuestion.peeked" class="peek-bar" @tap="onPeek">
          <text>
            想先偷看 {{ partnerName }} 选了什么？{{
              info.stock.peek > 0 ? `用卡（剩 ${info.stock.peek} 张）` : '¥3 偷看'
            }}
          </text>
        </view>
        <view v-else-if="holeQuestion.peeked && !holeQuestion.partnerAnswered" class="wait-bar">
          <text>偷看卡已生效，{{ partnerName }} 作答后你将第一时间看到</text>
        </view>
        <view v-else-if="holeQuestion.myAnswered && !holeQuestion.partnerAnswered" class="wait-bar">
          <text>已提交，等 {{ partnerName }} 作答后就能看到彼此的选择</text>
        </view>

        <view v-if="holeQuestion.myAnswered && holeQuestion.partnerAnswered" class="peek-bar" @tap="closeHole">
          <text>彼此的选择已互见，知道啦</text>
        </view>

        <view v-if="info.question?.id === holeQuestion.id && !holeQuestion.myAnswered && !holeQuestion.partnerAnswered" class="topic-bar" @tap="onSkip">
          <text>
            不想答这题？用话题锦囊换一题（{{
              info.stock.topic > 0 ? `剩 ${info.stock.topic} 个` : '¥3 换题'
            }}）
          </text>
        </view>
      </view>
    </view>

    <!-- 弹窗 B：惊喜商城 + 我的背包 -->
    <view v-if="showShop" class="modal-mask" @tap="showShop = false">
      <view class="sheet-modal" @tap.stop>
        <view class="sheet-header">
          <text class="sheet-title p-title">{{ shopTab === 'shop' ? '浪漫惊喜商城' : '我的道具背包' }}</text>
          <text class="sheet-sub">
            {{ shopTab === 'shop' ? '一点小心意，让 TA 感受到你的认真' : '道具按当前小树库存统计，部分道具双方共享' }}
          </text>
        </view>

        <view class="tab-row">
          <view class="tab-item" :class="{ active: shopTab === 'shop' }" @tap="shopTab = 'shop'">浪漫商城</view>
          <view class="tab-item" :class="{ active: shopTab === 'bag' }" @tap="shopTab = 'bag'">
            我的背包{{ stockTotal > 0 ? `(${stockTotal})` : '' }}
          </view>
        </view>

        <scroll-view v-if="shopTab === 'shop'" scroll-y class="sheet-scroll">
          <view v-for="item in treeState.shopItems" :key="item.id" class="shop-row">
            <view class="shop-left">
              <view class="shop-tile">
                <image class="shop-icon" :src="itemArt(item.id)" mode="aspectFit" />
              </view>
              <view class="shop-info">
                <view class="shop-name-row">
                  <text class="shop-name">{{ item.name }}</text>
                  <text class="shop-tag">{{ itemTag(item.id) }}</text>
                  <text v-if="item.dailyLimit > 0" class="shop-limit">今日 {{ item.todayBought }}/{{ item.dailyLimit }}</text>
                </view>
                <text class="shop-desc">{{ item.description }}</text>
              </view>
            </view>
            <button
              class="buy-pill"
              :class="{ soldout: item.remaining === 0 }"
              @tap="onBuy(item)"
            >{{ item.remaining === 0 ? '已购满' : `¥${item.priceYuan}` }}</button>
          </view>
        </scroll-view>

        <scroll-view v-else scroll-y class="sheet-scroll">
          <view v-for="b in bagItems" :key="b.id" class="shop-row">
            <view class="shop-left">
              <view class="shop-tile">
                <image class="shop-icon" :src="itemArt(b.id)" mode="aspectFit" />
              </view>
              <view class="shop-info">
                <view class="shop-name-row">
                  <text class="shop-name">{{ b.name }}</text>
                  <text class="bag-count">×{{ b.count }}</text>
                </view>
                <text class="shop-desc">{{ b.desc }}</text>
              </view>
            </view>
            <button
              v-if="b.action"
              class="buy-pill bag-use"
              :class="{ soldout: b.count <= 0 }"
              @tap="useBagItem(b.action)"
            >{{ b.actionLabel }}</button>
          </view>
        </scroll-view>
      </view>
    </view>

    <!-- 弹窗 C：互动日志 -->
    <view v-if="showLogs" class="modal-mask" @tap="showLogs = false">
      <view class="sheet-modal" @tap.stop>
        <view class="sheet-header">
          <text class="sheet-title p-title">我们的互动记录</text>
        </view>
        <scroll-view scroll-y class="log-scroll">
          <view v-if="info.lastQuestion" class="log-item" @tap="reviewLastQuestion">
            <text class="log-text">回顾上次树洞问答 · {{ info.lastQuestion.question }} ›</text>
          </view>
          <view v-for="log in info.logs" :key="log.id" class="log-item" :class="'log-' + log.type">
            <text class="log-time">{{ formatTime(log.time) }}</text>
            <text class="log-text">{{ log.text }}</text>
          </view>
        </scroll-view>
      </view>
    </view>

    <!-- 弹窗 D：定制树牌改名 -->
    <view v-if="showRename" class="modal-mask center" @tap="showRename = false">
      <view class="center-modal" @tap.stop>
        <image class="modal-mark" :src="ART.items.plate" mode="aspectFit" />
        <text class="sheet-title p-title">定制树牌</text>
        <text class="sheet-sub">为你们的小树换一个新名字（消耗 1 张树牌）</text>
        <input
          class="rename-input"
          v-model="renameValue"
          maxlength="12"
          placeholder="输入 2-12 个字的新树名"
        />
        <view class="rename-actions">
          <button class="btn-cancel" @tap="showRename = false">取消</button>
          <button class="btn-confirm" @tap="confirmRename">挂上新树牌</button>
        </view>
      </view>
    </view>
  </view>

  <view v-else class="loading-scene paper-dots">
    <image class="loading-art" :src="ART.trees[0]" mode="aspectFit" />
    <text class="loading-text p-title">正在唤醒你们的小树...</text>
  </view>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { onLoad, onShow, onHide, onUnload, onShareAppMessage } from '@dcloudio/uni-app';
import {
  treeState,
  currentStage,
  stageProgress,
  initAuth,
  doDailyAction,
  resolveCrisisEvent,
  answerTreeHole,
  handlePeekAnswer,
  skipHoleQuestion,
  useRewind,
  buyItem,
  loadShopItems,
  refresh,
  startPolling,
  stopPolling,
  startHeartbeat,
  stopHeartbeat,
  resolveInitialTree,
  renameTree,
  cycleTheme,
  syncAutoTheme,
  toast
} from '../../stores/treeStore';
import { PlatformAdapter } from '../../utils/platformAdapter';
import { formatTime } from '../../utils/format';
import LivingTree from '../../components/LivingTree.vue';
import { ART, itemArt } from '../../config/art';
import { itemTag } from '../../config/stages';
import type { HoleQuestionView, ShopItem } from '../../api/types';

const showShop = ref(false);
const showLogs = ref(false);
const showTreeHoleModal = ref(false);
const showRename = ref(false);
const shopTab = ref<'shop' | 'bag'>('shop');
const renameValue = ref('');
const holeSnapshot = ref<HoleQuestionView | null>(null);
const visible = ref(true);
const cue = ref<{ id: number; kind: 'tap' | 'water' | 'fertilize'; crit: boolean } | null>(null);
let cueId = 0;
let whisperTimer: ReturnType<typeof setTimeout> | undefined;
const showWhisper = ref(false);
const whisperText = ref('');
const comboCountdown = ref('');
const nowTs = ref(Date.now());

let clockTimer: ReturnType<typeof setInterval> | null = null;

const info = computed(() => treeState.info);
const activeEvent = computed(() => info.value?.activeEvent.type ?? 'none');
const isSolo = computed(() => info.value?.tree.mode === 'solo');
const partnerName = computed(() => info.value?.tree.partner?.nickname || 'TA');
const meInitial = computed(() => (info.value?.tree.me.nickname || '我').slice(0, 1));
const partnerInitial = computed(() => (info.value?.tree.partner?.nickname || 'TA').slice(0, 1));
const eventIcon = computed(() => ART.events[activeEvent.value] || ART.events.treehole);
const skyOrb = computed(() => (treeState.theme === 'night' ? ART.sky.moon : ART.sky.sun));

const stockTotal = computed(() => {
  const s = info.value?.stock;
  if (!s) return 0;
  return s.peek + s.rewind + s.topic + s.plate;
});

/** 在线积分：免费次数用完后，额外浇水 / 施肥消耗积分 */
function pointsCost(type: 'water' | 'fertilize'): number {
  const costs = info.value?.points?.costs;
  return type === 'water' ? costs?.water ?? 10 : costs?.fertilize ?? 6;
}
function canAct(type: 'water' | 'fertilize'): boolean {
  const d = info.value?.daily;
  if (!d) return false;
  const left = type === 'water' ? d.waterLeft : d.fertilizeLeft;
  return left > 0 || (info.value?.points?.balance ?? 0) >= pointsCost(type);
}
function showPointsGuide() {
  const p = info.value?.points;
  if (!p) return;
  toast(
    `每天首次进入游戏额外 +${p.dailyBonus} 积分（不占每日上限）；在线每分钟 +${p.ratePerMinute} 积分，离线每分钟 +${p.offlineRate ?? 0.1} 积分，每日最多 ${p.dailyCap} 积分（今日已得 ${p.todayEarned}）；免费次数用完后自动抵扣：浇水 ${p.costs.water} 积分 / 施肥 ${p.costs.fertilize} 积分`
  );
}

/** 默契窗口提示：区分「我操作完等 TA」与「TA 操作完等我」（个人小树无默契窗口） */
const comboTip = computed(() => {
  const t = info.value?.tree;
  const now = nowTs.value;
  if (!t || t.mode === 'solo' || !t.comboExpireAt || t.comboExpireAt <= now) return '';
  if (t.lastActorId === t.me.id) return '你已完成操作，等 TA 在 2 小时内回应即可触发默契暴击 +50';
  return 'TA 刚照顾过小树，现在浇水或施肥可触发默契暴击 +50';
});

/** 树洞题目：优先实时数据；双方答完后实时数据会清空，用最后快照保留展示 */
const holeQuestion = computed<HoleQuestionView | null>(() => {
  const live = info.value?.question || null;
  const snap = holeSnapshot.value;
  if (!snap) return live;
  const completed = info.value?.lastQuestion;
  if (completed?.id === snap.id) return completed;
  if (live && live.id === snap.id) {
    return {
      ...live,
      myChoiceIndex: live.myChoiceIndex ?? snap.myChoiceIndex,
      partnerChoiceIndex: live.partnerChoiceIndex ?? snap.partnerChoiceIndex,
      myAnswered: live.myAnswered || snap.myAnswered,
      partnerAnswered: live.partnerAnswered || snap.partnerAnswered
    };
  }
  return snap;
});

const bagItems = computed(() => {
  const s = info.value?.stock;
  if (!s) return [];
  return [
    { id: 'umbrella', name: '自动防雨棚', count: s.umbrella, desc: '暴雨来临时自动替你们挡雨（双方共享库存）', action: '', actionLabel: '' },
    { id: 'peek', name: '偷看答案卡', count: s.peek, desc: '在树洞问答中提前偷看 TA 的选择', action: 'peek', actionLabel: '去使用' },
    { id: 'rewind', name: '时光回溯露', count: s.rewind, desc: '恢复今日已用完的浇水、施肥次数各 1 次', action: 'rewind', actionLabel: '使用' },
    { id: 'topic', name: '话题锦囊', count: s.topic, desc: '树洞问答时换一道新题目', action: 'topic', actionLabel: '换题' },
    { id: 'plate', name: '定制树牌', count: s.plate, desc: '为小树定制一个新名字', action: 'rename', actionLabel: '改名' }
  ];
});

// ---------------------------------------------------------------------------
// 生命周期
// ---------------------------------------------------------------------------

onLoad(async (query: any) => {
  if (!initAuth()) {
    uni.reLaunch({ url: '/pages/login/index' });
    return;
  }
  const prefer = query && query.treeId ? Number(query.treeId) : undefined;
  const target = await resolveInitialTree(prefer);
  if (target === 'bind') {
    uni.reLaunch({ url: '/pages/bind/index' });
    return;
  }
  await loadShopItems();
  startPolling(8000);
});

onShow(() => {
  visible.value = true;
  syncAutoTheme(true);
  if (treeState.token) startHeartbeat();
  if (treeState.token && treeState.treeId) {
    refresh();
    startPolling(8000);
  }
});

onHide(() => {
  visible.value = false;
  showWhisper.value = false;
  stopPolling();
  stopHeartbeat();
});

onUnload(() => {
  stopPolling();
  stopHeartbeat();
});

onMounted(() => {
  tick();
  clockTimer = setInterval(tick, 1000);
});

onUnmounted(() => {
  clearTimeout(whisperTimer);
  if (clockTimer) clearInterval(clockTimer);
});

onShareAppMessage(() => ({
  title: isSolo.value
    ? `我种了一棵自己的小树「${info.value?.tree.treeName || ''}」，快来和我结合，一起把它养大～`
    : `我正在照顾「${info.value?.tree.treeName || '我们的小树'}」，快来一起浇水，2 小时内回应有双倍默契哦～`,
  path: '/pages/tree/index?treeId=' + (info.value?.tree.id || '')
}));

// ---------------------------------------------------------------------------
// 展示辅助
// ---------------------------------------------------------------------------

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function tick() {
  nowTs.value = Date.now();
  // 自动模式下，到点（06:00 / 17:00 / 19:00）即刻跟随时间切换主题
  syncAutoTheme(true);
  const tree = treeState.info?.tree;
  // 个人小树没有默契窗口
  const expire = tree && tree.mode !== 'solo' ? tree.comboExpireAt || 0 : 0;
  const diff = expire - nowTs.value;
  if (diff <= 0) {
    comboCountdown.value = '';
    return;
  }
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  comboCountdown.value = `${pad(h)}:${pad(m)}:${pad(s)}`;
}

async function care(kind: 'water' | 'fertilize') {
  const id = treeState.treeId;
  const result = await doDailyAction(kind);
  if (result && visible.value && id === treeState.treeId) {
    cue.value = { id: ++cueId, kind, crit: result.isCrit };
  }
}

function tapTree() {
  cue.value = { id: ++cueId, kind: 'tap', crit: false };
  const pn = partnerName.value;
  const whispers = isSolo.value
    ? [
        '我的小树又长高了一点点',
        '和 TA 结合后，两棵小树的成长值会合并在一起',
        '每天一分钟，把查户口变成一起照顾小树',
        '个人小树也能浇水、施肥、换装扮哦'
      ]
    : [
        `${pn} 昨天偷偷来看过小树 3 次哦～`,
        '再坚持浇几天水，就能解锁免费语音通话啦',
        '微风吹过树叶，好像听见了 TA 的心跳声',
        '每天一分钟，把查户口变成一起照顾小树'
      ];
  whisperText.value = whispers[Math.floor(Math.random() * whispers.length)];
  showWhisper.value = true;
  clearTimeout(whisperTimer);
  whisperTimer = setTimeout(() => (showWhisper.value = false), 3000);
}

// ---------------------------------------------------------------------------
// 事件与树洞
// ---------------------------------------------------------------------------

function handleEventClick() {
  if (activeEvent.value === 'treehole') {
    openHoleModal();
  } else {
    resolveCrisisEvent();
  }
}

function reviewLastQuestion() {
  if (!info.value?.lastQuestion) return;
  holeSnapshot.value = info.value.lastQuestion;
  showLogs.value = false;
  showTreeHoleModal.value = true;
}

function openHoleModal() {
  holeSnapshot.value = null;
  showTreeHoleModal.value = true;
}

function closeHole() {
  showTreeHoleModal.value = false;
  holeSnapshot.value = null;
}

async function selectOption(idx: number) {
  const q = holeQuestion.value;
  if (!q || q.myAnswered) return;
  const res = await answerTreeHole(idx);
  if (!res) return;
  holeSnapshot.value = {
    ...q,
    myChoiceIndex: res.myChoiceIndex,
    partnerChoiceIndex: res.partnerChoiceIndex,
    partnerAnswered: res.partnerAnswered,
    myAnswered: true
  };
  if (res.bothAnswered) {
    toast('彼此的选择已解锁，快看看 TA 的答案吧');
  }
}

async function onPeek() {
  await handlePeekAnswer();
}

async function onSkip() {
  const ok = await skipHoleQuestion();
  if (ok) {
    holeSnapshot.value = null;
  }
}

// ---------------------------------------------------------------------------
// 商城与背包
// ---------------------------------------------------------------------------

function openShop() {
  shopTab.value = 'shop';
  showShop.value = true;
  loadShopItems();
}

async function onBuy(item: ShopItem) {
  if (item.remaining === 0) {
    toast(`「${item.name}」今日限购 ${item.dailyLimit} 次，明天再来吧`);
    return;
  }
  await buyItem(item.id);
}

async function useBagItem(action: string) {
  const s = info.value?.stock;
  if (!s) return;
  if (action === 'peek') {
    if (activeEvent.value !== 'treehole') {
      toast('等树洞问答出现时再来使用吧');
      return;
    }
    showShop.value = false;
    openHoleModal();
  } else if (action === 'rewind') {
    if (s.rewind <= 0) {
      toast('还没有时光回溯露');
      return;
    }
    await useRewind();
  } else if (action === 'topic') {
    if (s.topic <= 0) {
      toast('还没有话题锦囊');
      return;
    }
    if (activeEvent.value !== 'treehole') {
      toast('当前没有进行中的树洞问答');
      return;
    }
    const ok = await skipHoleQuestion();
    if (ok) {
      showShop.value = false;
      openHoleModal();
    }
  } else if (action === 'rename') {
    if (s.plate <= 0) {
      toast('还没有定制树牌');
      return;
    }
    showShop.value = false;
    openRename();
  }
}

async function onUseRewind() {
  await useRewind();
}

// ---------------------------------------------------------------------------
// 树牌改名
// ---------------------------------------------------------------------------

function openRename() {
  const s = info.value?.stock;
  if (!s || s.plate <= 0) {
    toast('需要一张定制树牌才能改名，可在惊喜商城购买');
    return;
  }
  renameValue.value = info.value?.tree.treeName || '';
  showRename.value = true;
}

async function confirmRename() {
  const ok = await renameTree(renameValue.value);
  if (ok) showRename.value = false;
}

// ---------------------------------------------------------------------------
// 其它
// ---------------------------------------------------------------------------

function goBind() {
  uni.navigateTo({ url: '/pages/bind/index' });
}

function goGreenhouse() {
  uni.navigateTo({ url: '/pages/greenhouse/index' });
}

function handleH5Invite() {
  PlatformAdapter.invitePartner(`我刚照顾了我们的小树「${info.value?.tree.treeName || ''}」，2 小时内你来互动有双倍默契哦～`);
}

</script>

<style scoped>
.scene {
  position: relative;
  /* 用动态视口高度（dvh）贴合浏览器可视区：移动端 Chrome/Edge 底部工具栏出现时，100vh 会大于真实可见高度导致 dock 被遮 */
  height: 100vh;
  height: 100dvh;
  padding: 76rpx 28rpx 28rpx;
  padding-bottom: calc(28rpx + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background-color: var(--paper);
  transition: background-color 0.4s ease;
}
.theme-day {
  background-color: #f6efdd;
}
.theme-dusk {
  background-color: #f1d4b4;
}
.theme-night {
  background-color: #2e3a4a;
  color: var(--ink);
}
.scene.is-rain {
  background-color: #dce5e4;
}

/* ---------- 天空装饰 ---------- */
.sky-orb {
  position: absolute;
  top: 548rpx;
  left: 44rpx;
  width: 104rpx;
  height: 104rpx;
  z-index: 1;
  pointer-events: none;
}
.cloud-img {
  position: absolute;
  height: 72rpx;
  z-index: 1;
  pointer-events: none;
}
.cloud-a {
  top: 612rpx;
  right: 16rpx;
  width: 132rpx;
  animation: drift 26s ease-in-out infinite;
}
.cloud-b {
  top: 792rpx;
  left: 6%;
  width: 104rpx;
  opacity: 0.7;
  animation: drift 34s ease-in-out infinite reverse;
}
.theme-night .cloud-img {
  opacity: 0.28;
}
.hills-img {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  width: 100%;
  height: 360rpx;
  z-index: 0;
  pointer-events: none;
}
.theme-night .hills-img {
  opacity: 0.42;
}
@keyframes drift {
  0% {
    transform: translateX(0);
  }
  50% {
    transform: translateX(56rpx);
  }
  100% {
    transform: translateX(0);
  }
}

/* ---------- 纸卡 ---------- */
.paper-card {
  position: relative;
  background: var(--paper-card);
  border: 2rpx solid var(--line);
  border-radius: 20rpx;
  box-shadow: 5rpx 5rpx 0 var(--shadow);
}

.top-section {
  position: relative;
  z-index: 10;
  display: flex;
  flex-direction: column;
  gap: 18rpx;
  flex-shrink: 0;
}
.couple-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20rpx 22rpx;
  border-radius: 20rpx;
}
.couple-bar::before {
  content: '';
  position: absolute;
  top: -16rpx;
  left: 44rpx;
  width: 112rpx;
  height: 30rpx;
  background: rgba(217, 164, 65, 0.62);
  border-left: 2rpx dashed rgba(62, 44, 35, 0.28);
  border-right: 2rpx dashed rgba(62, 44, 35, 0.28);
  transform: rotate(-3deg);
  z-index: 2;
}
.couple-left {
  display: flex;
  align-items: center;
  gap: 16rpx;
  min-width: 0;
  flex: 1;
}
.avatar-group {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}
.avatar-stamp {
  width: 64rpx;
  height: 64rpx;
  border-radius: 50%;
  border: 2rpx solid var(--ink);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 28rpx;
  color: var(--ink);
}
.stamp-me {
  background: var(--moss-soft);
}
.stamp-ta {
  background: var(--terra-soft);
}
.heart-dot {
  width: 38rpx;
  height: 38rpx;
  margin: 0 -8rpx;
  border-radius: 50%;
  background: var(--paper-card);
  border: 2rpx solid var(--ink);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2;
}
.heart-img {
  width: 22rpx;
  height: 22rpx;
}
.heart-dashed {
  border-style: dashed;
  border-color: var(--ink-mute);
}
.heart-plus {
  font-size: 24rpx;
  line-height: 1;
  color: var(--ink-soft);
  font-weight: 700;
}
.stamp-empty {
  background: var(--paper-deep);
  border-style: dashed;
  border-color: var(--ink-mute);
  color: var(--ink-mute);
  font-size: 20rpx;
}
.couple-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}
.title-row {
  display: flex;
  align-items: center;
  gap: 6rpx;
}
.tree-title {
  font-size: 32rpx;
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rename-btn {
  width: 44rpx;
  height: 44rpx;
  border-radius: 12rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: var(--paper-deep);
  border: 2rpx solid var(--line);
}
.rename-icon {
  width: 26rpx;
  height: 26rpx;
}
.tree-sub {
  font-size: 22rpx;
  color: var(--ink-soft);
  margin-top: 4rpx;
}
.theme-switch {
  width: 74rpx;
  height: 74rpx;
  border-radius: 16rpx;
  background: var(--paper-deep);
  border: 2rpx solid var(--line);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.theme-icon {
  width: 40rpx;
  height: 40rpx;
}
.theme-mode {
  font-size: 16rpx;
  line-height: 1.3;
  color: var(--ink-soft);
  font-weight: 600;
  margin-top: 2rpx;
}

.progress-box {
  padding: 18rpx 22rpx 20rpx;
}
.progress-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12rpx;
}
.lv-pill {
  background: var(--moss-deep);
  color: var(--cream);
  border: 2rpx solid var(--ink);
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 22rpx;
  padding: 5rpx 16rpx;
  border-radius: 10rpx;
  letter-spacing: 1rpx;
}
.exp-num {
  margin-left: auto;
  font-family: var(--font-display);
  font-size: 26rpx;
  font-weight: 700;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.points-chip {
  display: flex;
  align-items: center;
  gap: 6rpx;
  margin-left: 12rpx;
  background: var(--honey-soft);
  border: 2rpx solid var(--ink);
  border-radius: 10rpx;
  padding: 3rpx 12rpx;
  color: #7a571b;
}
.points-label {
  font-size: 18rpx;
  font-weight: 600;
}
.points-num {
  font-family: var(--font-display);
  font-size: 24rpx;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.track {
  height: 20rpx;
  background: var(--paper-deep);
  border: 2rpx solid var(--line);
  border-radius: 999rpx;
  overflow: hidden;
  padding: 2rpx;
}
.fill {
  height: 100%;
  background: var(--moss);
  border-radius: 999rpx;
  transition: width 0.4s ease;
  min-width: 8rpx;
}
.progress-bottom {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 12rpx;
  gap: 12rpx;
}
.reward-hint {
  font-size: 22rpx;
  color: var(--ink-soft);
  flex: 1;
}
.combo-pill {
  font-size: 20rpx;
  color: #7a571b;
  background: var(--honey-soft);
  border: 2rpx solid rgba(138, 100, 32, 0.35);
  padding: 3rpx 14rpx;
  border-radius: 10rpx;
  font-weight: 700;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}
.combo-tip {
  margin-top: 12rpx;
  font-size: 20rpx;
  color: #7a571b;
  background: var(--honey-soft);
  border: 2rpx dashed rgba(138, 100, 32, 0.45);
  border-radius: 12rpx;
  padding: 10rpx 14rpx;
  line-height: 1.5;
}
.solo-tip {
  margin-top: 12rpx;
  font-size: 20rpx;
  color: #3c5964;
  background: var(--mist-soft);
  border: 2rpx dashed rgba(69, 99, 110, 0.4);
  border-radius: 12rpx;
  padding: 10rpx 14rpx;
  line-height: 1.5;
}

/* ---------- 舞台 ---------- */
.stage-center {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  z-index: 5;
}
.float-layer {
  position: absolute;
  top: 14%;
  left: 0;
  right: 0;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  z-index: 20;
}
.float-tip {
  font-family: var(--font-display);
  font-size: 32rpx;
  font-weight: 700;
  color: var(--moss-deep);
  text-shadow: 2rpx 2rpx 0 var(--paper-card);
  animation: floatUp 1.3s ease-out forwards;
}
.float-tip.crit {
  color: var(--rose);
  font-size: 38rpx;
}
@keyframes floatUp {
  0% {
    opacity: 0;
    transform: translateY(20rpx) scale(0.8);
  }
  20% {
    opacity: 1;
    transform: translateY(0) scale(1.05);
  }
  100% {
    opacity: 0;
    transform: translateY(-90rpx) scale(1);
  }
}

.event-bubble {
  margin-bottom: 26rpx;
  background: var(--paper-card);
  border: 2rpx solid var(--ink);
  padding: 8rpx 22rpx 8rpx 12rpx;
  border-radius: 16rpx;
  display: flex;
  align-items: center;
  gap: 10rpx;
  box-shadow: 4rpx 4rpx 0 var(--shadow-hard);
  animation: bob 2.2s ease-in-out infinite;
  z-index: 12;
}
.event-icon {
  width: 44rpx;
  height: 44rpx;
}
.event-label {
  font-size: 24rpx;
  color: var(--ink);
  font-weight: 700;
  font-family: var(--font-display);
}
@keyframes bob {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-8rpx);
  }
}

.whisper-bubble {
  position: absolute;
  top: 20%;
  background: var(--paper-card);
  border: 2rpx solid var(--line);
  box-shadow: 4rpx 4rpx 0 var(--shadow);
  padding: 14rpx 24rpx;
  border-radius: 16rpx;
  font-size: 24rpx;
  color: var(--ink);
  z-index: 15;
  max-width: 80%;
  line-height: 1.5;
}

.island-wrap {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-top: 8rpx;
}
.umbrella-shield {
  position: absolute;
  top: 8rpx;
  right: 0;
  display: flex;
  align-items: center;
  gap: 6rpx;
  background: var(--paper-card);
  border: 2rpx solid var(--line);
  border-radius: 12rpx;
  padding: 4rpx 12rpx 4rpx 6rpx;
  box-shadow: 3rpx 3rpx 0 var(--shadow);
  z-index: 12;
}
.shield-icon {
  width: 40rpx;
  height: 40rpx;
}
.umbrella-count {
  font-size: 22rpx;
  color: var(--ink);
  font-weight: 700;
}

.rewind-chip {
  margin-top: 12rpx;
  display: flex;
  align-items: center;
  gap: 8rpx;
  background: var(--paper-card);
  border: 2rpx dashed var(--ink-soft);
  color: var(--ink);
  font-size: 22rpx;
  font-weight: 600;
  padding: 10rpx 22rpx 10rpx 12rpx;
  border-radius: 14rpx;
  box-shadow: 3rpx 3rpx 0 var(--shadow);
  z-index: 12;
}
.rewind-icon {
  width: 34rpx;
  height: 34rpx;
}

/* ---------- 右侧工具 ---------- */
.side-tools {
  position: fixed;
  right: 20rpx;
  top: 46%;
  display: flex;
  flex-direction: column;
  gap: 14rpx;
  z-index: 20;
}
.side-btn {
  width: 88rpx;
  height: 88rpx;
  border-radius: 18rpx;
  background: var(--paper-card);
  border: 2rpx solid var(--line);
  box-shadow: 4rpx 4rpx 0 var(--shadow);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4rpx;
}
.side-btn:active {
  transform: translate(2rpx, 2rpx);
  box-shadow: 2rpx 2rpx 0 var(--shadow);
}
.side-icon {
  width: 40rpx;
  height: 40rpx;
}
.side-txt {
  font-size: 18rpx;
  color: var(--ink-soft);
  font-weight: 600;
}

/* ---------- 底部 Dock ---------- */
.bottom-dock {
  position: relative;
  z-index: 15;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18rpx 20rpx;
  border-radius: 24rpx;
  gap: 8rpx;
}
.dock-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8rpx;
}
.dock-btn.disabled {
  opacity: 0.5;
}
.dock-tile {
  position: relative;
  width: 82rpx;
  height: 82rpx;
  border-radius: 18rpx;
  border: 2rpx solid var(--ink);
  display: flex;
  align-items: center;
  justify-content: center;
}
.tile-mist {
  background: var(--mist-soft);
}
.tile-moss {
  background: var(--moss-soft);
}
.tile-honey {
  background: var(--honey-soft);
}
.dock-icon {
  width: 48rpx;
  height: 48rpx;
}
.count-badge {
  position: absolute;
  top: -12rpx;
  right: -12rpx;
  background: var(--terra);
  border: 2rpx solid var(--ink);
  color: var(--cream);
  font-size: 20rpx;
  font-weight: 700;
  min-width: 34rpx;
  height: 34rpx;
  line-height: 30rpx;
  text-align: center;
  border-radius: 999rpx;
  padding: 0 6rpx;
}
/* 免费次数用完：角标改为在线积分消耗 */
.cost-badge {
  background: var(--honey);
  color: var(--ink);
  min-width: 48rpx;
  font-size: 18rpx;
}
.dock-label {
  font-size: 22rpx;
  color: var(--ink-soft);
  font-weight: 600;
}
.cta-invite {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  background: var(--terra);
  color: var(--cream);
  font-family: var(--font-display);
  font-size: 26rpx;
  font-weight: 700;
  padding: 0 26rpx;
  height: 82rpx;
  border: 2rpx solid var(--ink);
  border-radius: 18rpx;
  box-shadow: 4rpx 4rpx 0 var(--shadow-hard);
  letter-spacing: 1rpx;
}
.cta-icon {
  width: 36rpx;
  height: 36rpx;
}
.cta-invite::after {
  border: none;
}

/* ---------- 弹窗 ---------- */
.modal-mask {
  position: fixed;
  inset: 0;
  background: rgba(46, 36, 28, 0.52);
  display: flex;
  align-items: flex-end;
  z-index: 99;
}
.modal-mask.center {
  align-items: center;
  justify-content: center;
}
.center-modal {
  width: 86%;
  background: var(--paper-card);
  border: 2rpx solid var(--ink);
  border-radius: 24rpx;
  box-shadow: 8rpx 8rpx 0 rgba(0, 0, 0, 0.22);
  padding: 36rpx 30rpx 30rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8rpx;
}
.modal-mark {
  width: 88rpx;
  height: 88rpx;
}
.sheet-modal {
  width: 100%;
  background: var(--paper-card);
  border-top: 4rpx solid var(--ink);
  border-radius: 28rpx 28rpx 0 0;
  padding: 30rpx 28rpx 48rpx;
  box-shadow: 0 -6rpx 0 rgba(62, 44, 35, 0.08);
}
.sheet-header {
  text-align: center;
  margin-bottom: 22rpx;
}
.sheet-mark {
  width: 56rpx;
  height: 56rpx;
  margin: 0 auto 6rpx;
  display: block;
}
.sheet-title {
  display: block;
  font-size: 34rpx;
  line-height: 1.4;
}
.sheet-sub {
  display: block;
  font-size: 22rpx;
  color: var(--ink-soft);
  margin-top: 6rpx;
}

.question-card {
  background: #fbf3e2;
  border-left: 8rpx solid var(--moss);
  border-radius: 14rpx;
  padding: 24rpx;
  margin-bottom: 22rpx;
}
.q-text {
  font-size: 30rpx;
  font-weight: 600;
  color: var(--ink);
  line-height: 1.55;
  font-family: var(--font-display);
}
.options-list {
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}
.opt-item {
  padding: 22rpx 24rpx;
  border-radius: 16rpx;
  border: 2rpx solid var(--line);
  background: #fffdf6;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12rpx;
}
.opt-item.selected {
  border-color: var(--moss-deep);
  background: var(--moss-soft);
}
.opt-item.partner {
  border-color: var(--rose);
  background: var(--rose-soft);
}
.opt-item.dim {
  opacity: 0.55;
}
.opt-txt {
  font-size: 26rpx;
  color: var(--ink);
  flex: 1;
  line-height: 1.45;
}
.opt-tags {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6rpx;
  flex-shrink: 0;
}
.my-tag {
  font-size: 20rpx;
  color: var(--cream);
  background: var(--moss-deep);
  padding: 3rpx 12rpx;
  border-radius: 8rpx;
  font-weight: 600;
}
.partner-tag {
  font-size: 20rpx;
  color: var(--cream);
  background: var(--rose);
  padding: 3rpx 12rpx;
  border-radius: 8rpx;
  font-weight: 600;
}
.peek-bar {
  margin-top: 24rpx;
  text-align: center;
  font-size: 24rpx;
  color: #7a571b;
  padding: 16rpx;
  background: var(--honey-soft);
  border: 2rpx dashed rgba(138, 100, 32, 0.45);
  border-radius: 14rpx;
  line-height: 1.5;
  font-weight: 600;
}
.wait-bar {
  margin-top: 24rpx;
  text-align: center;
  font-size: 24rpx;
  color: #3c5964;
  padding: 16rpx;
  background: var(--mist-soft);
  border: 2rpx dashed rgba(69, 99, 110, 0.45);
  border-radius: 14rpx;
  line-height: 1.5;
}
.topic-bar {
  margin-top: 12rpx;
  text-align: center;
  font-size: 24rpx;
  color: #8e3a34;
  padding: 16rpx;
  background: var(--rose-soft);
  border: 2rpx dashed rgba(185, 83, 77, 0.45);
  border-radius: 14rpx;
  line-height: 1.5;
}

.tab-row {
  display: flex;
  gap: 34rpx;
  border-bottom: 2rpx solid var(--line);
  margin-bottom: 8rpx;
}
.tab-item {
  position: relative;
  padding: 14rpx 4rpx;
  font-size: 26rpx;
  color: var(--ink-soft);
  font-family: var(--font-display);
  font-weight: 700;
}
.tab-item.active {
  color: var(--ink);
}
.tab-item.active::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -2rpx;
  height: 6rpx;
  background: var(--terra);
  border-radius: 4rpx;
}
.sheet-scroll {
  max-height: 55vh;
}

.shop-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 18rpx 0;
  border-bottom: 2rpx dashed var(--line-soft);
  gap: 12rpx;
}
.shop-left {
  display: flex;
  align-items: center;
  gap: 16rpx;
  flex: 1;
  min-width: 0;
}
.shop-tile {
  width: 84rpx;
  height: 84rpx;
  border-radius: 18rpx;
  background: var(--paper-deep);
  border: 2rpx solid var(--line);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.shop-icon {
  width: 58rpx;
  height: 58rpx;
}
.shop-info {
  flex: 1;
  min-width: 0;
}
.shop-name-row {
  display: flex;
  align-items: center;
  gap: 8rpx;
  flex-wrap: wrap;
}
.shop-name {
  font-size: 28rpx;
  font-weight: 700;
  color: var(--ink);
  font-family: var(--font-display);
}
.shop-tag {
  font-size: 18rpx;
  color: var(--terra-deep);
  background: var(--terra-soft);
  border: 2rpx solid rgba(169, 85, 47, 0.25);
  padding: 1rpx 10rpx;
  border-radius: 8rpx;
  font-weight: 600;
}
.shop-limit {
  font-size: 18rpx;
  color: #7a571b;
  background: var(--honey-soft);
  border: 2rpx solid rgba(138, 100, 32, 0.3);
  padding: 1rpx 10rpx;
  border-radius: 8rpx;
  font-weight: 600;
}
.shop-desc {
  display: block;
  font-size: 22rpx;
  color: var(--ink-soft);
  margin-top: 4rpx;
  line-height: 1.45;
}
.buy-pill {
  background: var(--terra);
  color: var(--cream);
  font-family: var(--font-display);
  font-size: 24rpx;
  font-weight: 700;
  padding: 0 22rpx;
  height: 62rpx;
  line-height: 58rpx;
  border: 2rpx solid var(--ink);
  border-radius: 14rpx;
  box-shadow: 3rpx 3rpx 0 var(--shadow-hard);
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}
.buy-pill::after {
  border: none;
}
.buy-pill.soldout {
  background: #e7dcc6;
  color: var(--ink-mute);
  border-color: var(--line);
  box-shadow: none;
}
.buy-pill.bag-use {
  background: var(--moss-deep);
  color: var(--cream);
}
.buy-pill.bag-use.soldout {
  background: #e7dcc6;
  color: var(--ink-mute);
  border-color: var(--line);
  box-shadow: none;
}
.bag-count {
  font-size: 22rpx;
  font-weight: 700;
  color: var(--terra-deep);
  background: var(--terra-soft);
  border: 2rpx solid rgba(169, 85, 47, 0.25);
  padding: 1rpx 10rpx;
  border-radius: 8rpx;
}

.log-scroll {
  max-height: 460rpx;
}
.log-item {
  position: relative;
  padding: 16rpx 0 16rpx 26rpx;
  border-bottom: 2rpx dashed var(--line-soft);
}
.log-item::before {
  content: '';
  position: absolute;
  left: 4rpx;
  top: 28rpx;
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: var(--moss);
}
.log-item.log-combo::before {
  background: var(--rose);
}
.log-item.log-shop::before,
.log-item.log-effect::before {
  background: var(--terra);
}
.log-item.log-hole::before {
  background: var(--honey);
}
.log-item.log-event::before {
  background: var(--ink-soft);
}
.log-item.log-transplant::before {
  background: var(--mist);
}
.log-item.log-system::before {
  background: var(--ink-mute);
}
.log-time {
  display: block;
  font-size: 20rpx;
  color: var(--ink-mute);
  margin-bottom: 4rpx;
}
.log-text {
  font-size: 26rpx;
  color: var(--ink);
  line-height: 1.5;
}

.rename-input {
  width: 100%;
  height: 84rpx;
  margin-top: 22rpx;
  background: #fffdf6;
  border: 2rpx solid var(--line);
  border-radius: 16rpx;
  padding: 0 24rpx;
  font-size: 28rpx;
  color: var(--ink);
  text-align: center;
}
.rename-actions {
  width: 100%;
  display: flex;
  gap: 16rpx;
  margin-top: 24rpx;
}
.btn-cancel,
.btn-confirm {
  flex: 1;
  height: 80rpx;
  line-height: 76rpx;
  border-radius: 16rpx;
  font-size: 26rpx;
  font-weight: 700;
  font-family: var(--font-display);
  border: 2rpx solid var(--ink);
}
.btn-cancel {
  background: var(--paper-deep);
  color: var(--ink);
}
.btn-confirm {
  background: var(--terra);
  color: var(--cream);
  box-shadow: 4rpx 4rpx 0 var(--shadow-hard);
}
.btn-cancel::after,
.btn-confirm::after {
  border: none;
}

/* ---------- 天气 / 特效 ---------- */
.rain-layer,
.sakura-layer,
.fireworks-layer {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 30;
  overflow: hidden;
}
.rain-drop {
  position: absolute;
  top: -40rpx;
  width: 5rpx;
  height: 40rpx;
  background: #8fa9b3;
  border-radius: 4rpx;
  opacity: 0.75;
  animation: rainFall 0.9s linear infinite;
}
@keyframes rainFall {
  to {
    transform: translateY(110vh);
  }
}
.petal {
  position: absolute;
  top: -40rpx;
  width: 22rpx;
  height: 15rpx;
  background: #eba9a2;
  border: 2rpx solid rgba(62, 44, 35, 0.3);
  border-radius: 100% 0 100% 0;
  animation: petalFall 4.8s linear infinite;
}
@keyframes petalFall {
  0% {
    transform: translate(0, 0) rotate(0deg);
    opacity: 0.95;
  }
  100% {
    transform: translate(90rpx, 105vh) rotate(380deg);
    opacity: 0.25;
  }
}
.firework {
  position: absolute;
  bottom: -40rpx;
  width: 14rpx;
  height: 14rpx;
  background: var(--honey);
  border: 2rpx solid var(--ink);
  transform: rotate(45deg);
  animation: fireworkRise 2.6s ease-out infinite;
  opacity: 0;
}
.firework.alt {
  background: var(--rose);
}
.firework.big {
  width: 20rpx;
  height: 20rpx;
  background: var(--moss);
}
@keyframes fireworkRise {
  0% {
    transform: translateY(0) rotate(45deg) scale(0.6);
    opacity: 0;
  }
  20% {
    opacity: 1;
  }
  70% {
    transform: translateY(-64vh) rotate(225deg) scale(1.15);
    opacity: 1;
  }
  100% {
    transform: translateY(-82vh) rotate(405deg) scale(0.7);
    opacity: 0;
  }
}

/* ---------- 短视口压缩（移动端浏览器工具栏可见 / 小屏手机） ---------- */
@media (max-height: 740px) {
  .scene {
    padding-top: 48rpx;
  }
  .top-section {
    gap: 12rpx;
  }
  .couple-bar {
    padding: 14rpx 20rpx;
  }
  .progress-box {
    padding: 14rpx 20rpx 16rpx;
  }
  .event-bubble {
    margin-bottom: 10rpx;
  }
  .combo-tip {
    margin-top: 8rpx;
  }
  .rewind-chip {
    margin-top: 8rpx;
  }
}
@media (max-height: 620px) {
  .scene {
    padding-top: 28rpx;
  }
  .progress-bottom {
    margin-top: 8rpx;
  }
  .combo-tip {
    padding: 8rpx 12rpx;
  }
  .side-tools {
    top: 40%;
    gap: 10rpx;
  }
  .side-btn {
    width: 78rpx;
    height: 78rpx;
  }
  .dock-tile {
    width: 72rpx;
    height: 72rpx;
  }
  .cta-invite {
    height: 72rpx;
  }
}

/* 纸片的慢动作与触摸反馈 */
.sky-orb { animation: sunshine 44s linear infinite; }
.theme-night .sky-orb { animation: moonlight 7s ease-in-out infinite; }
.is-rain .sky-orb { opacity: .25; animation: none; }
.whisper-bubble { transform-origin: 50% 100%; animation: openNote .32s ease-out; }
.dock-tile { transition: transform .16s ease-out; }
.dock-btn:active .dock-tile { transform: translateY(5rpx) scale(.92); }
@keyframes sunshine { to { transform: rotate(360deg); } }
@keyframes moonlight { 0%,100% { transform: rotate(-6deg); } 50% { transform: translateY(-10rpx) rotate(6deg); } }
@keyframes openNote { from { transform: translateY(16rpx) scale(.78); opacity: 0; } 70% { transform: scale(1.04); } }
@media (prefers-reduced-motion: reduce) {
  .scene .sky-orb,.cloud-img,.whisper-bubble,.event-bubble,.float-tip { animation: none; }
  .scene,.dock-tile,.fill { transition: none; }
}

/* ---------- 加载页 ---------- */
.loading-scene {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18rpx;
  background-color: var(--paper);
}
.loading-art {
  width: 220rpx;
  height: 220rpx;
  animation: bob 1.8s ease-in-out infinite;
}
.loading-text {
  font-size: 28rpx;
  color: var(--ink-soft);
}
</style>

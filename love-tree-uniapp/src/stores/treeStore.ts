import { reactive, computed } from 'vue';
import { api } from '../api';
import type {
  ActionResult,
  BindResult,
  GreenhouseItem,
  HoleAnswerResult,
  HoleQuestionView,
  ShopItem,
  TreeEffect,
  TreeInfo,
  TreeListItem,
  UserInfo
} from '../api/types';
import { STAGES } from '../config/stages';
import { PlatformAdapter } from '../utils/platformAdapter';

export type TimeTheme = 'day' | 'dusk' | 'night';
export type ThemeMode = 'auto' | 'manual';

export const THEME_LABELS: Record<TimeTheme, string> = { day: '白天', dusk: '黄昏', night: '夜晚' };

/** 按本地时间推导主题：06:00–17:00 白天，17:00–19:00 黄昏，其余时间夜晚 */
export function themeByTime(date: Date = new Date()): TimeTheme {
  const hour = date.getHours() + date.getMinutes() / 60;
  if (hour >= 6 && hour < 17) return 'day';
  if (hour >= 17 && hour < 19) return 'dusk';
  return 'night';
}

export interface FloatTip {
  id: number;
  text: string;
  isCrit?: boolean;
}

const TOKEN_KEY = 'lt_token';
const USER_KEY = 'lt_user';
const TREE_KEY = 'lt_tree_id';

export const treeState = reactive({
  token: '',
  user: null as UserInfo | null,
  treeId: 0,
  info: null as TreeInfo | null,
  loading: false,
  theme: themeByTime() as TimeTheme,
  themeMode: 'auto' as ThemeMode,
  floatTips: [] as FloatTip[],
  /** 正在播放的全屏特效：'' | 'sakura' | 'fireworks' */
  activeEffect: '' as '' | 'sakura' | 'fireworks',
  shopItems: [] as ShopItem[],
  treeList: [] as TreeListItem[],
  greenhouseCount: 0,
  greenhouse: [] as GreenhouseItem[]
});

// ---------------------------------------------------------------------------
// 工具
// ---------------------------------------------------------------------------

export function toast(title: string) {
  uni.showToast({ title, icon: 'none', duration: 2200 });
}

function errText(e: any): string {
  return e?.message || '操作失败，请稍后再试';
}

export function triggerHaptic() {
  // #ifndef H5
  try {
    uni.vibrateShort({ type: 'light' });
  } catch {
    /* ignore */
  }
  // #endif
}

export function pushFloatTip(text: string, isCrit = false) {
  const id = Date.now() + Math.random();
  treeState.floatTips.push({ id, text, isCrit });
  setTimeout(() => {
    const idx = treeState.floatTips.findIndex((t) => t.id === id);
    if (idx > -1) treeState.floatTips.splice(idx, 1);
  }, 1400);
}

// ---------------------------------------------------------------------------
// 主题：默认跟随时间，可手动临时切换（白天 → 黄昏 → 夜晚 → 自动）
// ---------------------------------------------------------------------------

/** 自动模式下按当前时间刷新主题；返回是否发生切换 */
export function syncAutoTheme(notify = false): boolean {
  if (treeState.themeMode !== 'auto') return false;
  const next = themeByTime();
  if (next === treeState.theme) return false;
  treeState.theme = next;
  if (notify) toast(`天色变了，已切换为${THEME_LABELS[next]}`);
  return true;
}

/**
 * 主题切换：手动按 白天 → 黄昏 → 夜晚 → 白天 循环预览；
 * 轮到「当前时间对应的主题」时自动恢复跟随时间（3 下必回到自动）。
 */
export function cycleTheme() {
  const order: TimeTheme[] = ['day', 'dusk', 'night'];
  const auto = themeByTime();
  const next = order[(order.indexOf(treeState.theme) + 1) % order.length];
  if (next === auto) {
    treeState.themeMode = 'auto';
    treeState.theme = auto;
    toast(`已恢复跟随时间：当前${THEME_LABELS[auto]}`);
    return;
  }
  treeState.themeMode = 'manual';
  treeState.theme = next;
  toast(`已切换为${THEME_LABELS[next]}（手动）`);
}

// ---------------------------------------------------------------------------
// 计算属性（供页面直接使用）
// ---------------------------------------------------------------------------

export const currentStage = computed(() => {
  const s = treeState.info?.stage;
  return s || { ...STAGES[0], progress: 0 };
});

export const stageProgress = computed(() => treeState.info?.stage.progress ?? 0);

// ---------------------------------------------------------------------------
// 登录态
// ---------------------------------------------------------------------------

export function initAuth(): boolean {
  const token = uni.getStorageSync(TOKEN_KEY);
  const rawUser = uni.getStorageSync(USER_KEY);
  if (!token) return false;
  treeState.token = token;
  try {
    treeState.user = rawUser ? (typeof rawUser === 'string' ? JSON.parse(rawUser) : rawUser) : null;
  } catch {
    treeState.user = null;
  }
  return true;
}

function applyLogin(token: string, user: UserInfo) {
  resetTreeSession();
  treeState.token = token;
  treeState.user = user;
  uni.setStorageSync(TOKEN_KEY, token);
  uni.setStorageSync(USER_KEY, JSON.stringify(user));
}

export async function loginDemo(userId: string, nickname?: string): Promise<boolean> {
  const uid = (userId || '').trim();
  if (!uid) {
    toast('请输入用户 ID');
    return false;
  }
  try {
    const res = await api.login({ userId: uid, nickname: (nickname || '').trim() || undefined });
    applyLogin(res.token, res.user);
    return true;
  } catch (e: any) {
    toast(errText(e));
    return false;
  }
}

/** 微信小程序：wx.login 拿 code → 后端换 token（演示环境后端按 code 生成 mock 用户） */
export function loginByWeixinCode(): Promise<boolean> {
  return new Promise((resolve) => {
    // #ifdef MP-WEIXIN
    uni.login({
      provider: 'weixin',
      success: async (res: any) => {
        try {
          const r = await api.login({ code: res.code });
          applyLogin(r.token, r.user);
          resolve(true);
        } catch (e: any) {
          toast(errText(e));
          resolve(false);
        }
      },
      fail: () => {
        toast('微信登录失败，请重试');
        resolve(false);
      }
    });
    // #endif
    // #ifndef MP-WEIXIN
    toast('请在微信小程序中使用微信登录');
    resolve(false);
    // #endif
  });
}

let infoRequest = 0;

function resetTreeSession() {
  ++infoRequest;
  treeState.treeId = 0;
  treeState.info = null;
  treeState.treeList = [];
  treeState.greenhouse = [];
  treeState.greenhouseCount = 0;
  treeState.shopItems = [];
  treeState.activeEffect = '';
  treeState.floatTips = [];
  seenEffectIds.clear();
  stopPolling();
}

export function logout() {
  resetTreeSession();
  stopHeartbeat();
  pendingPointsTips = [];
  treeState.token = '';
  treeState.user = null;
  uni.removeStorageSync(TOKEN_KEY);
  uni.removeStorageSync(USER_KEY);
  uni.removeStorageSync(TREE_KEY);
  uni.reLaunch({ url: '/pages/login/index' });
}

// ---------------------------------------------------------------------------
// 特效 & 轮询
// ---------------------------------------------------------------------------

const seenEffectIds = new Set<number>();
let seenForTree = 0;
let effectTimer: any = null;
let pollTimer: any = null;

export function playEffect(itemId: string, duration = 6500) {
  if (itemId !== 'sakura' && itemId !== 'fireworks') return;
  treeState.activeEffect = itemId;
  if (effectTimer) clearTimeout(effectTimer);
  effectTimer = setTimeout(() => {
    treeState.activeEffect = '';
  }, duration);
}

function handleEffects(info: TreeInfo, track: boolean) {
  if (seenForTree !== info.tree.id) {
    seenEffectIds.clear();
    seenForTree = info.tree.id;
  }
  for (const ef of info.effects || ([] as TreeEffect[])) {
    if (seenEffectIds.has(ef.id)) continue;
    seenEffectIds.add(ef.id);
    if (track && ef.fromId && ef.fromId !== info.tree.me.id) {
      playEffect(ef.itemId);
    }
  }
}

export function startPolling(ms = 8000) {
  stopPolling();
  // #ifndef H5
  // 小程序端受后台定时器限制，采用 10s 轮询；H5 用 8s
  ms = Math.max(ms, 10000);
  // #endif
  pollTimer = setInterval(() => {
    if (treeState.token && treeState.treeId) {
      loadInfo(treeState.treeId, { trackEffects: true }).catch(() => undefined);
    }
  }, ms);
}

export function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

// ---------------------------------------------------------------------------
// 在线积分：页面可见时定时心跳，服务端按真实间隔累计在线时长并折算积分
// ---------------------------------------------------------------------------

const HEARTBEAT_MS = 30 * 1000;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let heartbeatBusy = false;
/** 树数据尚未加载时先暂存积分到账提示，进入主场景后补播 */
let pendingPointsTips: { text: string; isCrit?: boolean }[] = [];

function applyPoints(res: {
  balance: number;
  todayEarned: number;
  dailyCap: number;
  ratePerMinute: number;
  offlineRate?: number;
  dailyBonus?: number;
  bonusClaimedToday?: boolean;
  costs: { water: number; fertilize: number };
  nextPointInSeconds?: number;
}) {
  const p = treeState.info?.points;
  if (!p) return;
  p.balance = res.balance;
  p.todayEarned = res.todayEarned;
  p.dailyCap = res.dailyCap;
  p.ratePerMinute = res.ratePerMinute;
  if (res.offlineRate !== undefined) p.offlineRate = res.offlineRate;
  if (res.dailyBonus !== undefined) p.dailyBonus = res.dailyBonus;
  if (res.bonusClaimedToday !== undefined) p.bonusClaimedToday = res.bonusClaimedToday;
  p.costs = res.costs;
  if (res.nextPointInSeconds !== undefined) p.nextPointInSeconds = res.nextPointInSeconds;
}

/** 发送一次在线心跳（幂等：并发/隐藏页面自动跳过） */
export async function heartbeatPoints() {
  if (!treeState.token || heartbeatBusy) return;
  // #ifdef H5
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  // #endif
  heartbeatBusy = true;
  try {
    const res = await api.pointsHeartbeat();
    applyPoints(res);
    const tips: { text: string; isCrit?: boolean }[] = [];
    if (res.gained > 0) {
      tips.push({ text: res.offline ? `离线积分 +${res.gained}` : `在线积分 +${res.gained}` });
    }
    if (res.bonusGranted > 0) {
      tips.push({ text: `每日首登奖励 +${res.bonusGranted} 积分`, isCrit: true });
    }
    for (const t of tips) {
      if (treeState.info) pushFloatTip(t.text, !!t.isCrit);
      else pendingPointsTips.push(t);
    }
  } catch {
    /* 心跳失败不打扰用户，下一轮重试 */
  } finally {
    heartbeatBusy = false;
  }
}

export function startHeartbeat() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  void heartbeatPoints();
  heartbeatTimer = setInterval(() => void heartbeatPoints(), HEARTBEAT_MS);
}

export function stopHeartbeat() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

// ---------------------------------------------------------------------------
// 树数据
// ---------------------------------------------------------------------------

export async function loadInfo(treeId?: number, opts: { trackEffects?: boolean; initial?: boolean } = {}): Promise<TreeInfo> {
  const id = Number(treeId || treeState.treeId);
  if (!id) throw new Error('treeId 缺失');
  const requestId = ++infoRequest;
  const info = await api.treeInfo(id);
  if (requestId !== infoRequest) return info;
  if (info.tree.status !== 1) {
    if (Number(uni.getStorageSync(TREE_KEY)) === id) uni.removeStorageSync(TREE_KEY);
    if (treeState.treeId === id) {
      stopPolling();
      treeState.treeId = 0;
      treeState.info = null;
      treeState.activeEffect = '';
      treeState.floatTips = [];
      if (!opts.initial) {
        toast(info.tree.status === 3 ? '小树已移栽到回忆温室' : '小树已暂停合种');
        // 重新进入以清除上一棵树的弹窗与答案，重新选择活跃树或去绑定页。
        uni.reLaunch({ url: '/pages/tree/index' });
      }
    }
    return info;
  }
  treeState.treeId = info.tree.id;
  treeState.info = info;
  uni.setStorageSync(TREE_KEY, info.tree.id);
  if (pendingPointsTips.length) {
    for (const t of pendingPointsTips) pushFloatTip(t.text, !!t.isCrit);
    pendingPointsTips = [];
  }
  handleEffects(info, !!opts.trackEffects);
  return info;
}

/** 静默刷新当前树（轮询/操作后使用） */
export async function refresh(): Promise<void> {
  if (!treeState.treeId) return;
  try {
    await loadInfo(treeState.treeId, { trackEffects: true });
  } catch {
    /* 静默失败，下一轮轮询重试 */
  }
}

/** 首次进入：解析要展示的树；返回 tree=进入树页 / bind=去绑定页 */
export async function resolveInitialTree(preferTreeId?: number): Promise<'tree' | 'bind'> {
  const stored = Number(uni.getStorageSync(TREE_KEY)) || 0;
  const candidates = Array.from(new Set([preferTreeId, treeState.treeId, stored].filter((x): x is number => !!x && Number.isInteger(x))));
  stopPolling();
  if (preferTreeId && preferTreeId !== treeState.treeId) {
    ++infoRequest;
    treeState.info = null;
    treeState.treeId = 0;
  }
  for (const id of candidates) {
    try {
      const info = await loadInfo(id, { initial: true });
      if (info.tree.status === 1) return 'tree';
    } catch {
      /* 尝试下一棵 */
    }
  }
  try {
    const res = await api.treeList();
    treeState.treeList = res.active;
    treeState.greenhouseCount = res.greenhouseCount;
    for (const candidate of res.active) {
      const info = await loadInfo(candidate.treeId, { initial: true });
      if (info.tree.status === 1) return 'tree';
    }
  } catch (e: any) {
    toast(errText(e));
  }
  return 'bind';
}

export async function loadTreeList(): Promise<void> {
  try {
    const res = await api.treeList();
    treeState.treeList = res.active;
    treeState.greenhouseCount = res.greenhouseCount;
  } catch (e: any) {
    toast(errText(e));
  }
}

export async function bindTree(partnerId: string, treeName?: string): Promise<BindResult | null> {
  try {
    const res = await api.bind(partnerId.trim(), treeName?.trim() || undefined);
    if (res.merged) {
      toast(res.partnerExp > 0 ? `两棵小树已合二为一，成长值合计 ${res.exp}` : `结合成功，一起照顾「${res.treeName}」`);
    } else {
      toast('合种成功，一起照顾小树吧～');
    }
    return res;
  } catch (e: any) {
    toast(errText(e));
    return null;
  }
}

export async function createSoloTree(treeName: string): Promise<number | null> {
  const name = (treeName || '').trim();
  if (name.length < 2 || name.length > 12) {
    toast('小树名字需要 2-12 个字');
    return null;
  }
  try {
    const res = await api.createTree(name);
    toast(`已种下「${res.treeName}」`);
    return res.treeId;
  } catch (e: any) {
    toast(errText(e));
    return null;
  }
}

export async function transplantTree(treeId: number): Promise<boolean> {
  try {
    await api.transplant(treeId);
    if (treeState.treeId === treeId) {
      ++infoRequest;
      treeState.treeId = 0;
      treeState.info = null;
      uni.removeStorageSync(TREE_KEY);
    }
    toast('已移栽到回忆温室，美好都会留在这里');
    return true;
  } catch (e: any) {
    toast(errText(e));
    return false;
  }
}

export async function loadGreenhouse(): Promise<void> {
  try {
    treeState.greenhouse = await api.greenhouse();
  } catch (e: any) {
    toast(errText(e));
  }
}

// ---------------------------------------------------------------------------
// 每日动作
// ---------------------------------------------------------------------------

export async function doDailyAction(type: 'water' | 'fertilize') {
  const info = treeState.info;
  if (!info || treeState.loading) return;
  if (info.tree.status !== 1) {
    toast('小树不在正常合种状态');
    return;
  }
  const left = type === 'water' ? info.daily.waterLeft : info.daily.fertilizeLeft;
  const label = type === 'water' ? '浇水' : '施肥';
  const points = info.points;
  const cost = type === 'water' ? points?.costs?.water ?? 10 : points?.costs?.fertilize ?? 6;
  const balance = points?.balance ?? 0;
  // 免费次数用完后，可用在线积分抵扣；积分不足则拦截（服务端同样会校验）
  if (left <= 0 && balance < cost) {
    const tip = info.stock.rewind > 0 ? '，可以用时光回溯露恢复次数' : '';
    toast(`今日${label}次数已用完，积分不足（${label}需 ${cost} 积分，当前 ${balance} 积分）${tip}`);
    return;
  }
  treeState.loading = true;
  try {
    const res: ActionResult = await api.action(treeState.treeId, type);
    triggerHaptic();
    if (res.points) applyPoints(res.points);
    const tipText = res.isCrit
      ? `默契暴击 +${res.gained}`
      : res.paid
      ? `积分${label} +${res.gained}`
      : `${label} +${res.gained}`;
    pushFloatTip(tipText, res.isCrit || res.paid);
    if (res.leveledUp) {
      setTimeout(() => toast(`小树升级到 Lv.${res.level} ${res.levelName}`), 500);
    }
    await loadInfo(treeState.treeId, { trackEffects: true });
    return res;
  } catch (e: any) {
    toast(errText(e));
  } finally {
    treeState.loading = false;
  }
}

// ---------------------------------------------------------------------------
// 突发事件
// ---------------------------------------------------------------------------

export async function resolveCrisisEvent() {
  const info = treeState.info;
  if (!info || treeState.loading) return;
  const type = info.activeEvent.type;
  if (type !== 'rainstorm' && type !== 'caterpillar') return;
  treeState.loading = true;
  try {
    const res = await api.resolveEvent(treeState.treeId, type);
    triggerHaptic();
    pushFloatTip(`协作成功 +${res.gained}`, true);
    if (res.leveledUp) {
      setTimeout(() => toast(`小树升级到 Lv.${res.level}`), 500);
    }
    await loadInfo(treeState.treeId, { trackEffects: true });
  } catch (e: any) {
    toast(errText(e));
  } finally {
    treeState.loading = false;
  }
}

// ---------------------------------------------------------------------------
// 树洞问答
// ---------------------------------------------------------------------------

export async function answerTreeHole(idx: number): Promise<HoleAnswerResult | null> {
  const q = treeState.info?.question;
  if (!q) return null;
  if (q.myAnswered) return null;
  try {
    const res = await api.answerHole(treeState.treeId, q.id, idx);
    triggerHaptic();
    if (res.expGained > 0) pushFloatTip(`树洞破冰 +${res.expGained}`, true);
    await loadInfo(treeState.treeId, { trackEffects: true });
    return res;
  } catch (e: any) {
    toast(errText(e));
    return null;
  }
}

/** 偷看 TA 的答案：有卡用卡，没卡直接引导购买（购买成功后返回） */
export async function handlePeekAnswer(): Promise<boolean> {
  const info = treeState.info;
  const q = info?.question;
  if (!info || !q) return false;
  if (q.myAnswered || q.peeked) return false;
  if (info.stock.peek <= 0) {
    const bought = await buyItem('peek');
    if (!bought) return false;
  }
  try {
    const res = await api.peekHole(treeState.treeId, q.id);
    toast(res.waiting ? '偷看卡已生效，TA 作答后你将第一时间看到' : '已解锁 TA 的选择');
    await loadInfo(treeState.treeId, { trackEffects: true });
    return true;
  } catch (e: any) {
    if (e?.statusCode === 402) {
      // 库存被并发消耗（如双端同时点）：提示重新操作
      toast('偷看卡不足，请再试一次');
    } else {
      toast(errText(e));
    }
    return false;
  }
}

/** 使用话题锦囊换一题：没有锦囊时先购买 */
export async function skipHoleQuestion(): Promise<boolean> {
  const info = treeState.info;
  if (!info || info.activeEvent.type !== 'treehole') return false;
  const q = info.question;
  if (!q || q.myAnswered || q.partnerAnswered) {
    toast('已有一方作答，不能再换题');
    return false;
  }
  if (info.stock.topic <= 0) {
    const bought = await buyItem('topic');
    if (!bought) return false;
  }
  try {
    if (treeState.treeId !== info.tree.id) return false;
    await api.skipHole(info.tree.id, q.id);
    toast('已用话题锦囊换了一道新题');
    await loadInfo(treeState.treeId, { trackEffects: true });
    return true;
  } catch (e: any) {
    toast(errText(e));
    return false;
  }
}

// ---------------------------------------------------------------------------
// 道具使用
// ---------------------------------------------------------------------------

export async function useRewind(): Promise<boolean> {
  try {
    const res = await api.useRewind(treeState.treeId);
    pushFloatTip('今日次数已恢复');
    toast('已恢复今日浇水与施肥次数');
    await loadInfo(treeState.treeId, { trackEffects: true });
    return true;
  } catch (e: any) {
    toast(errText(e));
    return false;
  }
}

export async function renameTree(treeName: string): Promise<boolean> {
  const name = (treeName || '').trim();
  if (name.length < 2 || name.length > 12) {
    toast('树名长度需在 2-12 个字之间');
    return false;
  }
  try {
    await api.renameTree(treeState.treeId, name);
    toast('新树牌已挂上啦～');
    await loadInfo(treeState.treeId, { trackEffects: true });
    return true;
  } catch (e: any) {
    toast(errText(e));
    return false;
  }
}

// ---------------------------------------------------------------------------
// 商城与支付
// ---------------------------------------------------------------------------

export async function loadShopItems(): Promise<void> {
  try {
    treeState.shopItems = await api.shopItems();
  } catch (e: any) {
    toast(errText(e));
  }
}

/**
 * 购买道具完整链路：
 * 创建订单 → 拉起支付（演示环境为 mock 支付）→ 模拟支付回调（幂等）→ 刷新树信息与商城
 */
export async function buyItem(itemId: string): Promise<boolean> {
  const info = treeState.info;
  if (!info || treeState.loading) return false;
  if (info.tree.status !== 1) {
    toast('小树不在正常合种状态，暂时无法购买道具');
    return false;
  }
  if (PlatformAdapter.isIosWeixin()) {
    PlatformAdapter.showIosPayBlocked();
    return false;
  }
  const item = treeState.shopItems.find((i) => i.id === itemId);
  if (!item) {
    toast('道具信息加载中，请稍后再试');
    return false;
  }
  if (item.remaining !== null && item.remaining <= 0) {
    toast(`「${item.name}」今日已购满 ${item.dailyLimit} 次，明天再来吧`);
    return false;
  }
  treeState.loading = true;
  try {
    const order = await api.createOrder(treeState.treeId, itemId, PlatformAdapter.payChannel());
    const paid = await PlatformAdapter.payForItem(itemId, order.amountYuan);
    if (!paid) return false;
    const res = await api.mockNotify(order.orderNo);
    triggerHaptic();
    if (itemId === 'sakura' || itemId === 'fireworks') {
      playEffect(itemId);
    }
    const gained = res.effect?.expGained || 0;
    if (gained > 0) {
      pushFloatTip(`${item.name} +${gained}`, true);
    } else {
      pushFloatTip(`已获得${item.name}`);
    }
    await loadInfo(treeState.treeId, { trackEffects: false });
    await loadShopItems();
    return true;
  } catch (e: any) {
    toast(errText(e));
    return false;
  } finally {
    treeState.loading = false;
  }
}

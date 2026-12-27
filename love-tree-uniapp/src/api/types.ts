export interface UserInfo {
  id: string;
  nickname: string;
  avatar: string;
  isVerified: boolean;
}

export interface LoginResult {
  token: string;
  user: UserInfo;
}

export interface StageInfo {
  level: number;
  name: string;
  minExp: number;
  maxExp: number;
  reward: string;
  progress: number;
}

export interface TreeLog {
  id: number;
  type: string;
  actorId: string | null;
  text: string;
  payload: Record<string, any> | null;
  time: string;
}

export interface TreeEffect {
  id: number;
  itemId: string;
  fromId: string | null;
  text: string;
  createdAt: string;
}

export interface HoleQuestionView {
  id: number;
  stage: number;
  question: string;
  options: string[];
  myChoiceIndex: number | null;
  partnerChoiceIndex: number | null;
  peeked: boolean;
  partnerAnswered: boolean;
  myAnswered: boolean;
}

export interface DailyInfo {
  waterUsed: number;
  waterMax: number;
  waterLeft: number;
  fertilizeUsed: number;
  fertilizeMax: number;
  fertilizeLeft: number;
}

export interface StockInfo {
  umbrella: number;
  peek: number;
  rewind: number;
  topic: number;
  plate: number;
}

/** 在线积分：按在线时长自动累计，免费次数用完后可抵扣额外浇水 / 施肥 */
export interface PointsInfo {
  balance: number;
  todayEarned: number;
  dailyCap: number;
  ratePerMinute: number;
  /** 离线速率（每分钟积分，为在线的 0.1 倍） */
  offlineRate: number;
  /** 每天首次进入游戏的奖励积分（不占每日上限） */
  dailyBonus: number;
  /** 今日是否已领取首次进入奖励 */
  bonusClaimedToday: boolean;
  costs: { water: number; fertilize: number };
  /** 距离下一积分还需在线的秒数（心跳返回） */
  nextPointInSeconds?: number;
}

export interface PointsHeartbeatResult extends PointsInfo {
  gained: number;
  /** 本次发放的每日首登奖励积分（0 = 今日已领过） */
  bonusGranted: number;
  /** 本次是否按离线速率结算（间隔超过在线窗口） */
  offline: boolean;
  capped: boolean;
  nextHeartbeatMs: number;
  nextPointInSeconds: number;
}

export interface TreeInfo {
  tree: {
    id: number;
    treeName: string;
    exp: number;
    level: number;
    status: number;
    days: number;
    isA: boolean;
    /** solo=个人小树（尚未和 TA 结合）；couple=两人合种树 */
    mode: 'solo' | 'couple';
    lastActorId: string | null;
    comboExpireAt: number | null;
    comboActive: boolean;
    me: { id: string; nickname: string };
    /** 个人小树时为 null */
    partner: { id: string; nickname: string } | null;
  };
  stage: StageInfo;
  daily: DailyInfo;
  points: PointsInfo;
  activeEvent: {
    type: 'none' | 'rainstorm' | 'caterpillar' | 'treehole';
    questionId: number | null;
  };
  question: HoleQuestionView | null;
  lastQuestion: HoleQuestionView | null;
  stock: StockInfo;
  logs: TreeLog[];
  effects: TreeEffect[];
}

export interface ActionResult {
  exp: number;
  gained: number;
  isCrit: boolean;
  level: number;
  leveledUp: boolean;
  levelName: string;
  comboExpireAt: number | null;
  /** 免费次数用完后，本次是否用在线积分抵扣 */
  paid: boolean;
  pointsCost: number;
  points: PointsInfo;
  daily: { waterLeft: number; fertilizeLeft: number };
}

export interface EventResolveResult {
  exp: number;
  gained: number;
  level: number;
  leveledUp: boolean;
  activeEvent: string;
}

export interface HoleAnswerResult {
  questionId: number;
  myChoiceIndex: number;
  partnerChoiceIndex: number | null;
  partnerAnswered: boolean;
  bothAnswered: boolean;
  expGained: number;
  exp: number;
  level: number;
  leveledUp: boolean;
  activeEvent: string;
}

export interface HolePeekResult {
  questionId: number;
  partnerChoiceIndex: number | null;
  partnerAnswered: boolean;
  waiting: boolean;
  peekCardsLeft: number;
}

export interface RewindResult {
  waterLeft: number;
  fertilizeLeft: number;
  rewindLeft: number;
}

export interface ShopItem {
  id: string;
  name: string;
  priceCents: number;
  priceYuan: number;
  expBonus: number;
  category: string;
  dailyLimit: number;
  todayBought: number;
  remaining: number | null;
  description: string;
  sortOrder: number;
}

export interface OrderResult {
  orderNo: string;
  amountCents: number;
  amountYuan: number;
  payChannel: string;
  item: { id: string; name: string; expBonus: number; category: string };
  payParams: { mock: boolean; orderNo: string; mockNotifyUrl: string };
}

export interface NotifyResult {
  orderNo: string;
  alreadyPaid: boolean;
  status: number;
  itemId: string;
  effect?: {
    expGained: number;
    exp: number;
    level: number;
    levelName?: string;
    itemId?: string;
    inventory?: boolean;
  };
}

export interface TreeListItem {
  treeId: number;
  treeName: string;
  exp: number;
  level: number;
  levelName: string;
  /** solo=个人小树；couple=合种树 */
  mode: 'solo' | 'couple';
  partnerId: string | null;
  partnerName: string;
  days: number;
}

export interface TreeListResult {
  active: TreeListItem[];
  greenhouseCount: number;
  maxActive: number;
}

export interface GreenhouseItem {
  treeId: number;
  treeName: string;
  exp: number;
  level: number;
  levelName: string;
  days: number;
  mode: 'solo' | 'couple';
  partnerId: string | null;
  partnerName: string;
  transplantedAt: string;
  lastLog: { text: string; time: string } | null;
}

export interface CreateTreeResult {
  treeId: number;
  treeName: string;
  exp: number;
  mode: 'solo';
}

export interface BindResult {
  treeId: number;
  treeName: string;
  /** true=合并/复用了已有小树；false=双方都没有树，新建了合种树 */
  merged: boolean;
  exp: number;
  level: number;
  /** 合并前发起方个人树的成长值 */
  fromExp: number;
  /** 合并前对方个人树的成长值 */
  partnerExp: number;
}

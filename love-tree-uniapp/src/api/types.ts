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

export interface TreeInfo {
  tree: {
    id: number;
    treeName: string;
    exp: number;
    level: number;
    status: number;
    days: number;
    isA: boolean;
    lastActorId: string | null;
    comboExpireAt: number | null;
    comboActive: boolean;
    me: { id: string; nickname: string };
    partner: { id: string; nickname: string };
  };
  stage: StageInfo;
  daily: DailyInfo;
  activeEvent: {
    type: 'none' | 'rainstorm' | 'caterpillar' | 'treehole';
    questionId: number | null;
  };
  question: HoleQuestionView | null;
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
  comboExpireAt: number;
  daily: { waterLeft: number; fertilizeLeft: number };
}

export interface EventTriggerResult {
  autoResolved: boolean;
  eventType: string;
  activeEvent: string;
  questionId?: number | null;
  umbrellaLeft?: number;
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
  partnerId: string;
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
  partnerId: string;
  partnerName: string;
  transplantedAt: string;
  lastLog: { text: string; time: string } | null;
}

export const CONFIG = {
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  dbSchema: process.env.DB_SCHEMA || 'public',
  dbHost: process.env.DB_HOST || '127.0.0.1',
  dbPort: parseInt(process.env.DB_PORT || '5432', 10),
  dbUser: process.env.DB_USER || 'love_tree',
  dbPassword: process.env.DB_PASSWORD || '',
  dbName: process.env.DB_NAME || 'love_tree',
  jwtSecret: process.env.JWT_SECRET || 'change-me-love-tree-secret',
  tokenTtlHours: parseInt(process.env.TOKEN_TTL_HOURS || '168', 10),
  adminUser: process.env.ADMIN_USER || 'admin',
  adminPassword: process.env.ADMIN_PASSWORD || 'admin123',
  demoLogin: (process.env.DEMO_LOGIN || 'true') !== 'false',
  adminUiDist: process.env.ADMIN_UI_DIST || '../love-tree-admin/dist',
  h5UiDist: process.env.H5_UI_DIST || '../love-tree-uniapp/dist/build/h5'
};

if (!/^[a-z_][a-z0-9_]{0,62}$/.test(CONFIG.dbSchema)) throw new Error('DB_SCHEMA 格式错误');

if (CONFIG.nodeEnv === 'production') {
  const invalid = [];
  if (CONFIG.demoLogin) invalid.push('DEMO_LOGIN=false');
  if (CONFIG.jwtSecret.trim().length < 32 || !process.env.JWT_SECRET) invalid.push('JWT_SECRET');
  if (!process.env.ADMIN_USER?.trim() || CONFIG.adminUser === 'admin') invalid.push('ADMIN_USER');
  if (CONFIG.adminPassword.trim().length < 12) invalid.push('ADMIN_PASSWORD');
  if (invalid.length) throw new Error('生产配置缺失或不安全：' + invalid.join(', '));
}

/** 成长阶段（与前端 src/config/stages.ts 保持一致） */
export const STAGES = [
  { level: 1, name: '种子', minExp: 0, maxExp: 50, reward: '当日发芽' },
  { level: 2, name: '发芽', minExp: 50, maxExp: 400, reward: '解锁树洞问答' },
  { level: 3, name: '幼苗', minExp: 400, maxExp: 1000, reward: '专属聊天气泡' },
  { level: 4, name: '开花', minExp: 1000, maxExp: 2000, reward: '免费语音30分钟' },
  { level: 5, name: '结果', minExp: 2000, maxExp: 3500, reward: '兑换双人咖啡券' }
];

export const MAX_EXP = 3500;

/** 每日次数与成长值规则 */
export const RULES = {
  waterDailyLimit: 1,
  fertilizeDailyLimit: 1,
  waterExp: 30,
  fertilizeExp: 20,
  comboExp: 50,
  comboWindowMs: 2 * 60 * 60 * 1000,
  eventExp: 60,
  /** 在线积分：在线每分钟 +1 积分，离线每分钟 +0.1 积分，每人每日最多累计 40 积分 */
  pointsPerMinute: 1,
  pointsOfflineRate: 0.1,
  pointsDailyCap: 40,
  /** 每天首次进入游戏（当日首次心跳）额外奖励的积分，不占每日 40 积分上限 */
  pointsDailyBonus: 10,
  /** 积分进度单位：1 积分 = 600 单位；在线每 100ms +1 单位（60 秒/积分），离线每 1000ms +1 单位（600 秒/积分） */
  pointsUnitsPerPoint: 600,
  pointsOnlineUnitMs: 100,
  pointsOfflineUnitMs: 1000,
  /** 免费次数用完后，额外浇水 / 施肥消耗的积分 */
  pointsWaterCost: 10,
  pointsFertilizeCost: 6,
  /** 前端心跳间隔；相邻心跳间隔 ≤ 75 秒按在线速率计，超过按离线速率计，< 5 秒视为重复请求忽略 */
  pointsHeartbeatIntervalMs: 30 * 1000,
  pointsHeartbeatMinMs: 5 * 1000,
  pointsHeartbeatWindowMs: 75 * 1000
};

/** 道具 ID 常量 */
export const ITEMS = {
  nutrient: 'nutrient',
  umbrella: 'umbrella',
  peek: 'peek',
  sakura: 'sakura',
  fireworks: 'fireworks',
  rewind: 'rewind',
  topic: 'topic',
  plate: 'plate'
} as const;

/** 背包类道具（入库后可消耗） */
export const INVENTORY_ITEMS = [ITEMS.umbrella, ITEMS.peek, ITEMS.rewind, ITEMS.topic, ITEMS.plate];
/** 全屏特效类道具 */
export const EFFECT_ITEMS = [ITEMS.sakura, ITEMS.fireworks];

export const MAX_ACTIVE_TREES_PER_USER = 2;
export const EFFECT_VISIBLE_MS = 60 * 1000;

export function levelForExp(exp: number): number {
  let level = 1;
  for (const s of STAGES) {
    if (exp >= s.minExp) level = s.level;
  }
  return level;
}

export function stageOfExp(exp: number) {
  const stage = STAGES.slice().reverse().find((s) => exp >= s.minExp) || STAGES[0];
  const pct = ((exp - stage.minExp) / (stage.maxExp - stage.minExp)) * 100;
  return { ...stage, progress: Math.min(100, Math.max(0, Math.round(pct))) };
}

/** 本地时区 YYYY-MM-DD */
export function todayStr(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function startOfToday(): Date {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate(), 0, 0, 0, 0);
}

/** 把 [fromMs, toMs) 按本地自然日拆分，返回每天的毫秒数（离线积分按日封顶用） */
export function splitMsByLocalDay(fromMs: number, toMs: number): Array<{ date: string; ms: number }> {
  const out: Array<{ date: string; ms: number }> = [];
  let cursor = fromMs;
  while (cursor < toMs) {
    const d = new Date(cursor);
    const nextMidnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    const end = Math.min(toMs, nextMidnight);
    const date = todayStr(d);
    const last = out[out.length - 1];
    if (last && last.date === date) last.ms += end - cursor;
    else out.push({ date, ms: end - cursor });
    cursor = end;
  }
  return out;
}

export function toDate(v: Date | string | null | undefined): Date | null {
  if (!v) return null;
  if (v instanceof Date) return v;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

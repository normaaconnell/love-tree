export interface TreeStage {
  level: number;
  name: string;
  minExp: number;
  maxExp: number;
  reward: string;
}

/** 成长阶段（与后端 love-tree-server/src/config.ts 保持一致） */
export const STAGES: TreeStage[] = [
  { level: 1, name: '种子', minExp: 0, maxExp: 100, reward: '当日发芽' },
  { level: 2, name: '发芽', minExp: 100, maxExp: 400, reward: '解锁树洞问答' },
  { level: 3, name: '幼苗', minExp: 400, maxExp: 1000, reward: '专属聊天气泡' },
  { level: 4, name: '开花', minExp: 1000, maxExp: 2000, reward: '免费语音30分钟' },
  { level: 5, name: '结果', minExp: 2000, maxExp: 3500, reward: '兑换双人咖啡券' }
];

export const MAX_EXP = 3500;

/** 道具手帐标签（图标统一走 src/config/art.ts 的 itemArt） */
export const ITEM_TAGS: Record<string, string> = {
  nutrient: '热销',
  umbrella: '贴心',
  peek: '破冰',
  sakura: '仪式感',
  fireworks: '浪漫',
  rewind: '救场',
  topic: '锦囊',
  plate: '专属'
};

export function itemTag(id: string): string {
  return ITEM_TAGS[id] || '道具';
}

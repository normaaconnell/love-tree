/** 树名违规词与校验（生产建议替换为主平台内容安全接口） */
const SENSITIVE_WORDS = [
  '代孕', '裸聊', '约炮', '博彩', '赌博', '毒品', '刷单', '贷款', '色情', '暴力',
  '恐怖', '反动', '传销', '诈骗', '加微信', '加V', '微信号', '色站', '黄片'
];

export function hasSensitiveWord(text: string): boolean {
  if (!text) return false;
  const lower = text.toLowerCase().replace(/\s+/g, '');
  return SENSITIVE_WORDS.some((w) => lower.includes(w.toLowerCase()));
}

/** 校验自定义树名，返回错误文案；合法返回 null */
export function validateTreeName(raw: string): string | null {
  const name = (raw || '').trim();
  if (name.length < 2 || name.length > 12) return '树名长度需在 2-12 个字之间';
  if (hasSensitiveWord(name)) return '树名包含违规词，请换一个试试';
  return null;
}

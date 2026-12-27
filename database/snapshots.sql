-- 可重复执行。旧数据只能按迁移时的商品和题目内容补齐。
-- 个人小树：user_b_id 允许为空（NULL = 尚未结合的个人树），每人最多一棵活跃个人树
ALTER TABLE couple_trees ALTER COLUMN user_b_id DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uk_solo_tree_owner ON couple_trees (user_a_id) WHERE user_b_id IS NULL AND status = 1;

ALTER TABLE shop_orders ADD COLUMN IF NOT EXISTS item_snapshot jsonb;
ALTER TABLE couple_trees ADD COLUMN IF NOT EXISTS question_snapshot jsonb;

-- 在线积分（按在线时长自动累计，可用于额外浇水 / 施肥）
ALTER TABLE users ADD COLUMN IF NOT EXISTS points INT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS points_today INT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS points_date DATE;
-- 每日首次进入游戏奖励的领取日期（不等于今天则下次心跳补发 pointsDailyBonus）
ALTER TABLE users ADD COLUMN IF NOT EXISTS points_bonus_date DATE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS points_heartbeat_at TIMESTAMPTZ;
-- 积分进度单位（1 积分 = 600 单位：在线 100ms +1 单位，离线 1s +1 单位）
ALTER TABLE users ADD COLUMN IF NOT EXISTS points_progress INT NOT NULL DEFAULT 0;

UPDATE shop_orders o SET item_snapshot = jsonb_build_object(
  'id', i.id, 'name', i.name, 'category', i.category,
  'expBonus', i.exp_bonus, 'dailyLimit', i.daily_limit, 'priceCents', o.amount_cents
) FROM shop_items i WHERE o.item_id = i.id AND o.item_snapshot IS NULL;

UPDATE couple_trees t SET question_snapshot = jsonb_build_object(
  'id', q.id, 'stage', q.stage, 'question', q.question, 'options', q.options_json
) FROM tree_hole_questions q
WHERE t.active_event = 'treehole' AND t.active_question_id = q.id AND t.question_snapshot IS NULL;

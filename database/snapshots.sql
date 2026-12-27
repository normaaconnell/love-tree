-- 可重复执行。旧数据只能按迁移时的商品和题目内容补齐。
ALTER TABLE shop_orders ADD COLUMN IF NOT EXISTS item_snapshot jsonb;
ALTER TABLE couple_trees ADD COLUMN IF NOT EXISTS question_snapshot jsonb;

UPDATE shop_orders o SET item_snapshot = jsonb_build_object(
  'id', i.id, 'name', i.name, 'category', i.category,
  'expBonus', i.exp_bonus, 'dailyLimit', i.daily_limit, 'priceCents', o.amount_cents
) FROM shop_items i WHERE o.item_id = i.id AND o.item_snapshot IS NULL;

UPDATE couple_trees t SET question_snapshot = jsonb_build_object(
  'id', q.id, 'stage', q.stage, 'question', q.question, 'options', q.options_json
) FROM tree_hole_questions q
WHERE t.active_event = 'treehole' AND t.active_question_id = q.id AND t.question_snapshot IS NULL;

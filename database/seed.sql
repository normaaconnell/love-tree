-- 商品和题库，保留后台已有配置。
INSERT INTO shop_items (id, name, price_cents, exp_bonus, category, daily_limit, description, is_active, sort_order) VALUES
('nutrient', '超级营养液', 600, 150, 'growth', 2, '成长值 +150，每日限购 2 次，加速开花结果', TRUE, 10),
('umbrella', '自动防雨棚', 300, 0, 'inventory', 0, '自动替 TA 抵御一次暴雨危机', TRUE, 20),
('peek', '偷看答案卡', 300, 0, 'inventory', 0, '树洞答题时提前查看 TA 的选择', TRUE, 30),
('sakura', '全屏樱花雨', 1800, 50, 'effect', 0, '浪漫全屏樱花雨特效 + 成长值 50', TRUE, 40),
('fireworks', '全屏烟花雨', 1800, 50, 'effect', 0, '浪漫全屏烟花雨特效 + 成长值 50', TRUE, 50),
('rewind', '时光回溯露', 100, 0, 'inventory', 0, '恢复今日已用完的浇水、施肥次数各 1 次', TRUE, 60),
('topic', '话题锦囊', 300, 0, 'inventory', 0, '树洞问答时换一道新题目', TRUE, 70),
('plate', '定制树牌', 3800, 0, 'inventory', 0, '为你们的小树定制一个新名字（消耗 1 张树牌）', TRUE, 80)
ON CONFLICT (id) DO NOTHING;

WITH added AS (
INSERT INTO tree_hole_questions (id, stage, question, options_json, is_active) VALUES
(1, 1, '周末休息日，你更理想的度过方式是？', '["睡到自然醒，在家追剧做饭", "约上好友探店喝咖啡拍照", "去周边爬山露营亲近自然"]', TRUE),
(2, 2, '如果两个人吵架了，你更希望怎么处理？', '["当场把话说开，不留隔夜仇", "各自冷静一晚，第二天好好聊", "先抱抱哄一下，情绪好了再讲道理"]', TRUE),
(3, 2, '关于婚后的财务管理，你更倾向于？', '["各自管理，共同建立家庭基金", "交给更擅长理财的一方统一管理", "完全透明，大额支出互相商量"]', TRUE),
(4, 3, '第一次线下见面，你更希望对方安排什么？', '["安静有氛围的咖啡馆聊聊天", "一起吃顿特色美食顺便散步", "看场电影或逛展，避免冷场"]', TRUE)
ON CONFLICT (id) DO NOTHING RETURNING id
)
SELECT setval(pg_get_serial_sequence('tree_hole_questions','id'),
  GREATEST((SELECT max(id) FROM added), (SELECT max(id) FROM tree_hole_questions),
    pg_sequence_last_value(pg_get_serial_sequence('tree_hole_questions','id')::regclass)))
WHERE EXISTS (SELECT FROM added);

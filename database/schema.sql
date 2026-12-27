-- 心动小树 MySQL 8.0 数据库建表脚本与初始化数据
-- 与后端 TypeORM 实体（love-tree-server/src/entities）保持字段对齐
-- 开发环境也可直接使用 SQLite（TypeORM synchronize 自动建表 + 种子服务初始化）

CREATE DATABASE IF NOT EXISTS `love_tree` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `love_tree`;

-- 1. 用户表（主平台用户映射 / 演示账号）
CREATE TABLE IF NOT EXISTS `users` (
  `id` VARCHAR(64) PRIMARY KEY COMMENT '用户ID（关联主平台）',
  `nickname` VARCHAR(64) NOT NULL COMMENT '昵称',
  `avatar` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '头像URL',
  `is_verified` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否完成主平台实名认证',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户表';

-- 2. 情侣合种树主表
CREATE TABLE IF NOT EXISTS `couple_trees` (
  `id` BIGINT PRIMARY KEY AUTO_INCREMENT,
  `user_a_id` VARCHAR(64) NOT NULL COMMENT '用户A ID',
  `user_b_id` VARCHAR(64) NOT NULL COMMENT '用户B ID',
  `tree_name` VARCHAR(32) NOT NULL DEFAULT '我们的约定树' COMMENT '自定义树名',
  `exp` INT NOT NULL DEFAULT 0 COMMENT '当前成长值 (0-3500)',
  `level` TINYINT NOT NULL DEFAULT 1 COMMENT '当前阶段 (1-5)，由 exp 推导',
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '1:正常 2:休眠 3:已移栽(和平解绑，回忆温室)',
  `active_event` VARCHAR(32) NOT NULL DEFAULT 'none' COMMENT '当前突发事件: none/rainstorm/caterpillar/treehole',
  `active_question_id` INT DEFAULT NULL COMMENT '当前树洞题ID（active_event=treehole 时有效）',
  `last_actor_id` VARCHAR(64) DEFAULT NULL COMMENT '最后一次操作人ID（判定双人默契暴击，避免本人连击）',
  `combo_expire_at` DATETIME DEFAULT NULL COMMENT '2小时默契暴击截止时间',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_user_a` (`user_a_id`),
  INDEX `idx_user_b` (`user_b_id`),
  INDEX `idx_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='情侣合种树主表';

-- 3. 每日操作计数表（每人每棵树每天：浇水 1 次、施肥 1 次，合计每日上限 50 点）
CREATE TABLE IF NOT EXISTS `tree_daily_actions` (
  `id` BIGINT PRIMARY KEY AUTO_INCREMENT,
  `tree_id` BIGINT NOT NULL,
  `user_id` VARCHAR(64) NOT NULL,
  `action_date` VARCHAR(10) NOT NULL COMMENT '日期 YYYY-MM-DD（服务器时区）',
  `water_count` TINYINT NOT NULL DEFAULT 0,
  `fertilize_count` TINYINT NOT NULL DEFAULT 0,
  UNIQUE KEY `uk_tree_user_date` (`tree_id`, `user_id`, `action_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='每日浇水/施肥计数表';

-- 4. 树洞三观题库表（管理后台维护）
CREATE TABLE IF NOT EXISTS `tree_hole_questions` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `stage` TINYINT NOT NULL DEFAULT 1 COMMENT '1:破冰 2:三观 3:暧昧',
  `question` VARCHAR(255) NOT NULL COMMENT '问题内容',
  `options_json` JSON NOT NULL COMMENT '选项数组（至少 2 项）',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '是否上架',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='树洞三观题库表';

-- 5. 树洞答题记录表（盲答与偷看逻辑）
CREATE TABLE IF NOT EXISTS `tree_hole_answers` (
  `id` BIGINT PRIMARY KEY AUTO_INCREMENT,
  `tree_id` BIGINT NOT NULL,
  `question_id` INT NOT NULL,
  `user_a_choice` TINYINT DEFAULT NULL COMMENT 'A的选项索引',
  `user_b_choice` TINYINT DEFAULT NULL COMMENT 'B的选项索引',
  `a_peeked` TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'A是否使用了偷看卡',
  `b_peeked` TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'B是否使用了偷看卡',
  `a_answered_at` DATETIME DEFAULT NULL,
  `b_answered_at` DATETIME DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_tree_q` (`tree_id`, `question_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='树洞答题记录表';

-- 6. 道具商品配置表（管理后台动态上下架与调价）
CREATE TABLE IF NOT EXISTS `shop_items` (
  `id` VARCHAR(32) PRIMARY KEY COMMENT '如 nutrient / umbrella / peek / sakura',
  `name` VARCHAR(64) NOT NULL,
  `price_cents` INT NOT NULL COMMENT '价格（分）',
  `exp_bonus` INT NOT NULL DEFAULT 0 COMMENT '附赠成长值',
  `category` VARCHAR(16) NOT NULL DEFAULT 'inventory' COMMENT 'growth:直接加成长值 effect:特效+成长值 inventory:进入背包',
  `daily_limit` INT NOT NULL DEFAULT 0 COMMENT '每人每日限购次数，0 表示不限',
  `description` VARCHAR(255) NOT NULL DEFAULT '',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` INT NOT NULL DEFAULT 0,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='道具商品配置表';

-- 7. 付费订单与道具流水表（支持客诉查询、幂等回调与补发）
CREATE TABLE IF NOT EXISTS `shop_orders` (
  `order_no` VARCHAR(64) PRIMARY KEY,
  `tree_id` BIGINT NOT NULL,
  `buyer_id` VARCHAR(64) NOT NULL,
  `item_id` VARCHAR(32) NOT NULL,
  `amount_cents` INT NOT NULL,
  `pay_channel` VARCHAR(16) NOT NULL COMMENT 'wx_mini / wx_h5 / alipay / admin_gift',
  `status` TINYINT NOT NULL DEFAULT 0 COMMENT '0:待支付 1:已支付生效 2:已退款',
  `transaction_id` VARCHAR(128) DEFAULT NULL COMMENT '第三方支付流水号（幂等键）',
  `paid_at` DATETIME DEFAULT NULL,
  `remark` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '备注（补发原因等）',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_transaction` (`transaction_id`),
  INDEX `idx_buyer` (`buyer_id`),
  INDEX `idx_tree` (`tree_id`),
  INDEX `idx_buyer_item_created` (`buyer_id`, `item_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='付费订单与道具流水表';

-- 8. 用户道具背包表（按树维度隔离库存）
CREATE TABLE IF NOT EXISTS `user_items` (
  `id` BIGINT PRIMARY KEY AUTO_INCREMENT,
  `tree_id` BIGINT NOT NULL,
  `user_id` VARCHAR(64) NOT NULL,
  `item_id` VARCHAR(32) NOT NULL,
  `quantity` INT NOT NULL DEFAULT 0,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_tree_user_item` (`tree_id`, `user_id`, `item_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户道具背包表';

-- 9. 互动日志表（最近 20 条展示 + 特效播报）
CREATE TABLE IF NOT EXISTS `tree_logs` (
  `id` BIGINT PRIMARY KEY AUTO_INCREMENT,
  `tree_id` BIGINT NOT NULL,
  `actor_id` VARCHAR(64) DEFAULT NULL COMMENT '操作人，系统消息为 NULL',
  `type` VARCHAR(16) NOT NULL DEFAULT 'system' COMMENT 'action/combo/event/hole/shop/effect/transplant/system',
  `content` VARCHAR(255) NOT NULL,
  `payload_json` JSON DEFAULT NULL COMMENT '附加数据，如特效 itemId',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_tree_id` (`tree_id`, `id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='树互动日志表';

-- 初始化商品数据
INSERT INTO `shop_items` (`id`, `name`, `price_cents`, `exp_bonus`, `category`, `daily_limit`, `description`, `is_active`, `sort_order`) VALUES
('nutrient', '超级营养液', 600, 150, 'growth', 2, '成长值 +150，每日限购 2 次，加速开花结果', 1, 10),
('umbrella', '自动防雨棚', 300, 0, 'inventory', 0, '自动替 TA 抵御一次暴雨危机', 1, 20),
('peek', '偷看答案卡', 300, 0, 'inventory', 0, '树洞答题时提前查看 TA 的选择', 1, 30),
('sakura', '全屏樱花雨', 1800, 50, 'effect', 0, '浪漫全屏樱花雨特效 + 成长值 50', 1, 40),
('fireworks', '全屏烟花雨', 1800, 50, 'effect', 0, '浪漫全屏烟花雨特效 + 成长值 50', 1, 50),
('rewind', '时光回溯露', 100, 0, 'inventory', 0, '恢复今日已用完的浇水、施肥次数各 1 次', 1, 60),
('topic', '话题锦囊', 300, 0, 'inventory', 0, '树洞问答时换一道新题目', 1, 70),
('plate', '定制树牌', 3800, 0, 'inventory', 0, '为你们的小树定制一个新名字（消耗 1 张树牌）', 1, 80)
ON DUPLICATE KEY UPDATE
  `name` = VALUES(`name`), `price_cents` = VALUES(`price_cents`), `exp_bonus` = VALUES(`exp_bonus`),
  `category` = VALUES(`category`), `daily_limit` = VALUES(`daily_limit`), `description` = VALUES(`description`);

-- 初始化树洞题库示例数据
INSERT INTO `tree_hole_questions` (`stage`, `question`, `options_json`, `is_active`) VALUES
(1, '周末休息日，你更理想的度过方式是？', '["睡到自然醒，在家追剧做饭", "约上好友探店喝咖啡拍照", "去周边爬山露营亲近自然"]', 1),
(2, '如果两个人吵架了，你更希望怎么处理？', '["当场把话说开，不留隔夜仇", "各自冷静一晚，第二天好好聊", "先抱抱哄一下，情绪好了再讲道理"]', 1),
(2, '关于婚后的财务管理，你更倾向于？', '["各自管理，共同建立家庭基金", "交给更擅长理财的一方统一管理", "完全透明，大额支出互相商量"]', 1),
(3, '第一次线下见面，你更希望对方安排什么？', '["安静有氛围的咖啡馆聊聊天", "一起吃顿特色美食顺便散步", "看场电影或逛展，避免冷场"]', 1);

-- 初始化演示用户与演示树（仅用于本地演示/灰度测试，生产环境请勿导入）
INSERT INTO `users` (`id`, `nickname`, `is_verified`) VALUES
('user_A', '阿澈', 1),
('user_B', '林小鹿', 1)
ON DUPLICATE KEY UPDATE `nickname` = VALUES(`nickname`), `is_verified` = VALUES(`is_verified`);

INSERT INTO `couple_trees` (`id`, `user_a_id`, `user_b_id`, `tree_name`, `exp`, `level`, `status`, `active_event`, `active_question_id`)
VALUES (1, 'user_A', 'user_B', '我们的约定树', 120, 2, 1, 'treehole', 2)
ON DUPLICATE KEY UPDATE `tree_name` = VALUES(`tree_name`);

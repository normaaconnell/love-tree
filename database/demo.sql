-- 仅供本地开发，已有用户或小树时不写入。
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM users) AND NOT EXISTS (SELECT FROM couple_trees) THEN
    INSERT INTO users (id, nickname, is_verified) VALUES
      ('user_A', '阿澈', true), ('user_B', '林小鹿', true);
    INSERT INTO couple_trees (id, user_a_id, user_b_id, tree_name, exp, level, active_event, active_question_id, created_at)
      VALUES (1, 'user_A', 'user_B', '我们的约定树', 120, 2, 'treehole', 2, now() - interval '3 days');
    INSERT INTO tree_logs (tree_id, actor_id, type, content, created_at) VALUES
      (1, NULL, 'system', '阿澈 和 林小鹿 一起种下了「我们的约定树」', now() - interval '3 days'),
      (1, 'user_B', 'action', '林小鹿 给小树浇了水 (+30)', now() - interval '32 minutes'),
      (1, 'user_B', 'hole', '树洞掉下一封新的三观问答', now() - interval '10 minutes');
    ALTER TABLE couple_trees ALTER COLUMN id RESTART WITH 2;
  END IF;
END $$;

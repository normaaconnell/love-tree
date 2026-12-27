// 后端全链路 e2e 测试：node test/e2e.mjs（需先 pnpm build）
// 每次创建独立的 PostgreSQL schema，禁止使用开发表。
import { client, initialize } from '../scripts/database.mjs';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';

const PORT = 3199;
const BASE = `http://127.0.0.1:${PORT}/api`;
const schema = 'e2e_' + randomBytes(10).toString('hex');
const db = client(schema);
let child;
let created = false;
let serverLog = '';

async function startServer() {
  await db.connect();
  await db.query('CREATE SCHEMA ' + schema);
  created = true;
  await initialize(db, { demo: true });
  child = spawn(process.execPath, ['dist/main.js'], {
    env: { ...process.env, PORT: String(PORT), DB_SCHEMA: schema, DEMO_LOGIN: 'true',
      ADMIN_USER: 'admin', ADMIN_PASSWORD: 'admin123', NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout.on('data', (d) => (serverLog += d));
  child.stderr.on('data', (d) => (serverLog += d));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitReady() {
  for (let i = 0; i < 150; i++) {
    if (child.exitCode !== null) throw Error('服务启动失败');
    try {
      if (!serverLog.includes('[love-tree]')) { await sleep(200); continue; }
      const r = await fetch(`${BASE}/auth/me`);
      if (r.status === 401) return;
    } catch {
      /* retry */
    }
    await sleep(250);
  }
  throw new Error('服务启动超时:\n' + serverLog);
}

let passed = 0;
let failed = 0;
function assert(name, cond, extra) {
  if (cond) {
    passed++;
    console.log('  ✔ ' + name);
  } else {
    failed++;
    console.error('  ✘ ' + name + (extra !== undefined ? ' => ' + JSON.stringify(extra) : ''));
  }
}

async function api(method, path, { token, body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

/** POST 默认返回 201，GET/PUT 返回 200，统一按业务 code 判定成功 */
async function ok(name, method, path, opts) {
  const r = await api(method, path, opts);
  assert(name, (r.status === 200 || r.status === 201) && r.json.code === 0, r);
  return r.json.data;
}

async function fail(name, method, path, opts, expectedStatus) {
  const r = await api(method, path, opts);
  assert(name, r.status === expectedStatus && r.json.code === expectedStatus, { expectedStatus, got: r.status, body: r.json });
  return r;
}

async function one(query, params) {
  return (await db.query(query, params)).rows[0];
}

// 强制最后一步写日志失败，验证此前的业务写入都能回滚。
async function failLogWrite(type, request) {
  await db.query(`CREATE OR REPLACE FUNCTION reject_log() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'rollback test'; END $$;
    CREATE TRIGGER fail_log BEFORE INSERT ON tree_logs FOR EACH ROW
    WHEN (NEW.type = '${type}') EXECUTE FUNCTION reject_log()`);
  try { await request(); } finally {
    await db.query('DROP TRIGGER fail_log ON tree_logs');
  }
}

const section = (t) => console.log('\n■ ' + t);

async function main() {
  await startServer();
  await waitReady();
  console.log('测试服务已就绪，开始执行用例...');

  // =========================================================================
  section('鉴权与安全');
  await fail('未登录访问 info 返回 401', 'GET', '/tree/info?treeId=1', {}, 401);
  await fail('伪造 token 返回 401', 'GET', '/tree/info?treeId=1', { token: 'abc.def' }, 401);
  await fail('管理端密码错误返回 401', 'POST', '/admin/login', { body: { username: 'admin', password: 'wrong' } }, 401);
  const adminToken = (await ok('管理员登录成功', 'POST', '/admin/login', { body: { username: 'admin', password: 'admin123' } })).token;
  assert('管理员 token 存在', typeof adminToken === 'string' && adminToken.length > 10);

  const loginA = await ok('用户 user_A 登录', 'POST', '/auth/login', { body: { userId: 'user_A' } });
  const loginB = await ok('用户 user_B 登录', 'POST', '/auth/login', { body: { userId: 'user_B' } });
  const loginC = await ok('新用户 user_C 登录（自动注册）', 'POST', '/auth/login', { body: { userId: 'user_C', nickname: '小橙' } });
  const A = loginA.token;
  const B = loginB.token;
  const C = loginC.token;
  assert('登录返回昵称', loginA.user.nickname === '阿澈' && loginC.user.nickname === '小橙', { a: loginA.user, c: loginC.user });
  await fail('普通用户访问管理端返回 403', 'GET', '/admin/stats/overview', { token: C }, 403);
  const meA = await ok('GET /auth/me 返回当前用户', 'GET', '/auth/me', { token: A });
  assert('me 用户 ID 正确', meA.id === 'user_A');

  // =========================================================================
  section('管理端：题库 CRUD');
  const qList0 = await ok('题库初始 4 道题', 'GET', '/admin/questions', { token: adminToken });
  assert('初始题库数量为 4', qList0.length === 4, qList0.length);
  await fail('题目选项不足 2 项返回 400', 'POST', '/admin/questions', { token: adminToken, body: { stage: 1, question: '这是一道测试题', options: ['只有一个选项'] } }, 400);
  const qNew = await ok('新建题目成功', 'POST', '/admin/questions', { token: adminToken, body: { stage: 1, question: '你更喜欢的约会方式是？', options: ['看电影', '逛公园', '吃火锅'] } });
  assert('新题目 id 自增为 5', qNew.id === 5, qNew);
  const qUpd = await ok('编辑题目并下架', 'PUT', '/admin/questions/5', { token: adminToken, body: { stage: 2, question: '你更喜欢的约会方式是（修订）？', options: ['看电影', '逛公园'], isActive: false } });
  assert('编辑后 isActive=false 且选项更新', qUpd.isActive === false && qUpd.options.length === 2, qUpd);
  const qStage1 = await ok('按阶段筛选题目', 'GET', '/admin/questions?stage=1', { token: adminToken });
  assert('stage=1 只返回上架中的该阶段题', qStage1.every((q) => q.stage === 1 && q.isActive), qStage1);

  // =========================================================================
  section('管理端：商品配置');
  const adminItems = await ok('管理端商品列表 8 个', 'GET', '/admin/items', { token: adminToken });
  assert('8 个道具全部存在（含烟花雨）', adminItems.length === 8 && adminItems.some((i) => i.id === 'fireworks'), adminItems.map((i) => i.id));
  const itemUpd = await ok('修改营养液价格', 'PUT', '/admin/items/nutrient', { token: adminToken, body: { priceCents: 550, dailyLimit: 2 } });
  assert('价格已更新为 550 分', itemUpd.priceCents === 550, itemUpd);
  await ok('恢复营养液价格', 'PUT', '/admin/items/nutrient', { token: adminToken, body: { priceCents: 600 } });
  await fail('修改不存在的道具返回 404', 'PUT', '/admin/items/not_exist', { token: adminToken, body: { priceCents: 1 } }, 404);

  // =========================================================================
  section('绑定与约束');
  await fail('不能和自己绑定', 'POST', '/tree/bind', { token: C, body: { partnerId: 'user_C', treeName: '自恋树' } }, 400);
  await fail('绑定不存在的用户返回 404', 'POST', '/tree/bind', { token: C, body: { partnerId: 'ghost_user', treeName: '幽灵树' } }, 404);
  await fail('树名含违规词返回 400', 'POST', '/tree/bind', { token: C, body: { partnerId: 'user_A', treeName: '代孕小树' } }, 400);
  await fail('树名过短返回 400', 'POST', '/tree/bind', { token: C, body: { partnerId: 'user_A', treeName: '树' } }, 400);
  const bindRes = await ok('user_C 与 user_A 绑定合种', 'POST', '/tree/bind', { token: C, body: { partnerId: 'user_A', treeName: '测试小树' } });
  const tree2 = bindRes.treeId;
  assert('新树 treeId=2', tree2 === 2, bindRes);
  await fail('重复绑定同一对用户返回 409', 'POST', '/tree/bind', { token: C, body: { partnerId: 'user_A', treeName: '又一棵' } }, 409);
  const listC = await ok('user_C 的树列表包含新树', 'GET', '/tree/list', { token: C });
  assert('树列表 active 含 tree2 且伙伴是阿澈', listC.active.length === 1 && listC.active[0].treeId === tree2 && listC.active[0].partnerName === '阿澈', listC);
  await fail('非成员查看树详情返回 403', 'GET', '/tree/info?treeId=1', { token: C }, 403);

  // =========================================================================
  section('树详情与每日次数');
  const infoA0 = await ok('A 获取演示树详情', 'GET', '/tree/info?treeId=1', { token: A });
  assert('初始 exp=120 / Lv.2 发芽', infoA0.tree.exp === 120 && infoA0.stage.level === 2 && infoA0.stage.name === '发芽', infoA0.tree);
  assert('每日次数初始 waterLeft=1 fertilizeLeft=1', infoA0.daily.waterLeft === 1 && infoA0.daily.fertilizeLeft === 1, infoA0.daily);
  assert('初始树洞题为第 2 题', infoA0.activeEvent.type === 'treehole' && infoA0.question && infoA0.question.id === 2, infoA0.question);
  assert('最近日志按时间倒序（最新的树洞信封在前）', infoA0.logs[0].type === 'hole', infoA0.logs.map((l) => l.type));

  // =========================================================================
  section('每日动作：浇水 / 施肥 / 默契暴击（本人连点不暴击）');
  const act1 = await ok('A 浇水 +30（首次不暴击）', 'POST', '/tree/action', { token: A, body: { treeId: 1, type: 'water' } });
  assert('exp 120→150，isCrit=false，waterLeft=0', act1.exp === 150 && act1.isCrit === false && act1.daily.waterLeft === 0, act1);
  await fail('A 今日再次浇水返回 400', 'POST', '/tree/action', { token: A, body: { treeId: 1, type: 'water' } }, 400);
  const act2 = await ok('B 在 2 小时窗口内施肥触发默契暴击 +70', 'POST', '/tree/action', { token: B, body: { treeId: 1, type: 'fertilize' } });
  assert('exp 150→220，isCrit=true，gained=70', act2.exp === 220 && act2.isCrit === true && act2.gained === 70, act2);
  await fail('B 今日再次施肥返回 400', 'POST', '/tree/action', { token: B, body: { treeId: 1, type: 'fertilize' } }, 400);
  const act3 = await ok('A 接着施肥触发暴击（上次操作人是 B）', 'POST', '/tree/action', { token: A, body: { treeId: 1, type: 'fertilize' } });
  assert('exp 220→290，gained=70，isCrit=true', act3.exp === 290 && act3.gained === 70 && act3.isCrit === true, act3);
  const act4 = await ok('B 接着浇水触发暴击 +80', 'POST', '/tree/action', { token: B, body: { treeId: 1, type: 'water' } });
  assert('exp 290→370，gained=80，isCrit=true', act4.exp === 370 && act4.gained === 80 && act4.isCrit === true, act4);
  await fail('B 今日浇水施肥次数均已用完', 'POST', '/tree/action', { token: B, body: { treeId: 1, type: 'water' } }, 400);

  // =========================================================================
  section('树洞问答：盲答、偷看卡、双方解锁');
  await fail('树洞未答完时不允许被暴雨事件覆盖', 'POST', '/tree/event/trigger', { token: adminToken, body: { treeId: 1, eventType: 'rainstorm' } }, 409);
  const ansA = await ok('A 回答树洞第 2 题（第一个作答 +60）', 'POST', '/tree/hole/answer', { token: A, body: { treeId: 1, questionId: 2, choiceIndex: 2 } });
  assert('gained=60，exp 370→430，Lv.3 开花；事件保持 treehole 等 B', ansA.expGained === 60 && ansA.exp === 430 && ansA.level === 3 && ansA.activeEvent === 'treehole' && ansA.bothAnswered === false, ansA);
  await fail('A 重复作答返回 409', 'POST', '/tree/hole/answer', { token: A, body: { treeId: 1, questionId: 2, choiceIndex: 0 } }, 409);
  const infoA1 = await ok('A 刷新详情', 'GET', '/tree/info?treeId=1', { token: A });
  assert('A 看到自己的选项，但看不到未作答的 B 的选项', infoA1.question.myChoiceIndex === 2 && infoA1.question.partnerChoiceIndex === null && infoA1.question.partnerAnswered === false, infoA1.question);
  await fail('B 没有偷看卡时偷看返回 402', 'POST', '/tree/hole/peek', { token: B, body: { treeId: 1, questionId: 2 } }, 402);

  const orderPeek = await ok('B 下单偷看答案卡', 'POST', '/shop/order', { token: B, body: { treeId: 1, itemId: 'peek', channel: 'wx_h5' } });
  assert('订单金额 300 分且返回 mock 支付参数', orderPeek.amountCents === 300 && orderPeek.payParams.mock === true, orderPeek);
  await failLogWrite('shop', () => fail('发货失败返回错误', 'POST', '/pay/mock-notify',
    { token: B, body: { orderNo: orderPeek.orderNo } }, 500));
  {
    const order = await one('SELECT status, paid_at FROM shop_orders WHERE order_no=$1', [orderPeek.orderNo]);
    assert('发货失败后订单仍待支付', order.status === 0 && order.paid_at === null);
    assert('发货失败后未残留库存', !(await one("SELECT 1 FROM user_items WHERE item_id='peek'")));
  }
  const payPeek = await ok('B 模拟支付回调成功', 'POST', '/pay/mock-notify', { token: B, body: { orderNo: orderPeek.orderNo } });
  assert('偷看卡入库（inventory=true，不加成长值）', payPeek.effect.inventory === true && payPeek.effect.expGained === 0, payPeek);
  const payPeekAgain = await ok('重复支付回调幂等（alreadyPaid=true）', 'POST', '/pay/mock-notify', { token: B, body: { orderNo: orderPeek.orderNo } });
  assert('重复回调不重复发奖', payPeekAgain.alreadyPaid === true, payPeekAgain);

  const infoB1 = await ok('B 刷新详情查看库存', 'GET', '/tree/info?treeId=1', { token: B });
  assert('B 背包偷看卡 1 张；A 看不到 B 的库存', infoB1.stock.peek === 1 && infoA1.stock.peek === 0, { b: infoB1.stock, a: infoA1.stock });
  const peekRes = await ok('B 使用偷看卡查看 A 的选项', 'POST', '/tree/hole/peek', { token: B, body: { treeId: 1, questionId: 2 } });
  assert('B 提前看到 A 选择 2，卡已消耗', peekRes.partnerChoiceIndex === 2 && peekRes.waiting === false && peekRes.peekCardsLeft === 0, peekRes);
  await db.query("UPDATE user_items SET quantity=1 WHERE item_id='peek' AND user_id='user_B'");
  await fail('同题重复偷看拒绝扣卡', 'POST', '/tree/hole/peek', { token: B, body: { treeId: 1, questionId: 2 } }, 409);
  assert('重复偷看库存不变', (await one("SELECT quantity FROM user_items WHERE item_id='peek'")).quantity === 1);
  await ok('一方作答后后台修改题目与选项', 'PUT', '/admin/questions/2', { token: adminToken,
    body: { stage: 1, question: '编辑后的题目？', options: ['甲', '乙'] } });
  const stillOpen = await ok('检查答题中的题目', 'GET', '/tree/info?treeId=1', { token: B });
  assert('进行中保持原选项', stillOpen.question.options[2] === infoA0.question.options[2]);
  const ansB = await ok('B 随后作答（第二个作答不再加成长值）', 'POST', '/tree/hole/answer', { token: B, body: { treeId: 1, questionId: 2, choiceIndex: 0 } });
  assert('bothAnswered=true，activeEvent=none，exp 保持 430', ansB.bothAnswered === true && ansB.activeEvent === 'none' && ansB.expGained === 0 && ansB.exp === 430 && ansB.partnerChoiceIndex === 2, ansB);
  const infoA2 = await ok('A 刷新详情', 'GET', '/tree/info?treeId=1', { token: A });
  assert('回顾保留答题时的题目和选项', infoA2.lastQuestion.question === infoA0.question.question &&
    infoA2.lastQuestion.options[2] === infoA0.question.options[2]);
  assert('先答者能回顾双方选择', infoA2.lastQuestion?.myChoiceIndex === 2 && infoA2.lastQuestion?.partnerChoiceIndex === 0);
  const resultB = await ok('后答者刷新树洞结果', 'GET', '/tree/info?treeId=1', { token: B });
  assert('后答者看到正确的双方选择', resultB.lastQuestion?.myChoiceIndex === 0 && resultB.lastQuestion?.partnerChoiceIndex === 2);
  assert('双方答完后事件关闭，题目清空', infoA2.activeEvent.type === 'none' && infoA2.question === null, { ev: infoA2.activeEvent, q: infoA2.question });

  // =========================================================================
  section('突发事件：暴雨 / 化解 / 防雨棚');
  await fail('普通用户不能自行触发奖励事件', 'POST', '/tree/event/trigger',
    { token: A, body: { treeId: 1, eventType: 'caterpillar' } }, 403);
  await fail('普通用户不能走后台触发事件', 'POST', '/admin/trees/1/trigger-event',
    { token: A, body: { eventType: 'caterpillar' } }, 403);
  const rain1 = await ok('触发暴雨事件', 'POST', '/tree/event/trigger', { token: adminToken, body: { treeId: 1, eventType: 'rainstorm' } });
  assert('activeEvent=rainstorm 且无防雨棚自动抵御', rain1.autoResolved === false && rain1.activeEvent === 'rainstorm', rain1);
  await fail('已有事件时再触发返回 409', 'POST', '/tree/event/trigger', { token: adminToken, body: { treeId: 1, eventType: 'caterpillar' } }, 409);
  await fail('化解类型不匹配返回 409', 'POST', '/tree/event/resolve', { token: B, body: { treeId: 1, eventType: 'caterpillar' } }, 409);
  const res1 = await ok('B 化解暴雨 +60', 'POST', '/tree/event/resolve', { token: B, body: { treeId: 1, eventType: 'rainstorm' } });
  assert('exp 430→490，activeEvent=none', res1.exp === 490 && res1.gained === 60 && res1.activeEvent === 'none', res1);

  // =========================================================================
  section('商城：营养液限购、特效、防雨棚、回溯露、话题锦囊、定制树牌');
  const oNut1 = await ok('A 下单营养液（600 分）', 'POST', '/shop/order', { token: A, body: { treeId: 1, itemId: 'nutrient', channel: 'wx_h5' } });
  assert('价格取自服务端 600 分', oNut1.amountCents === 600, oNut1);
  await db.query("UPDATE shop_orders SET created_at=now()-interval '2 days' WHERE order_no=$1", [oNut1.orderNo]);
  await ok('下单后后台修改商品', 'PUT', '/admin/items/nutrient', { token: adminToken,
    body: { name: '调整后的营养液', expBonus: 1, category: 'inventory', priceCents: 999 } });
  const pNut1 = await ok('营养液支付回调', 'POST', '/pay/mock-notify', { token: A, body: { orderNo: oNut1.orderNo } });
  assert('成长值 +150 → 640', pNut1.effect.expGained === 150 && pNut1.effect.exp === 640, pNut1.effect);
  assert('订单按原始分类发货', pNut1.effect.inventory === false);
  const orderData = await one('SELECT item_snapshot, amount_cents FROM shop_orders WHERE order_no=$1', [oNut1.orderNo]);
  assert('订单保留原商品名称及价格', orderData.item_snapshot.name === '超级营养液' && orderData.amount_cents === 600);
  await ok('恢复商品配置', 'PUT', '/admin/items/nutrient', { token: adminToken,
    body: { name: '超级营养液', expBonus: 150, category: 'growth', priceCents: 600 } });
  const pNut1Again = await ok('营养液订单重复回调幂等', 'POST', '/pay/mock-notify', { token: A, body: { orderNo: oNut1.orderNo } });
  assert('幂等不重复加成长值', pNut1Again.alreadyPaid === true, pNut1Again);
  await fail('他人回调 A 的订单返回 403', 'POST', '/pay/mock-notify', { token: B, body: { orderNo: oNut1.orderNo } }, 403);
  const oNut2 = await ok('A 第二次下单营养液', 'POST', '/shop/order', { token: A, body: { treeId: 1, itemId: 'nutrient', channel: 'wx_h5' } });
  const pNut2 = await ok('第二瓶营养液支付回调', 'POST', '/pay/mock-notify', { token: A, body: { orderNo: oNut2.orderNo } });
  assert('exp 640→790', pNut2.effect.exp === 790, pNut2.effect);
  await fail('A 第三次下单营养液触发每日限购 429', 'POST', '/shop/order', { token: A, body: { treeId: 1, itemId: 'nutrient', channel: 'wx_h5' } }, 429);
  const shopItemsA = await ok('A 获取商城列表', 'GET', '/shop/items', { token: A });
  const nutrientRow = shopItemsA.find((i) => i.id === 'nutrient');
  assert('营养液今日已购 2 次，剩余 0', nutrientRow.todayBought === 2 && nutrientRow.remaining === 0, nutrientRow);
  assert('商城列表共 8 个在售道具', shopItemsA.length === 8, shopItemsA.length);
  await fail('下单不存在的道具返回 404', 'POST', '/shop/order', { token: A, body: { treeId: 1, itemId: 'nope' } }, 404);

  const oSakura = await ok('A 下单樱花雨', 'POST', '/shop/order', { token: A, body: { treeId: 1, itemId: 'sakura' } });
  const pSakura = await ok('樱花雨支付回调', 'POST', '/pay/mock-notify', { token: A, body: { orderNo: oSakura.orderNo } });
  assert('樱花雨 +50 成长值 → 840，Lv.3', pSakura.effect.exp === 840 && pSakura.effect.level === 3, pSakura.effect);
  const infoB2 = await ok('B 刷新详情应看到樱花雨特效', 'GET', '/tree/info?treeId=1', { token: B });
  assert('effects 含 sakura 且来自 A', infoB2.effects.some((e) => e.itemId === 'sakura' && e.fromId === 'user_A'), infoB2.effects);

  const oUmb = await ok('A 下单防雨棚', 'POST', '/shop/order', { token: A, body: { treeId: 1, itemId: 'umbrella' } });
  await ok('防雨棚支付回调', 'POST', '/pay/mock-notify', { token: A, body: { orderNo: oUmb.orderNo } });
  const rain2 = await ok('再次触发暴雨：防雨棚自动抵御', 'POST', '/tree/event/trigger', { token: adminToken, body: { treeId: 1, eventType: 'rainstorm' } });
  assert('autoResolved=true 且不进入待处理事件', rain2.autoResolved === true && rain2.activeEvent === 'none', rain2);
  const infoA3 = await ok('A 刷新详情确认雨棚已消耗', 'GET', '/tree/info?treeId=1', { token: A });
  assert('树共享防雨棚库存归 0', infoA3.stock.umbrella === 0, infoA3.stock);

  // 回溯露：A 今日已浇水、施肥各 1 次
  const oRewind = await ok('A 下单时光回溯露', 'POST', '/shop/order', { token: A, body: { treeId: 1, itemId: 'rewind' } });
  await ok('回溯露支付回调', 'POST', '/pay/mock-notify', { token: A, body: { orderNo: oRewind.orderNo } });
  const rw = await ok('A 使用时光回溯露恢复今日次数', 'POST', '/tree/rewind', { token: A, body: { treeId: 1 } });
  assert('浇水 / 施肥次数恢复为 1', rw.waterLeft === 1 && rw.fertilizeLeft === 1, rw);
  await fail('没有回溯露时再次使用返回 402', 'POST', '/tree/rewind', { token: A, body: { treeId: 1 } }, 402);
  const act5 = await ok('A 回溯后再次浇水成功', 'POST', '/tree/action', { token: A, body: { treeId: 1, type: 'water' } });
  assert('上次操作人是 B → 暴击 +80，exp 840→920', act5.exp === 920 && act5.isCrit === true && act5.gained === 80, act5);
  await fail('A 今日浇水次数再次用完', 'POST', '/tree/action', { token: A, body: { treeId: 1, type: 'water' } }, 400);

  // 话题锦囊：触发树洞新题 → 换题 → 作答
  const oTopic = await ok('A 下单话题锦囊', 'POST', '/shop/order', { token: A, body: { treeId: 1, itemId: 'topic' } });
  await ok('话题锦囊支付回调', 'POST', '/pay/mock-notify', { token: A, body: { orderNo: oTopic.orderNo } });
  const newHole = await ok('触发新的树洞问答', 'POST', '/tree/event/trigger', { token: adminToken, body: { treeId: 1, eventType: 'treehole' } });
  assert('新树洞题为未答过的第 1 题', newHole.activeEvent === 'treehole' && newHole.questionId === 1, newHole);
  const skip = await ok('A 使用话题锦囊换题', 'POST', '/tree/hole/skip', { token: A, body: { treeId: 1, questionId: 1 } });
  assert('换到第 3 题且锦囊归 0', skip.questionId === 3 && skip.topicLeft === 0, skip);
  await db.query("UPDATE user_items SET quantity=1 WHERE user_id='user_A' AND item_id='topic'");
  await fail('旧题请求不能再次消耗锦囊', 'POST', '/tree/hole/skip', { token: A, body: { treeId: 1, questionId: 1 } }, 409);
  const ansA2 = await ok('A 回答第 3 题（+60）', 'POST', '/tree/hole/answer', { token: A, body: { treeId: 1, questionId: 3, choiceIndex: 1 } });
  assert('exp 920→980，等待 B 作答', ansA2.exp === 980 && ansA2.expGained === 60 && ansA2.activeEvent === 'treehole', ansA2);
  await fail('先答者不能换题', 'POST', '/tree/hole/skip', { token: A, body: { treeId: 1, questionId: 3 } }, 409);
  await fail('另一方不能覆盖已答的问题', 'POST', '/tree/hole/skip', { token: B, body: { treeId: 1, questionId: 3 } }, 409);
  assert('已作答后换题失败不扣锦囊', (await one("SELECT quantity FROM user_items WHERE user_id='user_A' AND item_id='topic'")).quantity === 1);
  const ansB2 = await ok('B 也回答第 3 题', 'POST', '/tree/hole/answer', { token: B, body: { treeId: 1, questionId: 3, choiceIndex: 0 } });
  assert('B 看到 A 选择 1，双方答完事件关闭', ansB2.partnerChoiceIndex === 1 && ansB2.bothAnswered === true && ansB2.activeEvent === 'none', ansB2);

  // 定制树牌
  const oPlate = await ok('A 下单定制树牌', 'POST', '/shop/order', { token: A, body: { treeId: 1, itemId: 'plate' } });
  await ok('树牌支付回调', 'POST', '/pay/mock-notify', { token: A, body: { orderNo: oPlate.orderNo } });
  await fail('用违规词改名返回 400（不扣树牌）', 'POST', '/tree/rename', { token: A, body: { treeId: 1, treeName: '代孕小屋' } }, 400);
  const renamed = await ok('A 使用树牌为小树改名', 'POST', '/tree/rename', { token: A, body: { treeId: 1, treeName: '星河小屋' } });
  assert('树名更新为 星河小屋，树牌归 0', renamed.treeName === '星河小屋' && renamed.plateLeft === 0, renamed);
  await fail('没有树牌再次改名返回 402', 'POST', '/tree/rename', { token: A, body: { treeId: 1, treeName: '第二名字' } }, 402);

  // =========================================================================
  section('管理端：订单、补发、看板、树管理');
  const ordersA = await ok('按用户查询订单', 'GET', '/admin/orders?buyerId=user_A&pageSize=50', { token: adminToken });
  assert('A 的已支付订单数为 7', ordersA.total === 7, { total: ordersA.total, list: ordersA.list.map((o) => o.orderNo) });
  const giftOrders0 = await ok('按渠道查询 admin_gift 订单（应为 0）', 'GET', '/admin/orders?channel=admin_gift', { token: adminToken });
  assert('尚无补发订单', giftOrders0.total === 0, giftOrders0.total);
  await fail('补发未指定道具与成长值返回 400', 'POST', '/admin/orders/compensate', { token: adminToken, body: { treeId: 1 } }, 400);
  await fail('补发给非合种人返回 400', 'POST', '/admin/orders/compensate', { token: adminToken, body: { treeId: 1, buyerId: 'user_C', itemId: 'peek' } }, 400);
  const compensation = { treeId: 1, buyerId: 'user_B', itemId: 'fireworks', exp: 10 };
  await failLogWrite('shop', () => fail('组合补发最后一步失败时全部回滚', 'POST', '/admin/orders/compensate',
    { token: adminToken, body: compensation }, 500));
  assert('失败补发没有残留订单', !(await one("SELECT 1 FROM shop_orders WHERE pay_channel='admin_gift'")));
  const comp = await ok('补发 B 烟花雨 + 10 成长值', 'POST', '/admin/orders/compensate', { token: adminToken, body: { treeId: 1, buyerId: 'user_B', itemId: 'fireworks', exp: 10, reason: '客诉测试补发' } });
  assert('补发订单号 ADM 前缀，烟花雨 +50 后 exp 980→1030，再 +10 → 1040', comp.gift.orderNo.startsWith('ADM') && comp.gift.expGained === 50 && comp.exp.exp === 1040, comp);
  const giftOrders1 = await ok('补发后出现 admin_gift 订单', 'GET', '/admin/orders?channel=admin_gift', { token: adminToken });
  assert('补发订单含备注与 admin_gift 渠道', giftOrders1.total === 1 && giftOrders1.list[0].remark === '客诉测试补发', giftOrders1.list[0]);

  const ov = await ok('获取数据看板', 'GET', '/admin/stats/overview', { token: adminToken });
  assert('今日新增绑定 ≥ 1', ov.cards.todayBinds >= 1, ov.cards);
  assert('累计营收 7800 分（不含补发单）', ov.cards.revenueCents === 7800, ov.cards.revenueCents);
  assert('ARPPU = 39 元（2 位付费用户）', ov.cards.arppu === 39 && ov.cards.paidBuyers === 2, { arppu: ov.cards.arppu, buyers: ov.cards.paidBuyers });
  assert('道具销量排行含营养液 2 单', ov.itemsRanking.some((r) => r.itemId === 'nutrient' && r.count === 2), ov.itemsRanking);
  assert('7 日趋势长度为 7', ov.dailyTrend.length === 7, ov.dailyTrend.length);
  assert('今日活跃操作数 > 0', ov.cards.todayActions > 0, ov.cards.todayActions);

  const treeSearch = await ok('按关键词搜索树', 'GET', '/admin/trees?keyword=' + encodeURIComponent('星河'), { token: adminToken });
  assert('搜到改名为 星河小屋 的树 #1', treeSearch.list.length === 1 && treeSearch.list[0].id === 1 && treeSearch.list[0].treeName === '星河小屋', treeSearch.list);
  await fail('触发事件类型非法返回 400', 'POST', '/admin/trees/1/trigger-event', { token: adminToken, body: { eventType: 'meteor' } }, 400);
  const admEv = await ok('管理端给树 #2 触发毛毛虫事件', 'POST', `/admin/trees/${tree2}/trigger-event`, { token: adminToken, body: { eventType: 'caterpillar' } });
  assert('树 #2 activeEvent=caterpillar', admEv.activeEvent === 'caterpillar' && admEv.autoResolved === false, admEv);

  // =========================================================================
  section('第二棵树：C 与 A 的互动、移栽与回忆温室');
  const infoC0 = await ok('C 查看树 #2 详情', 'GET', `/tree/info?treeId=${tree2}`, { token: C });
  assert('新树 exp=0 / Lv.1 / 双方均未操作', infoC0.tree.exp === 0 && infoC0.stage.level === 1 && infoC0.daily.waterLeft === 1, infoC0.tree);
  await failLogWrite('action', () => fail('浇水写入中断', 'POST', '/tree/action', { token: C, body: { treeId: tree2, type: 'water' } }, 500));
  const cWater = await ok('C 首次浇水 +30（不暴击）', 'POST', '/tree/action', { token: C, body: { treeId: tree2, type: 'water' } });
  assert('exp 0→30，isCrit=false', cWater.exp === 30 && cWater.isCrit === false, cWater);
  await fail('C 今日重复浇水返回 400', 'POST', '/tree/action', { token: C, body: { treeId: tree2, type: 'water' } }, 400);
  const aFert = await ok('A 给树 #2 施肥：触发暴击并升级', 'POST', '/tree/action', { token: A, body: { treeId: tree2, type: 'fertilize' } });
  assert('exp 30→100，gained=70，leveledUp=true → Lv.2', aFert.exp === 100 && aFert.gained === 70 && aFert.leveledUp === true && aFert.level === 2, aFert);
  const cResolve = await ok('C 化解管理端触发的毛毛虫 +60', 'POST', '/tree/event/resolve', { token: C, body: { treeId: tree2, eventType: 'caterpillar' } });
  assert('exp 100→160', cResolve.exp === 160 && cResolve.gained === 60, cResolve);

  // 树 #2 触发树洞：未答过 → 题 1
  const hole2 = await ok('树 #2 触发树洞问答', 'POST', '/tree/event/trigger', { token: adminToken, body: { treeId: tree2, eventType: 'treehole' } });
  assert('题目为未答过的第 1 题', hole2.questionId === 1, hole2);

  const answers = await Promise.all([A, C].map((token, choiceIndex) => api('POST', '/tree/hole/answer',
    { token, body: { treeId: tree2, questionId: hole2.questionId, choiceIndex } })));
  assert('同时答题只奖励一次', answers.every(r => r.json.code === 0) &&
    answers.reduce((sum, r) => sum + r.json.data.expGained, 0) === 60);
  const pending = await ok('移栽前下单', 'POST', '/shop/order', { token: C, body: { treeId: tree2, itemId: 'nutrient' } });
  const tr = await ok('C 和平解绑：移栽树 #2 到回忆温室', 'POST', '/tree/transplant', { token: C, body: { treeId: tree2 } });
  assert('status 置为 3', tr.status === 3, tr);
  await fail('移栽后待支付订单已取消', 'POST', '/pay/mock-notify', { token: C, body: { orderNo: pending.orderNo } }, 409);
  await fail('移栽后禁止补发', 'POST', '/admin/orders/compensate', { token: adminToken, body: { treeId: tree2, exp: 10 } }, 409);
  await fail('已移栽的树无法操作', 'POST', '/tree/action', { token: C, body: { treeId: tree2, type: 'fertilize' } }, 400);
  await fail('已移栽的树无法再次移栽', 'POST', '/tree/transplant', { token: A, body: { treeId: tree2 } }, 409);
  const ghC = await ok('C 查看回忆温室', 'GET', '/tree/greenhouse', { token: C });
  assert('温室包含树 #2 且有移栽日志', ghC.length === 1 && ghC[0].treeId === tree2 && ghC[0].lastLog?.text.includes('移栽'), ghC);
  const ghA = await ok('A 查看回忆温室', 'GET', '/tree/greenhouse', { token: A });
  assert('A 的温室同样包含树 #2', ghA.some((g) => g.treeId === tree2), ghA);
  const listC2 = await ok('C 的活跃树列表已空', 'GET', '/tree/list', { token: C });
  assert('active 为空，温室数量 1', listC2.active.length === 0 && listC2.greenhouseCount === 1, listC2);

  const concurrent = await ok('创建并发回调测试订单', 'POST', '/shop/order', { token: A, body: { treeId: 1, itemId: 'peek' } });
  const callbacks = await Promise.all([1, 2].map(() => api('POST', '/pay/mock-notify', { token: A, body: { orderNo: concurrent.orderNo } })));
  assert('并发回调只发货一次', callbacks.every(r => r.json.code === 0) &&
    callbacks.filter(r => r.json.data.alreadyPaid).length === 1 &&
    (await one("SELECT quantity FROM user_items WHERE user_id='user_A' AND item_id='peek'")).quantity === 1);
  const logs1 = await ok('获取树 #1 最近日志', 'GET', '/tree/logs?treeId=1&limit=100', { token: A });
  assert('日志数量大于 15 条', Array.isArray(logs1) && logs1.length > 15, Array.isArray(logs1) ? logs1.length : logs1);
  const logsDenied = await api('GET', '/tree/logs?treeId=1', { token: C });
  assert('非成员读取树日志返回 403', logsDenied.status === 403, logsDenied.status);
  await fail('非法 treeId 返回 400', 'GET', '/tree/info?treeId=abc', { token: A }, 400);

  // =========================================================================
  section('个人小树：创建、单人限制、与 TA 结合合并');
  const loginD = await ok('用户 user_D 登录', 'POST', '/auth/login', { body: { userId: 'user_D', nickname: '小北' } });
  const loginE = await ok('用户 user_E 登录', 'POST', '/auth/login', { body: { userId: 'user_E', nickname: '小南' } });
  const loginF = await ok('用户 user_F 登录', 'POST', '/auth/login', { body: { userId: 'user_F', nickname: '小西' } });
  const loginG = await ok('用户 user_G 登录', 'POST', '/auth/login', { body: { userId: 'user_G', nickname: '小东' } });
  const D = loginD.token;
  const E = loginE.token;
  const F = loginF.token;
  const G = loginG.token;

  await fail('个人树名过短返回 400', 'POST', '/tree/create', { token: D, body: { treeName: '树' } }, 400);
  await fail('个人树名含违规词返回 400', 'POST', '/tree/create', { token: D, body: { treeName: '代孕小树' } }, 400);
  const dTree = await ok('user_D 创建自己的个人小树', 'POST', '/tree/create', { token: D, body: { treeName: '小北的树' } });
  assert('个人树返回 mode=solo / exp=0', dTree.mode === 'solo' && dTree.exp === 0 && !!dTree.treeId, dTree);
  const treeD = dTree.treeId;
  await fail('同一用户重复创建个人树返回 409', 'POST', '/tree/create', { token: D, body: { treeName: '第二棵' } }, 409);
  const treeE = (await ok('user_E 创建自己的个人小树', 'POST', '/tree/create', { token: E, body: { treeName: '小南的树' } })).treeId;
  const fTree = (await ok('user_F 创建自己的个人小树', 'POST', '/tree/create', { token: F, body: { treeName: '小西的树' } })).treeId;

  const infoD0 = await ok('D 查看个人小树详情', 'GET', `/tree/info?treeId=${treeD}`, { token: D });
  assert('个人树 mode=solo、partner=null、第 1 天', infoD0.tree.mode === 'solo' && infoD0.tree.partner === null && infoD0.tree.days === 1, infoD0.tree);
  assert('个人树每日次数满格', infoD0.daily.waterLeft === 1 && infoD0.daily.fertilizeLeft === 1, infoD0.daily);
  const listD0 = await ok('D 的树列表含个人树', 'GET', '/tree/list', { token: D });
  assert('列表项标记 mode=solo 且 partnerName 为空', listD0.active.length === 1 && listD0.active[0].mode === 'solo' && listD0.active[0].partnerName === '', listD0.active);
  await fail('非本人操作他人个人树返回 403', 'POST', '/tree/action', { token: E, body: { treeId: treeD, type: 'water' } }, 403);

  const dWater = await ok('D 给个人小树浇水 +30（不暴击）', 'POST', '/tree/action', { token: D, body: { treeId: treeD, type: 'water' } });
  assert('exp 0→30，仍为 Lv.1 种子，isCrit=false，comboExpireAt=null', dWater.exp === 30 && dWater.isCrit === false && dWater.comboExpireAt === null && dWater.level === 1 && dWater.levelName === '种子', dWater);
  const dFert = await ok('D 给个人小树施肥 +20（仍不暴击）', 'POST', '/tree/action', { token: D, body: { treeId: treeD, type: 'fertilize' } });
  assert('exp 30→50，没产生默契窗口，且当日即发芽（leveledUp → Lv.2 发芽）', dFert.exp === 50 && dFert.isCrit === false && dFert.comboExpireAt === null && dFert.leveledUp === true && dFert.level === 2 && dFert.levelName === '发芽', dFert);
  const infoDSeed = await ok('D 当日再看个人树已进入 Lv.2 发芽', 'GET', `/tree/info?treeId=${treeD}`, { token: D });
  assert('种子到发芽当天完成：stage=Lv.2 发芽，进度 0%', infoDSeed.stage.level === 2 && infoDSeed.stage.name === '发芽' && infoDSeed.stage.progress === 0, infoDSeed.stage);
  await fail('D 今日次数已用完', 'POST', '/tree/action', { token: D, body: { treeId: treeD, type: 'water' } }, 400);

  await fail('管理端给个人树触发树洞问答返回 400', 'POST', `/admin/trees/${treeD}/trigger-event`, { token: adminToken, body: { eventType: 'treehole' } }, 400);
  const dCater = await ok('管理端给个人树触发毛毛虫', 'POST', `/admin/trees/${treeD}/trigger-event`, { token: adminToken, body: { eventType: 'caterpillar' } });
  assert('个人树可正常进入毛毛虫事件', dCater.activeEvent === 'caterpillar', dCater);
  const dResolve = await ok('D 独自赶走毛毛虫 +60，升到 Lv.2', 'POST', '/tree/event/resolve', { token: D, body: { treeId: treeD, eventType: 'caterpillar' } });
  assert('exp 50→110，level 2', dResolve.exp === 110 && dResolve.level === 2, dResolve);

  const orderE = await ok('E 为个人树下单营养液', 'POST', '/shop/order', { token: E, body: { treeId: treeE, itemId: 'nutrient', channel: 'wx_h5' } });
  await ok('E 支付营养液', 'POST', '/pay/mock-notify', { token: E, body: { orderNo: orderE.orderNo } });
  const orderD = await ok('D 为个人树下单偷看卡', 'POST', '/shop/order', { token: D, body: { treeId: treeD, itemId: 'peek', channel: 'wx_h5' } });
  await ok('D 支付偷看卡', 'POST', '/pay/mock-notify', { token: D, body: { orderNo: orderD.orderNo } });
  const orderEUmb = await ok('E 为个人树下单防雨棚', 'POST', '/shop/order', { token: E, body: { treeId: treeE, itemId: 'umbrella' } });
  await ok('E 支付防雨棚', 'POST', '/pay/mock-notify', { token: E, body: { orderNo: orderEUmb.orderNo } });
  const infoE0 = await ok('E 查看合并前的个人树', 'GET', `/tree/info?treeId=${treeE}`, { token: E });
  assert('E 个人树 exp=150，防雨棚 1', infoE0.tree.exp === 150 && infoE0.stock.umbrella === 1, { exp: infoE0.tree.exp, stock: infoE0.stock });

  // 双方都有个人树 → 合并：成长值相加、道具/日志/订单并入、原树删除
  const merged = await ok('D 与 E 结合：两棵个人小树合并', 'POST', '/tree/bind', { token: D, body: { partnerId: 'user_E' } });
  assert(
    '合并结果：merged=true，保留发起方树，成长值 110+150=260，Lv.2',
    merged.merged === true && merged.treeId === treeD && merged.treeName === '小北的树' && merged.exp === 260 && merged.level === 2 && merged.fromExp === 110 && merged.partnerExp === 150,
    merged
  );
  const infoD1 = await ok('合并后 D 查看合种树', 'GET', `/tree/info?treeId=${treeD}`, { token: D });
  assert('树变为 couple，伙伴是 小南，exp 260', infoD1.tree.mode === 'couple' && infoD1.tree.partner?.nickname === '小南' && infoD1.tree.exp === 260 && infoD1.tree.level === 2, infoD1.tree);
  assert('D 的偷看卡保留，并共享 E 的防雨棚', infoD1.stock.peek === 1 && infoD1.stock.umbrella === 1, infoD1.stock);
  assert('D 当日已用的每日次数带入合并树', infoD1.daily.waterLeft === 0 && infoD1.daily.fertilizeLeft === 0, infoD1.daily);
  assert('日志并入并新增合并记录（110 + 150 = 260）', infoD1.logs.some((l) => l.type === 'merge' && l.text.includes('合二为一') && l.text.includes('110 + 150 = 260')), infoD1.logs.slice(0, 6));
  const infoE1 = await ok('合并后 E 查看同一棵合种树', 'GET', `/tree/info?treeId=${treeD}`, { token: E });
  assert('E 视角：伙伴 小北，exp 260，共享防雨棚、无偷看卡', infoE1.tree.partner?.nickname === '小北' && infoE1.tree.exp === 260 && infoE1.stock.peek === 0 && infoE1.stock.umbrella === 1, { tree: infoE1.tree, stock: infoE1.stock });
  await fail('E 原来的个人树已被合并删除', 'GET', `/tree/info?treeId=${treeE}`, { token: E }, 404);
  const listE1 = await ok('E 的树列表只剩合并后的合种树', 'GET', '/tree/list', { token: E });
  assert('E 仅有 1 棵 couple 树且指向合并树', listE1.active.length === 1 && listE1.active[0].treeId === treeD && listE1.active[0].mode === 'couple', listE1.active);
  const eAction = await ok('E 在合并后的树上首次浇水（不暴击，重新开启默契窗口）', 'POST', '/tree/action', { token: E, body: { treeId: treeD, type: 'water' } });
  assert('E 浇水 +30 → exp 290，并开启默契窗口', eAction.exp === 290 && eAction.isCrit === false && eAction.gained === 30 && !!eAction.comboExpireAt, eAction);
  await fail('D 今日施肥次数已随个人树带入合并树，无法再次施肥', 'POST', '/tree/action', { token: D, body: { treeId: treeD, type: 'fertilize' } }, 400);

  const eOrders = await ok('管理端查询 E 的订单', 'GET', '/admin/orders?buyerId=user_E&pageSize=20', { token: adminToken });
  assert('E 的 2 笔订单 treeId 已迁移到合并树', eOrders.total === 2 && eOrders.list.every((o) => o.treeId === treeD), eOrders.list.map((o) => ({ no: o.orderNo, treeId: o.treeId })));

  // 情况 2：只有一方有个人小树 → 直接成为两人的合种树
  const fWater = await ok('F 给个人小树浇水 +30', 'POST', '/tree/action', { token: F, body: { treeId: fTree, type: 'water' } });
  assert('F 个人树 exp=30', fWater.exp === 30, fWater);
  const single = await ok('没有树的 G 与 F 结合：直接共用 F 的个人树', 'POST', '/tree/bind', { token: G, body: { partnerId: 'user_F' } });
  assert('merged=true，复用 F 的个人树，exp 保留 30', single.merged === true && single.treeId === fTree && single.exp === 30 && single.treeName === '小西的树' && single.partnerExp === 0, single);
  const infoG = await ok('G 查看结合后的合种树', 'GET', `/tree/info?treeId=${fTree}`, { token: G });
  assert('G 视角：couple、伙伴 小西、exp 30', infoG.tree.mode === 'couple' && infoG.tree.partner?.nickname === '小西' && infoG.tree.exp === 30, infoG.tree);
  const listF = await ok('F 的树列表：个人树已转为合种树', 'GET', '/tree/list', { token: F });
  assert('F 列表 1 棵 couple 树，伙伴 小东', listF.active.length === 1 && listF.active[0].treeId === fTree && listF.active[0].mode === 'couple' && listF.active[0].partnerName === '小东', listF.active);
  await fail('G 与 F 重复结合返回 409', 'POST', '/tree/bind', { token: G, body: { partnerId: 'user_F' } }, 409);

  const gSolo = await ok('G 在 1 棵合种树之外再创建个人小树', 'POST', '/tree/create', { token: G, body: { treeName: '小东的树' } });
  assert('G 个人树创建成功（活跃树达 2 棵上限）', gSolo.mode === 'solo' && !!gSolo.treeId, gSolo);
  await fail('G 已有个人树后再建返回 409', 'POST', '/tree/create', { token: G, body: { treeName: '第三棵' } }, 409);

  // 可选 treeName：只有一方有树时传入名字作为改名
  const hLogin = await ok('用户 user_H 登录', 'POST', '/auth/login', { body: { userId: 'user_H', nickname: '小北北' } });
  const H = hLogin.token;
  const renamedMerge = await ok('H 与已有个人树的 G 结合并携带新树名', 'POST', '/tree/bind', { token: H, body: { partnerId: 'user_G', treeName: '小东和小北' } });
  // G 已有一棵合种树（上限 2）且个人树存在 → 结合不新增名额，允许；使用 G 的个人树并改名
  assert('结合后保留 G 的个人树并按传入名字改名', renamedMerge.merged === true && renamedMerge.treeName === '小东和小北' && renamedMerge.exp === 0, renamedMerge);

  // =========================================================================
  section('在线积分：心跳按在线时长累计，可抵扣额外浇水 / 施肥');
  const pLogin = await ok('用户 user_P 登录', 'POST', '/auth/login', { body: { userId: 'user_P', nickname: '小积' } });
  const P = pLogin.token;

  const pPoints0 = await ok('P 查询积分', 'GET', '/tree/points', { token: P });
  assert('初始积分 0，今日已得 0，日上限 40，在线 1/分、离线 0.1/分，每日首登奖励 10（未领），浇水 10 / 施肥 6', pPoints0.balance === 0 && pPoints0.todayEarned === 0 && pPoints0.dailyCap === 40 && pPoints0.ratePerMinute === 1 && pPoints0.offlineRate === 0.1 && pPoints0.dailyBonus === 10 && pPoints0.bonusClaimedToday === false && pPoints0.costs.water === 10 && pPoints0.costs.fertilize === 6, pPoints0);

  const hb0 = await ok('首次心跳：建立基线 + 发放每日首登奖励', 'POST', '/tree/points/heartbeat', { token: P });
  assert('首次进入：在线积分 gained=0，首登奖励 bonusGranted=10，余额 10，今日在线已得仍为 0，已领标记置真', hb0.gained === 0 && hb0.bonusGranted === 10 && hb0.balance === 10 && hb0.todayEarned === 0 && hb0.bonusClaimedToday === true, hb0);

  await db.query("UPDATE users SET points_heartbeat_at = now() - interval '30 seconds' WHERE id = 'user_P'");
  const hb1 = await ok('在线 30 秒后心跳', 'POST', '/tree/points/heartbeat', { token: P });
  assert('在线不足 1 分钟不计分，进度 300/600，距下 1 分还需在线 30 秒；当日首登奖励不重复发', hb1.gained === 0 && hb1.bonusGranted === 0 && hb1.balance === 10 && hb1.offline === false && hb1.nextPointInSeconds === 30, hb1);

  await db.query("UPDATE users SET points_heartbeat_at = now() - interval '35 seconds' WHERE id = 'user_P'");
  const hb2 = await ok('再在线 35 秒心跳（累计 65 秒）', 'POST', '/tree/points/heartbeat', { token: P });
  assert('在线累计满 60 秒 → +1 积分，余额 11，在线今日已得 1，结余 50 单位（还需在线 55 秒）', hb2.gained === 1 && hb2.bonusGranted === 0 && hb2.balance === 11 && hb2.todayEarned === 1 && hb2.offline === false && hb2.nextPointInSeconds === 55, hb2);

  const hbBurst = await ok('紧接着立刻再发心跳（刷接口）', 'POST', '/tree/points/heartbeat', { token: P });
  assert('间隔不足 5 秒不计分，首登奖励也不重复发', hbBurst.gained === 0 && hbBurst.bonusGranted === 0 && hbBurst.balance === 11, hbBurst);

  // 离线收益：速度是线上的 0.1 倍（离线 10 分钟 = 1 积分，在线 1 分钟即 = 1 积分）
  await db.query("UPDATE users SET points_heartbeat_at = now() - interval '10 minutes' WHERE id = 'user_P'");
  const hbOffline = await ok('离线 10 分钟后回来心跳', 'POST', '/tree/points/heartbeat', { token: P });
  assert('按离线速率结算（offline=true）：10 分钟 +1 积分，余额 12', hbOffline.gained === 1 && hbOffline.offline === true && hbOffline.balance === 12 && hbOffline.todayEarned === 2 && hbOffline.nextPointInSeconds === 55, hbOffline);

  await db.query("UPDATE users SET points_progress = 0, points_heartbeat_at = now() - interval '5 minutes' WHERE id = 'user_P'");
  const hbOffHalf = await ok('离线 5 分钟（进度归零后）', 'POST', '/tree/points/heartbeat', { token: P });
  assert('离线 5 分钟 = 300 单位不足 1 分：gained=0，已知在线 30 秒可得下 1 分', hbOffHalf.gained === 0 && hbOffHalf.offline === true && hbOffHalf.balance === 12 && hbOffHalf.nextPointInSeconds === 30, hbOffHalf);
  await db.query("UPDATE users SET points_heartbeat_at = now() - interval '5 minutes' WHERE id = 'user_P'");
  const hbOffFull = await ok('再离线 5 分钟（累计 10 分钟）', 'POST', '/tree/points/heartbeat', { token: P });
  assert('离线 10 分钟才满 1 积分（在线 1 分钟即满）→ 0.1 倍，余额 13', hbOffFull.gained === 1 && hbOffFull.offline === true && hbOffFull.balance === 13 && hbOffFull.todayEarned === 3, hbOffFull);

  // 离线也受每日 40 积分上限约束：今日已得 39 分时，离线 20 分钟（原始 2 分）只补 1 分
  await db.query("UPDATE users SET points_today = 39, points_progress = 0, points_heartbeat_at = now() - interval '20 minutes' WHERE id = 'user_P'");
  const hbCap1 = await ok('今日已得 39 分，离线 20 分钟（原始 2 分）', 'POST', '/tree/points/heartbeat', { token: P });
  assert('只补到日上限 40 分：+1 → 今日 40，余额 14，capped=true', hbCap1.gained === 1 && hbCap1.todayEarned === 40 && hbCap1.balance === 14 && hbCap1.capped === true, hbCap1);

  await db.query("UPDATE users SET points_heartbeat_at = now() - interval '10 minutes' WHERE id = 'user_P'");
  const hbCap2 = await ok('达上限后继续离线再心跳', 'POST', '/tree/points/heartbeat', { token: P });
  assert('已达日上限不再累计：gained=0, capped=true，余额 14', hbCap2.gained === 0 && hbCap2.balance === 14 && hbCap2.todayEarned === 40 && hbCap2.capped === true, hbCap2);

  // 每日首登奖励独立于每日 40 积分上限：跨天后即使今日在线/离线已满，仍会额外发放
  const prevDay = (() => { const d = new Date(); d.setDate(d.getDate() - 1); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; })();
  await db.query("UPDATE users SET points_bonus_date = $1, points_heartbeat_at = now() - interval '30 seconds' WHERE id = 'user_P'", [prevDay]);
  const hbBonusAgain = await ok('把首登领取日期改为昨天后再心跳（模拟新的一天首次进入）', 'POST', '/tree/points/heartbeat', { token: P });
  assert('每日首登奖励重新发放 +10（不占每日上限）：今日在线已得仍 40，余额 14→24', hbBonusAgain.bonusGranted === 10 && hbBonusAgain.todayEarned === 40 && hbBonusAgain.balance === 24 && hbBonusAgain.capped === true && hbBonusAgain.bonusClaimedToday === true, hbBonusAgain);

  const pTree = await ok('P 创建个人小树', 'POST', '/tree/create', { token: P, body: { treeName: '积分小树' } });
  const pTreeId = pTree.treeId;
  const pHbInfo = await ok('P 查看树详情带上积分信息', 'GET', `/tree/info?treeId=${pTreeId}`, { token: P });
  assert('info.points：余额 24，今日 40/40，首登奖励 10 已领，在线 1 / 离线 0.1，浇水 10 / 施肥 6', pHbInfo.points.balance === 24 && pHbInfo.points.todayEarned === 40 && pHbInfo.points.todayEarned === pHbInfo.points.dailyCap && pHbInfo.points.dailyBonus === 10 && pHbInfo.points.bonusClaimedToday === true && pHbInfo.points.ratePerMinute === 1 && pHbInfo.points.offlineRate === 0.1 && pHbInfo.points.costs.water === 10 && pHbInfo.points.costs.fertilize === 6, pHbInfo.points);

  const pFreeWater = await ok('P 用免费次数浇水 +30', 'POST', '/tree/action', { token: P, body: { treeId: pTreeId, type: 'water' } });
  assert('免费浇水 paid=false，积分不变（24）', pFreeWater.exp === 30 && pFreeWater.paid === false && pFreeWater.pointsCost === 0 && pFreeWater.points.balance === 24 && pFreeWater.daily.waterLeft === 0, pFreeWater);

  await db.query("UPDATE users SET points = 4 WHERE id = 'user_P'");
  const pPoor = await api('POST', '/tree/action', { token: P, body: { treeId: pTreeId, type: 'water' } });
  assert('积分不足 10：额外浇水返回 400，提示所需与当前积分', pPoor.status === 400 && pPoor.json.code === 400 && /积分不足/.test(pPoor.json.message) && /浇水需 10 积分/.test(pPoor.json.message) && /当前 4 积分/.test(pPoor.json.message), pPoor.json);

  await db.query("UPDATE users SET points = 25 WHERE id = 'user_P'");
  const pPaidWater = await ok('P 用 10 积分额外浇水 +30（当日即发芽）', 'POST', '/tree/action', { token: P, body: { treeId: pTreeId, type: 'water' } });
  assert('积分浇水 paid=true，扣 10 积分 → 余额 15，exp 30→60 升至 Lv.2 发芽', pPaidWater.exp === 60 && pPaidWater.paid === true && pPaidWater.pointsCost === 10 && pPaidWater.points.balance === 15 && pPaidWater.level === 2 && pPaidWater.levelName === '发芽' && pPaidWater.leveledUp === true, pPaidWater);

  const pFreeFert = await ok('P 用免费次数施肥 +20', 'POST', '/tree/action', { token: P, body: { treeId: pTreeId, type: 'fertilize' } });
  assert('免费施肥 paid=false，积分仍 15，exp 60→80', pFreeFert.exp === 80 && pFreeFert.paid === false && pFreeFert.points.balance === 15, pFreeFert);

  const pPaidFert = await ok('P 用 6 积分额外施肥 +20', 'POST', '/tree/action', { token: P, body: { treeId: pTreeId, type: 'fertilize' } });
  assert('积分施肥 paid=true，扣 6 积分 → 余额 9，exp 80→100', pPaidFert.exp === 100 && pPaidFert.paid === true && pPaidFert.pointsCost === 6 && pPaidFert.points.balance === 9, pPaidFert);

  const pLogs = await ok('P 查看日志', 'GET', `/tree/logs?treeId=${pTreeId}&limit=20`, { token: P });
  assert('日志记录积分浇水 / 施肥的消耗', pLogs.some((l) => l.text.includes('用 10 积分给小树浇水了')) && pLogs.some((l) => l.text.includes('用 6 积分给小树施肥了')), pLogs.map((l) => l.text));
  const pDb = await one("SELECT points FROM users WHERE id = 'user_P'");
  assert('数据库积分余额已扣减为 9', pDb.points === 9, pDb);

  const pInfoAfter = await ok('P 再次查看树详情', 'GET', `/tree/info?treeId=${pTreeId}`, { token: P });
  assert('详情积分余额 9，与扣减一致，exp=100', pInfoAfter.points.balance === 9 && pInfoAfter.tree.exp === 100, { points: pInfoAfter.points, exp: pInfoAfter.tree.exp });

  // =========================================================================
  console.log('\n==============================');
  console.log(`测试完成：通过 ${passed} 项，失败 ${failed} 项`);
  console.log('==============================');
}

main()
  .catch((e) => {
    console.error('测试执行异常:', e);
    console.error('--- 服务端输出 ---\n' + serverLog);
    failed++;
  })
  .finally(async () => {
    if (child && child.exitCode === null) {
      const exited = new Promise(resolve => child.once('exit', resolve));
      child.kill();
      await exited;
    }
    if (created) await db.query('DROP SCHEMA ' + schema + ' CASCADE');
    await db.end();
    process.exit(failed > 0 ? 1 : 0);
  });

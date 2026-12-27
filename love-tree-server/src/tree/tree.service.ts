import { Injectable } from '@nestjs/common';
import { In, IsNull } from 'typeorm';
import { CoupleTreeEntity } from '../entities/couple-tree.entity';
import { UserEntity } from '../entities/user.entity';
import { TreeDailyActionEntity } from '../entities/tree-daily-action.entity';
import { TreeHoleQuestionEntity } from '../entities/tree-hole-question.entity';
import { TreeHoleAnswerEntity } from '../entities/tree-hole-answer.entity';
import { TreeLogEntity } from '../entities/tree-log.entity';
import { ShopOrderEntity } from '../entities/shop-order.entity';
import { UserItemEntity } from '../entities/user-item.entity';
import { BizException } from '../common/biz.exception';
import { LockService } from '../common/lock.service';
import { validateTreeName } from '../common/sensitive';
import {
  CONFIG, RULES, STAGES, ITEMS, MAX_EXP, EFFECT_VISIBLE_MS, MAX_ACTIVE_TREES_PER_USER,
  levelForExp, stageOfExp, todayStr, toDate, splitMsByLocalDay
} from '../config';

@Injectable()
export class TreeService {
  private get trees() { return this.lock.repo(CoupleTreeEntity); }
  private get users() { return this.lock.repo(UserEntity); }
  private get daily() { return this.lock.repo(TreeDailyActionEntity); }
  private get questions() { return this.lock.repo(TreeHoleQuestionEntity); }
  private get answers() { return this.lock.repo(TreeHoleAnswerEntity); }
  private get logs() { return this.lock.repo(TreeLogEntity); }
  private get userItems() { return this.lock.repo(UserItemEntity); }

  constructor(
    private readonly lock: LockService
  ) {}

  // ---------------------------------------------------------------------------
  // 基础工具
  // ---------------------------------------------------------------------------

  async nickname(userId: string | null | undefined): Promise<string> {
    if (!userId) return '系统';
    const u = await this.users.findOne({ where: { id: userId } });
    return u?.nickname || 'TA';
  }

  isMember(tree: CoupleTreeEntity, userId: string): boolean {
    return tree.userAId === userId || tree.userBId === userId;
  }

  async getTreeForUser(userId: string, treeId: number): Promise<CoupleTreeEntity> {
    const tree = await this.trees.findOne({ where: { id: Number(treeId) } });
    if (!tree) throw new BizException('小树不存在', 404);
    if (!this.isMember(tree, userId)) throw new BizException('你不是这棵树的合种人', 403);
    return tree;
  }

  async addLog(treeId: number, actorId: string | null, type: string, content: string, payload: Record<string, any> | null = null) {
    await this.logs.save(this.logs.create({ treeId, actorId, type, content, payload }));
  }

  /** 在树对象上累加成长值（调用方负责 save） */
  applyExp(tree: CoupleTreeEntity, amount: number) {
    const before = tree.exp;
    const levelBefore = tree.level;
    tree.exp = Math.min(MAX_EXP, tree.exp + amount);
    tree.level = levelForExp(tree.exp);
    return { gained: tree.exp - before, exp: tree.exp, level: tree.level, leveledUp: tree.level > levelBefore };
  }

  private async logLevelUpIfNeeded(tree: CoupleTreeEntity, leveledUp: boolean, levelBefore: number) {
    if (!leveledUp) return;
    for (let lv = levelBefore + 1; lv <= tree.level; lv++) {
      const st = STAGES.find((s) => s.level === lv);
      if (st) await this.addLog(tree.id, null, 'system', `小树进入新阶段「Lv.${st.level} ${st.name}」，解锁：${st.reward}`);
    }
  }

  /** 选取一道未答过且未下架的新题（排除当前题） */
  async pickQuestion(tree: CoupleTreeEntity, excludeId?: number | null): Promise<TreeHoleQuestionEntity | null> {
    const answered = await this.answers.find({ where: { treeId: tree.id } });
    const answeredIds = new Set(
      answered.filter((a) => a.userAChoice !== null && a.userAChoice !== undefined || a.userBChoice !== null && a.userBChoice !== undefined).map((a) => a.questionId)
    );
    const all = await this.questions.find({ where: { isActive: true }, order: { id: 'ASC' } });
    return all.find((q) => !answeredIds.has(q.id) && q.id !== excludeId) || null;
  }

  // ---------------------------------------------------------------------------
  // 列表 / 绑定 / 移栽 / 温室 / 日志
  // ---------------------------------------------------------------------------

  async listTrees(userId: string) {
    const list = await this.trees.find({
      where: [{ userAId: userId }, { userBId: userId }],
      order: { id: 'DESC' }
    });
    const active = [];
    for (const t of list.filter((x) => x.status === 1)) {
      const solo = !t.userBId;
      const partnerId = solo ? null : t.userAId === userId ? t.userBId : t.userAId;
      active.push({
        treeId: t.id,
        treeName: t.treeName,
        exp: t.exp,
        level: t.level,
        levelName: STAGES.find((s) => s.level === t.level)?.name || '',
        mode: solo ? 'solo' : 'couple',
        partnerId,
        partnerName: partnerId ? await this.nickname(partnerId) : '',
        days: this.daysOf(t)
      });
    }
    return {
      active,
      greenhouseCount: list.filter((x) => x.status === 3).length,
      maxActive: MAX_ACTIVE_TREES_PER_USER
    };
  }

  /** 创建个人小树：每个用户同时最多一棵活跃的个人树（user_b_id 为 NULL） */
  async createSolo(userId: string, treeName: string) {
    const nameErr = validateTreeName(treeName);
    if (nameErr) throw new BizException(nameErr);

    return this.lock.run({ users: [userId] }, async () => {
      const existing = await this.trees.findOne({ where: { userAId: userId, userBId: IsNull(), status: 1 } });
      if (existing) throw new BizException('你已经有一棵自己的小树啦，直接去照顾它吧', 409);

      const activeCount = await this.trees.count({
        where: [{ userAId: userId, status: 1 }, { userBId: userId, status: 1 }]
      });
      if (activeCount >= MAX_ACTIVE_TREES_PER_USER) {
        throw new BizException(`每人同时最多照顾 ${MAX_ACTIVE_TREES_PER_USER} 棵小树，先完成或移栽一棵吧`);
      }

      const tree = this.trees.create({
        userAId: userId,
        userBId: null,
        treeName: treeName.trim(),
        exp: 0,
        level: 1,
        status: 1,
        activeEvent: 'none',
        activeQuestionId: null,
        questionSnapshot: null,
        lastActorId: null,
        comboExpireAt: null
      });
      await this.trees.save(tree);
      const nick = await this.nickname(userId);
      await this.addLog(tree.id, userId, 'system', `${nick} 种下了自己的小树「${tree.treeName}」，等 TA 来一起照顾吧`);
      return { treeId: tree.id, treeName: tree.treeName, exp: tree.exp, mode: 'solo' };
    });
  }

  /** 合并时把 source 树的道具 / 每日计数 / 答题 / 订单 / 日志迁移到 target 树 */
  private async moveTreeData(source: CoupleTreeEntity, targetId: number) {
    const items = await this.userItems.find({ where: { treeId: source.id } });
    for (const it of items) {
      const exist = await this.userItems.findOne({ where: { treeId: targetId, userId: it.userId, itemId: it.itemId } });
      if (exist) {
        exist.quantity += it.quantity;
        await this.userItems.save(exist);
        await this.userItems.delete({ id: it.id });
      } else {
        it.treeId = targetId;
        await this.userItems.save(it);
      }
    }
    const days = await this.daily.find({ where: { treeId: source.id } });
    for (const row of days) {
      const exist = await this.daily.findOne({ where: { treeId: targetId, userId: row.userId, actionDate: row.actionDate } });
      if (exist) {
        exist.waterCount += row.waterCount;
        exist.fertilizeCount += row.fertilizeCount;
        await this.daily.save(exist);
        await this.daily.delete({ id: row.id });
      } else {
        row.treeId = targetId;
        await this.daily.save(row);
      }
    }
    const answers = await this.answers.find({ where: { treeId: source.id } });
    for (const row of answers) {
      const exist = await this.answers.findOne({ where: { treeId: targetId, questionId: row.questionId } });
      if (exist) await this.answers.delete({ id: row.id });
      else {
        row.treeId = targetId;
        await this.answers.save(row);
      }
    }
    await this.lock.repo(ShopOrderEntity).update({ treeId: source.id }, { treeId: targetId });
    await this.logs.update({ treeId: source.id }, { treeId: targetId });
  }

  /**
   * 和 TA 结合：
   * - 双方都有个人小树 → 合并为一棵，成长值相加（封顶 3500），道具 / 日志 / 订单一并并入发起方的小树
   * - 只有一方有个人小树 → 直接成为两人的合种树（成长值保留）
   * - 双方都没有个人小树 → 新建合种树
   */
  async bind(userId: string, partnerId: string, treeName?: string) {
    if (partnerId === userId) throw new BizException('不能和自己结合哦');
    const trimmedName = (treeName || '').trim();
    if (trimmedName) {
      const nameErr = validateTreeName(trimmedName);
      if (nameErr) throw new BizException(nameErr);
    }

    // 事务外预读双方个人树 id，按固定顺序加锁；事务内会再次校验，防止期间状态变化
    const preA = await this.trees.findOne({ where: { userAId: userId, userBId: IsNull(), status: 1 } });
    const preB = await this.trees.findOne({ where: { userAId: partnerId, userBId: IsNull(), status: 1 } });
    const preIds = [preA?.id, preB?.id].filter((x): x is number => !!x);

    return this.lock.run({ users: [userId, partnerId], treeIds: preIds }, async () => {
      const partner = await this.users.findOne({ where: { id: partnerId } });
      if (!partner) throw new BizException('对方还没有来过小树，先邀请 TA 登录一次吧', 404);
      if (!partner.isVerified) throw new BizException('对方尚未完成实名认证，暂时无法合种');

      const existing = await this.trees.findOne({
        where: [
          { userAId: userId, userBId: partnerId, status: 1 },
          { userAId: partnerId, userBId: userId, status: 1 }
        ]
      });
      if (existing) throw new BizException('你们已经有一棵合种中的小树啦，直接去照顾它吧', 409);

      const aTree = await this.trees.findOne({ where: { userAId: userId, userBId: IsNull(), status: 1 } });
      const bTree = await this.trees.findOne({ where: { userAId: partnerId, userBId: IsNull(), status: 1 } });
      const keyOf = (ids: Array<number | null | undefined>) =>
        [...new Set(ids.filter((x): x is number => !!x))].sort((x, y) => x - y).join(',');
      if (keyOf(preIds) !== keyOf([aTree?.id, bTree?.id])) {
        throw new BizException('小树状态刚刚发生了变化，请再试一次', 409);
      }

      const aActive = await this.trees.count({ where: [{ userAId: userId, status: 1 }, { userBId: userId, status: 1 }] });
      const bActive = await this.trees.count({ where: [{ userAId: partnerId, status: 1 }, { userBId: partnerId, status: 1 }] });
      // 个人树结合后只是转为合种树，不额外占用名额
      if (aActive + (aTree ? 0 : 1) > MAX_ACTIVE_TREES_PER_USER) {
        throw new BizException(`每人同时最多照顾 ${MAX_ACTIVE_TREES_PER_USER} 棵小树，先完成或移栽一棵吧`);
      }
      if (bActive + (bTree ? 0 : 1) > MAX_ACTIVE_TREES_PER_USER) throw new BizException('对方的合种数量已达上限');

      const nickA = await this.nickname(userId);

      // 情况 1：双方都有个人小树 → 合并到发起方的树，成长值相加
      if (aTree && bTree) {
        const expA = aTree.exp;
        const expB = bTree.exp;
        const totalExp = Math.min(MAX_EXP, expA + expB);
        await this.moveTreeData(bTree, aTree.id);
        aTree.userBId = partnerId;
        aTree.exp = totalExp;
        aTree.level = levelForExp(totalExp);
        // 合并后重新开始默契窗口（两棵单人树此前都未进入双人配合）
        aTree.lastActorId = null;
        aTree.comboExpireAt = null;
        await this.trees.save(aTree);
        await this.trees.delete({ id: bTree.id });
        await this.addLog(aTree.id, userId, 'merge', `${nickA} 和 ${partner.nickname} 结合了，两棵小树合二为一，成长值 ${expA} + ${expB} = ${totalExp}`);
        return { treeId: aTree.id, treeName: aTree.treeName, merged: true, exp: aTree.exp, level: aTree.level, fromExp: expA, partnerExp: expB };
      }

      // 情况 2：只有一方有个人小树 → 直接成为两人的合种树
      if (aTree || bTree) {
        const target = (aTree || bTree)!;
        const joinerId = aTree ? partnerId : userId;
        target.userBId = joinerId;
        if (trimmedName) target.treeName = trimmedName;
        target.lastActorId = null;
        target.comboExpireAt = null;
        await this.trees.save(target);
        const joinerNick = await this.nickname(joinerId);
        await this.addLog(target.id, userId, 'merge', `${nickA} 和 ${partner.nickname} 结合了，${joinerNick} 加入「${target.treeName}」，一起照顾这棵小树`);
        return { treeId: target.id, treeName: target.treeName, merged: true, exp: target.exp, level: target.level, fromExp: target.exp, partnerExp: 0 };
      }

      // 情况 3：双方都没有个人小树 → 新建合种树
      const tree = this.trees.create({
        userAId: userId,
        userBId: partnerId,
        treeName: trimmedName || '我们的约定树',
        exp: 0,
        level: 1,
        status: 1,
        activeEvent: 'none',
        activeQuestionId: null,
        questionSnapshot: null,
        lastActorId: null,
        comboExpireAt: null
      });
      await this.trees.save(tree);
      await this.addLog(tree.id, userId, 'system', `${nickA} 和 ${partner.nickname} 一起种下了「${tree.treeName}」，快快浇水发芽吧！`);
      return { treeId: tree.id, treeName: tree.treeName, merged: false, exp: 0, level: 1, fromExp: 0, partnerExp: 0 };
    });
  }

  async transplant(userId: string, treeId: number) {
    return this.lock.run({ treeId }, async () => {
      const tree = await this.getTreeForUser(userId, treeId);
      if (tree.status === 3) throw new BizException('这棵小树已经在回忆温室里啦', 409);
      await this.lock.repo(ShopOrderEntity).update({ treeId: tree.id, status: 0 }, { status: 3, remark: '移栽后取消' });
      tree.status = 3;
      tree.activeEvent = 'none';
      tree.activeQuestionId = null;
      tree.questionSnapshot = null;
      tree.comboExpireAt = null;
      tree.lastActorId = null;
      await this.trees.save(tree);
      const solo = !tree.userBId;
      await this.addLog(
        tree.id,
        userId,
        'transplant',
        solo ? '这棵小树被移栽到了回忆温室，独自照顾的日子也值得纪念' : '你们把这棵小树移栽到了回忆温室，曾经的美好都会留在这里'
      );
      return { treeId: tree.id, status: 3 };
    });
  }

  async greenhouse(userId: string) {
    const list = await this.trees.find({
      where: [{ userAId: userId, status: 3 }, { userBId: userId, status: 3 }],
      order: { updatedAt: 'DESC' }
    });
    const result = [];
    for (const t of list) {
      const partnerId = t.userBId ? (t.userAId === userId ? t.userBId : t.userAId) : null;
      const lastLog = await this.logs.findOne({ where: { treeId: t.id }, order: { id: 'DESC' } });
      result.push({
        treeId: t.id,
        treeName: t.treeName,
        exp: t.exp,
        level: t.level,
        levelName: STAGES.find((s) => s.level === t.level)?.name || '',
        days: this.daysOf(t),
        mode: partnerId ? 'couple' : 'solo',
        partnerId,
        partnerName: partnerId ? await this.nickname(partnerId) : '',
        transplantedAt: t.updatedAt,
        lastLog: lastLog ? { text: lastLog.content, time: lastLog.createdAt } : null
      });
    }
    return result;
  }

  async logsOf(userId: string, treeId: number, limit = 50) {
    const tree = await this.getTreeForUser(userId, treeId);
    const rows = await this.logs.find({ where: { treeId: tree.id }, order: { id: 'DESC' }, take: Math.min(100, Math.max(1, Number(limit) || 50)) });
    return rows.map((l) => ({ id: l.id, type: l.type, actorId: l.actorId, text: l.content, payload: l.payload, time: l.createdAt }));
  }

  private daysOf(tree: CoupleTreeEntity): number {
    const created = toDate(tree.createdAt) || new Date();
    return Math.max(1, Math.floor((Date.now() - created.getTime()) / 86400000) + 1);
  }

  // ---------------------------------------------------------------------------
  // 树详情
  // ---------------------------------------------------------------------------

  async getInfo(userId: string, treeId: number) {
    const tree = await this.getTreeForUser(userId, treeId);
    return this.buildInfo(userId, tree);
  }

  async buildInfo(userId: string, tree: CoupleTreeEntity) {
    const isA = tree.userAId === userId;
    const solo = !tree.userBId;
    const partnerId = isA ? tree.userBId : tree.userAId; // 个人树为 null
    const [meUser, partnerUser] = await Promise.all([
      this.users.findOne({ where: { id: userId } }),
      partnerId ? this.users.findOne({ where: { id: partnerId } }) : Promise.resolve(null)
    ]);

    const today = todayStr();
    const dailyRow = await this.daily.findOne({ where: { treeId: tree.id, userId, actionDate: today } });
    const waterUsed = dailyRow?.waterCount || 0;
    const fertilizeUsed = dailyRow?.fertilizeCount || 0;

    const stockRows = await this.userItems.find({ where: { treeId: tree.id } });
    const sumStock = (itemId: string, onlyUser?: string) =>
      stockRows.filter((r) => r.itemId === itemId && (!onlyUser || r.userId === onlyUser)).reduce((acc, r) => acc + r.quantity, 0);
    const stock = {
      umbrella: sumStock(ITEMS.umbrella),
      peek: sumStock(ITEMS.peek, userId),
      rewind: sumStock(ITEMS.rewind, userId),
      topic: sumStock(ITEMS.topic, userId),
      plate: sumStock(ITEMS.plate, userId)
    };

    let question = null;
    if (tree.activeEvent === 'treehole' && tree.activeQuestionId) {
      const q = tree.questionSnapshot;
      if (q) {
        const ans = await this.answers.findOne({ where: { treeId: tree.id, questionId: q.id } });
        const myAns = isA ? ans?.userAChoice : ans?.userBChoice;
        const partnerAns = isA ? ans?.userBChoice : ans?.userAChoice;
        const myPeeked = isA ? !!ans?.aPeeked : !!ans?.bPeeked;
        const myAnswered = myAns !== null && myAns !== undefined;
        const partnerAnswered = partnerAns !== null && partnerAns !== undefined;
        const partnerVisible = partnerAnswered && (myAnswered || myPeeked);
        question = {
          id: q.id,
          stage: q.stage,
          question: q.question,
          options: q.options,
          myChoiceIndex: myAnswered ? myAns : null,
          partnerChoiceIndex: partnerVisible ? partnerAns : null,
          peeked: myPeeked,
          partnerAnswered,
          myAnswered
        };
      }
    }

    const lastResult = await this.logs.findOne({
      where: { treeId: tree.id, type: 'hole_result' }, order: { id: 'DESC' }
    });
    const result = lastResult?.payload;
    const lastQuestion = result ? {
      id: result.id, stage: result.stage, question: result.question, options: result.options,
      myChoiceIndex: isA ? result.a : result.b, partnerChoiceIndex: isA ? result.b : result.a,
      myAnswered: true, partnerAnswered: true, peeked: false
    } : null;

    const recentLogs = await this.logs.find({ where: { treeId: tree.id }, order: { id: 'DESC' }, take: 20 });
    const now = Date.now();
    const effectLogs = recentLogs.filter((l) => {
      const created = toDate(l.createdAt);
      return l.type === 'effect' && created && now - created.getTime() <= EFFECT_VISIBLE_MS;
    });

    const comboAt = toDate(tree.comboExpireAt);
    const stage = stageOfExp(tree.exp);

    return {
      tree: {
        id: tree.id,
        treeName: tree.treeName,
        exp: tree.exp,
        level: tree.level,
        status: tree.status,
        days: this.daysOf(tree),
        isA,
        mode: solo ? 'solo' : 'couple',
        lastActorId: tree.lastActorId,
        comboExpireAt: comboAt ? comboAt.getTime() : null,
        comboActive: !solo && !!comboAt && comboAt.getTime() > now,
        me: { id: userId, nickname: meUser?.nickname || '我' },
        partner: partnerId ? { id: partnerId, nickname: partnerUser?.nickname || 'TA' } : null
      },
      stage,
      daily: {
        waterUsed,
        waterMax: RULES.waterDailyLimit,
        waterLeft: Math.max(0, RULES.waterDailyLimit - waterUsed),
        fertilizeUsed,
        fertilizeMax: RULES.fertilizeDailyLimit,
        fertilizeLeft: Math.max(0, RULES.fertilizeDailyLimit - fertilizeUsed)
      },
      points: this.pointsView(meUser, today),
      activeEvent: {
        type: tree.activeEvent,
        questionId: tree.activeEvent === 'treehole' ? tree.activeQuestionId : null
      },
      question,
      lastQuestion,
      stock,
      logs: recentLogs.map((l) => ({ id: l.id, type: l.type, actorId: l.actorId, text: l.content, payload: l.payload, time: l.createdAt })),
      effects: effectLogs.map((l) => ({
        id: l.id,
        itemId: l.payload?.itemId || '',
        fromId: l.actorId,
        text: l.content,
        createdAt: l.createdAt
      }))
    };
  }

  // ---------------------------------------------------------------------------
  // 在线积分：按在线时长自动累计（心跳），可在免费次数用完后抵扣浇水 / 施肥
  // ---------------------------------------------------------------------------

  private pointsView(user: UserEntity | null, today = todayStr()) {
    const sameDay = !!user && user.pointsDate === today;
    return {
      balance: user?.points ?? 0,
      todayEarned: sameDay ? user?.pointsToday ?? 0 : 0,
      dailyCap: RULES.pointsDailyCap,
      ratePerMinute: RULES.pointsPerMinute,
      offlineRate: RULES.pointsOfflineRate,
      dailyBonus: RULES.pointsDailyBonus,
      bonusClaimedToday: !!user && user.pointsBonusDate === today,
      costs: { water: RULES.pointsWaterCost, fertilize: RULES.pointsFertilizeCost }
    };
  }

  async getPoints(userId: string) {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new BizException('用户不存在', 404);
    return this.pointsView(user);
  }

  /**
   * 在线心跳 / 离线收益结算：服务端按「上次心跳 → 本次心跳」的真实间隔累计积分（不信任前端上报）。
   * - 间隔 ≤ 75 秒：按在线速率计，每 100ms +1 进度单位（60 秒 = 1 积分）；
   * - 间隔 > 75 秒：按离线速率计，每 1000ms +1 进度单位（600 秒 = 1 积分，即在线速率的 0.1 倍）；
   * - 间隔 < 5 秒：视为重复请求，忽略；
   * - 跨自然日按天拆分，每天独立受 pointsDailyCap（40 积分）上限约束，超出的部分作废；
   * - 角度：1 积分 = pointsUnitsPerPoint（600）进度单位，余数结转到下次。
   */
  async heartbeatPoints(userId: string) {
    return this.lock.run({ users: [userId] }, async () => {
      const user = await this.users.findOne({ where: { id: userId } });
      if (!user) throw new BizException('用户不存在', 404);

      const now = Date.now();
      const today = todayStr();
      const prevDate = user.pointsDate;
      const prevToday = user.pointsToday || 0;
      const last = toDate(user.pointsHeartbeatAt);
      const cap = RULES.pointsDailyCap;

      let gained = 0;
      let gainedToday = 0;
      let capped = false;
      let offline = false;
      let progress = user.pointsProgress || 0;

      if (last) {
        const elapsedMs = now - last.getTime();
        if (elapsedMs >= RULES.pointsHeartbeatMinMs) {
          offline = elapsedMs > RULES.pointsHeartbeatWindowMs;
          const unitMs = offline ? RULES.pointsOfflineUnitMs : RULES.pointsOnlineUnitMs;
          let usedToday = prevDate === today ? prevToday : 0;

          for (const seg of splitMsByLocalDay(last.getTime(), now)) {
            const isToday = seg.date === today;
            const room = isToday
              ? Math.max(0, cap - usedToday)
              : seg.date === prevDate
              ? Math.max(0, cap - prevToday)
              : cap;
            const units = Math.floor(seg.ms / unitMs);
            if (units <= 0) continue;

            const total = progress + units;
            const rawPoints = Math.floor(total / RULES.pointsUnitsPerPoint);
            progress = total % RULES.pointsUnitsPerPoint;
            const award = Math.min(rawPoints, room);
            gained += award;
            if (isToday) {
              gainedToday += award;
              usedToday += award;
              if (rawPoints > award) capped = true;
            }
            // 历史日期超出当日上限的部分直接作废（不占今日上限）
          }
        }
      }

      if (prevDate !== today) {
        user.pointsDate = today;
        user.pointsToday = Math.min(cap, gainedToday);
      } else {
        user.pointsToday = Math.min(cap, prevToday + gainedToday);
      }
      if (user.pointsToday >= cap) capped = true;
      // 每日首次进入游戏（当日首次心跳）额外奖励，独立于每日 40 积分上限
      let bonusGranted = 0;
      if (user.pointsBonusDate !== today) {
        bonusGranted = RULES.pointsDailyBonus;
        user.pointsBonusDate = today;
      }
      user.pointsProgress = progress;
      user.points = (user.points || 0) + gained + bonusGranted;
      user.pointsHeartbeatAt = new Date(now);
      await this.users.save(user);

      const remaining = RULES.pointsUnitsPerPoint - progress;
      return {
        ...this.pointsView(user, today),
        gained,
        bonusGranted,
        offline,
        capped,
        nextHeartbeatMs: RULES.pointsHeartbeatIntervalMs,
        nextPointInSeconds: capped ? 0 : Math.max(1, Math.ceil(remaining / (1000 / RULES.pointsOnlineUnitMs)))
      };
    });
  }

  // ---------------------------------------------------------------------------
  // 每日动作（浇水 / 施肥）与双人默契暴击
  // ---------------------------------------------------------------------------

  async action(userId: string, treeId: number, type: 'water' | 'fertilize') {
    return this.lock.run({ treeId, users: [userId] }, async () => {
      const tree = await this.getTreeForUser(userId, treeId);
      if (tree.status === 3) throw new BizException('这棵小树已移栽到回忆温室，无法继续操作');
      if (tree.status !== 1) throw new BizException('小树正在休眠中，暂时无法操作');

      const user = await this.users.findOne({ where: { id: userId } });
      if (!user) throw new BizException('用户不存在', 404);

      const today = todayStr();
      let row = await this.daily.findOne({ where: { treeId: tree.id, userId, actionDate: today } });
      if (!row) {
        row = this.daily.create({ treeId: tree.id, userId, actionDate: today, waterCount: 0, fertilizeCount: 0 });
      }
      const limit = type === 'water' ? RULES.waterDailyLimit : RULES.fertilizeDailyLimit;
      const used = type === 'water' ? row.waterCount : row.fertilizeCount;
      const label = type === 'water' ? '浇水' : '施肥';

      // 免费次数用完后，改用在线积分抵扣（浇水 10 / 施肥 6）
      let paid = false;
      let pointsCost = 0;
      if (used >= limit) {
        const cost = type === 'water' ? RULES.pointsWaterCost : RULES.pointsFertilizeCost;
        const balance = user.points || 0;
        if (balance < cost) {
          throw new BizException(
            `今日${label}次数已用完，积分不足（${label}需 ${cost} 积分，当前 ${balance} 积分；在线每分钟 +${RULES.pointsPerMinute} 积分）`
          );
        }
        paid = true;
        pointsCost = cost;
        user.points = balance - cost;
        await this.users.save(user);
      }

      const now = Date.now();
      const comboAt = toDate(tree.comboExpireAt);
      const solo = !tree.userBId;
      // 默契暴击：仅双人合种树生效；上一次操作是对方且在 2 小时窗口内（本人连续操作不触发）
      const isCrit = !solo && !!comboAt && comboAt.getTime() > now && !!tree.lastActorId && tree.lastActorId !== userId;
      const base = type === 'water' ? RULES.waterExp : RULES.fertilizeExp;
      const expToAdd = base + (isCrit ? RULES.comboExp : 0);

      const levelBefore = tree.level;
      const result = this.applyExp(tree, expToAdd);
      tree.lastActorId = userId;
      // 个人小树没有默契窗口；双人树每次操作重新开启 2 小时窗口
      tree.comboExpireAt = solo ? null : new Date(now + RULES.comboWindowMs);

      if (type === 'water') row.waterCount = used + 1;
      else row.fertilizeCount = used + 1;
      await this.daily.save(row);
      await this.trees.save(tree);

      const nick = await this.nickname(userId);
      const logText = isCrit
        ? paid
          ? `${nick} 用 ${pointsCost} 积分${label}触发双人默契暴击，小树成长 +${expToAdd}`
          : `${nick} ${label}触发双人默契暴击，小树成长 +${expToAdd}`
        : paid
        ? `${nick} 用 ${pointsCost} 积分给小树${label}了 (+${expToAdd})`
        : `${nick} 给小树${label}了 (+${expToAdd})`;
      await this.addLog(tree.id, userId, isCrit ? 'combo' : 'action', logText, paid ? { paid: true, pointsCost } : null);
      await this.logLevelUpIfNeeded(tree, result.leveledUp, levelBefore);

      return {
        exp: tree.exp,
        gained: expToAdd,
        isCrit,
        level: tree.level,
        leveledUp: result.leveledUp,
        levelName: STAGES.find((s) => s.level === tree.level)?.name || '',
        comboExpireAt: tree.comboExpireAt ? tree.comboExpireAt.getTime() : null,
        paid,
        pointsCost,
        points: this.pointsView(user, today),
        daily: {
          waterLeft: Math.max(0, RULES.waterDailyLimit - row.waterCount),
          fertilizeLeft: Math.max(0, RULES.fertilizeDailyLimit - row.fertilizeCount)
        }
      };
    });
  }

  /** 使用时光回溯露：恢复今日已用完的浇水、施肥次数各 1 次 */
  async useRewind(userId: string, treeId: number) {
    return this.lock.run({ treeId }, async () => {
      const tree = await this.getTreeForUser(userId, treeId);
      if (tree.status !== 1) throw new BizException('小树不在正常合种状态');
      const inv = await this.userItems.findOne({ where: { treeId: tree.id, userId, itemId: ITEMS.rewind } });
      if (!inv || inv.quantity <= 0) throw new BizException('还没有时光回溯露，先去商城看看吧', 402);

      const today = todayStr();
      const row = await this.daily.findOne({ where: { treeId: tree.id, userId, actionDate: today } });
      if (!row || (row.waterCount === 0 && row.fertilizeCount === 0)) {
        throw new BizException('今天还没有用过次数，不需要回溯哦');
      }
      if (row.waterCount === 0 && row.fertilizeCount === 0) throw new BizException('今天还没有用过次数，不需要回溯哦');

      inv.quantity -= 1;
      await this.userItems.save(inv);
      row.waterCount = 0;
      row.fertilizeCount = 0;
      await this.daily.save(row);
      const nick = await this.nickname(userId);
      await this.addLog(tree.id, userId, 'shop', `${nick} 使用了时光回溯露，今日浇水、施肥次数已恢复`);
      return {
        waterLeft: RULES.waterDailyLimit,
        fertilizeLeft: RULES.fertilizeDailyLimit,
        rewindLeft: inv.quantity
      };
    });
  }

  // ---------------------------------------------------------------------------
  // 突发事件
  // ---------------------------------------------------------------------------

  private setQuestion(tree: CoupleTreeEntity, q: TreeHoleQuestionEntity) {
    const { id, stage, question, options } = q;
    tree.activeQuestionId = id;
    tree.questionSnapshot = { id, stage, question, options };
  }

  async triggerEvent(treeId: number, eventType: 'rainstorm' | 'caterpillar' | 'treehole') {
    return this.lock.run({ treeId }, async () => {
      const tree = await this.trees.findOneBy({ id: treeId });
      if (!tree) throw new BizException('小树不存在', 404);
      if (tree.status !== 1) throw new BizException('小树不在正常合种状态');
      // 任何未处理完的事件（含树洞未答完）都不允许被新事件覆盖
      if (tree.activeEvent !== 'none') {
        throw new BizException(
          tree.activeEvent === 'treehole' ? '树洞里还有未完成的问答，先答完再触发其他事件吧' : '当前已有突发事件待处理，先解决它吧',
          409
        );
      }

      // 暴雨遇防雨棚：自动消耗一把雨棚抵御，不进入待处理事件
      if (eventType === 'rainstorm') {
        const umbrellas = await this.userItems.find({ where: { treeId: tree.id, itemId: ITEMS.umbrella } });
        const usable = umbrellas.find((u) => u.quantity > 0);
        if (usable) {
          usable.quantity -= 1;
          await this.userItems.save(usable);
          await this.addLog(tree.id, null, 'event', '自动防雨棚生效，挡住了突降暴雨');
          return { autoResolved: true, eventType, activeEvent: tree.activeEvent, umbrellaLeft: umbrellas.reduce((a, u) => a + u.quantity, 0) };
        }
      }

      if (eventType === 'treehole') {
        if (!tree.userBId) throw new BizException('个人小树先和 TA 结合，才能一起玩树洞问答');
        const q = await this.pickQuestion(tree);
        if (!q) throw new BizException('题库里的题目都被你们答完啦，等管理后台补充新题吧');
        this.setQuestion(tree, q);
      } else {
        tree.activeQuestionId = null;
        tree.questionSnapshot = null;
      }
      tree.activeEvent = eventType;
      await this.trees.save(tree);

      const text =
        eventType === 'rainstorm'
          ? '暴雨来袭！快和 TA 一起撑伞抵挡'
          : eventType === 'caterpillar'
          ? '发现毛毛虫入侵！快和 TA 一起赶走'
          : '树洞掉下一封新的三观问答，点开信封作答吧';
      await this.addLog(tree.id, null, 'event', text);
      return { autoResolved: false, eventType, activeEvent: eventType, questionId: tree.activeQuestionId };
    });
  }

  async resolveEvent(userId: string, treeId: number, eventType: 'rainstorm' | 'caterpillar') {
    return this.lock.run({ treeId }, async () => {
      const tree = await this.getTreeForUser(userId, treeId);
      if (tree.status !== 1) throw new BizException('小树不在正常合种状态');
      if (tree.activeEvent !== eventType) throw new BizException('当前没有这个突发事件待处理', 409);

      tree.activeEvent = 'none';
      tree.activeQuestionId = null;
      tree.questionSnapshot = null;
      const levelBefore = tree.level;
      const result = this.applyExp(tree, RULES.eventExp);
      await this.trees.save(tree);

      const label = eventType === 'rainstorm' ? '共同撑伞挡雨' : '合力赶走毛毛虫';
      const nick = await this.nickname(userId);
      await this.addLog(tree.id, userId, 'event', `${nick} 完成了「${label}」，小树成长 +${result.gained}`);
      await this.logLevelUpIfNeeded(tree, result.leveledUp, levelBefore);

      return { exp: tree.exp, gained: result.gained, level: tree.level, leveledUp: result.leveledUp, activeEvent: 'none' };
    });
  }

  // ---------------------------------------------------------------------------
  // 树洞问答
  // ---------------------------------------------------------------------------

  private async ensureAnswerRow(treeId: number, questionId: number): Promise<TreeHoleAnswerEntity> {
    let ans = await this.answers.findOne({ where: { treeId, questionId } });
    if (!ans) {
      ans = await this.answers.save(
        this.answers.create({
          treeId,
          questionId,
          userAChoice: null,
          userBChoice: null,
          aPeeked: false,
          bPeeked: false,
          aAnsweredAt: null,
          bAnsweredAt: null
        })
      );
    }
    return ans;
  }

  async answerHole(userId: string, treeId: number, questionId: number, choiceIndex: number) {
    return this.lock.run({ treeId }, async () => {
      const tree = await this.getTreeForUser(userId, treeId);
      if (tree.status !== 1) throw new BizException('小树不在正常合种状态');
      if (!tree.userBId) throw new BizException('合种后才能一起玩树洞问答', 409);
      if (tree.activeEvent !== 'treehole' || tree.activeQuestionId !== Number(questionId)) {
        throw new BizException('这道树洞题已经结束啦，刷新看看新动态吧', 409);
      }
      const q = tree.questionSnapshot;
      if (!q) throw new BizException('题目不存在', 404);
      if (choiceIndex < 0 || choiceIndex >= q.options.length) throw new BizException('选项不合法');

      const isA = tree.userAId === userId;
      const ans = await this.ensureAnswerRow(tree.id, q.id);
      const myChoice = isA ? ans.userAChoice : ans.userBChoice;
      if (myChoice !== null && myChoice !== undefined) {
        throw new BizException('你已经回答过这道题啦，等 TA 作答后就能看到彼此的选择', 409);
      }
      const partnerChoice = isA ? ans.userBChoice : ans.userAChoice;
      const partnerAnsweredBefore = partnerChoice !== null && partnerChoice !== undefined;
      const now = new Date();
      if (isA) {
        ans.userAChoice = choiceIndex;
        ans.aAnsweredAt = now;
      } else {
        ans.userBChoice = choiceIndex;
        ans.bAnsweredAt = now;
      }
      await this.answers.save(ans);

      let gained = 0;
      let leveledUp = false;
      let levelBefore = tree.level;
      // 每道题的协作奖励只发一次：第一个作答的人获得 +60
      if (!partnerAnsweredBefore) {
        const result = this.applyExp(tree, RULES.eventExp);
        gained = result.gained;
        leveledUp = result.leveledUp;
      }
      const bothAnswered = ans.userAChoice !== null && ans.userAChoice !== undefined && ans.userBChoice !== null && ans.userBChoice !== undefined;
      if (bothAnswered) {
        tree.activeEvent = 'none';
        tree.activeQuestionId = null;
        tree.questionSnapshot = null;
      }
      await this.trees.save(tree);

      const nick = await this.nickname(userId);
      if (!partnerAnsweredBefore) {
        await this.addLog(tree.id, userId, 'hole', `${nick} 完成了「树洞问答」，破冰成长 +${gained}`);
      } else {
        await this.addLog(tree.id, userId, 'hole_result', `${nick} 也回答了树洞问题，彼此的选择已解锁`, {
          id: q.id, stage: q.stage, question: q.question, options: q.options,
          a: ans.userAChoice, b: ans.userBChoice
        });
      }
      await this.logLevelUpIfNeeded(tree, leveledUp, levelBefore);

      return {
        questionId: q.id,
        myChoiceIndex: choiceIndex,
        partnerChoiceIndex: partnerAnsweredBefore ? partnerChoice : null,
        partnerAnswered: partnerAnsweredBefore,
        bothAnswered,
        expGained: gained,
        exp: tree.exp,
        level: tree.level,
        leveledUp,
        activeEvent: bothAnswered ? 'none' : 'treehole'
      };
    });
  }

  async peekHole(userId: string, treeId: number, questionId: number) {
    return this.lock.run({ treeId }, async () => {
      const tree = await this.getTreeForUser(userId, treeId);
      if (tree.status !== 1) throw new BizException('小树不在正常合种状态');
      if (!tree.userBId) throw new BizException('合种后才能一起玩树洞问答', 409);
      if (tree.activeEvent !== 'treehole' || tree.activeQuestionId !== Number(questionId)) {
        throw new BizException('这道树洞题已经结束啦', 409);
      }
      const inv = await this.userItems.findOne({ where: { treeId: tree.id, userId, itemId: ITEMS.peek } });
      if (!inv || inv.quantity <= 0) throw new BizException('还没有偷看答案卡，先去商城买一张吧', 402);

      const isA = tree.userAId === userId;
      const ans = await this.ensureAnswerRow(tree.id, Number(questionId));
      if (isA ? ans.aPeeked : ans.bPeeked) throw new BizException('本题已使用偷看卡', 409);
      if ((isA ? ans.userAChoice : ans.userBChoice) != null) throw new BizException('本题已作答', 409);
      if (isA) ans.aPeeked = true;
      else ans.bPeeked = true;
      await this.answers.save(ans);

      inv.quantity -= 1;
      await this.userItems.save(inv);

      const partnerChoice = isA ? ans.userBChoice : ans.userAChoice;
      const partnerAnswered = partnerChoice !== null && partnerChoice !== undefined;
      const nick = await this.nickname(userId);
      await this.addLog(tree.id, userId, 'hole', `${nick} 使用了偷看答案卡，提前看到了 TA 的选择`);

      return {
        questionId: Number(questionId),
        partnerChoiceIndex: partnerAnswered ? partnerChoice : null,
        partnerAnswered,
        waiting: !partnerAnswered,
        peekCardsLeft: inv.quantity
      };
    });
  }

  /** 使用话题锦囊：换一道新题 */
  async skipHole(userId: string, treeId: number, questionId: number) {
    return this.lock.run({ treeId }, async () => {
      const tree = await this.getTreeForUser(userId, treeId);
      if (tree.status !== 1) throw new BizException('小树不在正常合种状态');
      if (!tree.userBId) throw new BizException('合种后才能一起玩树洞问答', 409);
      if (tree.activeEvent !== 'treehole' || !tree.activeQuestionId) throw new BizException('当前没有进行中的树洞问答', 409);
      if (tree.activeQuestionId !== questionId) throw new BizException('题目已更新，请刷新后重试', 409);
      const answer = await this.answers.findOneBy({ treeId: tree.id, questionId });
      if (answer?.userAChoice != null || answer?.userBChoice != null) {
        throw new BizException('已有一方作答，不能再换题', 409);
      }
      const inv = await this.userItems.findOne({ where: { treeId: tree.id, userId, itemId: ITEMS.topic } });
      if (!inv || inv.quantity <= 0) throw new BizException('还没有话题锦囊，先去商城买一个吧', 402);

      const newQ = await this.pickQuestion(tree, tree.activeQuestionId);
      if (!newQ) throw new BizException('题库里暂时没有新题可换了，先答完这一题吧');

      inv.quantity -= 1;
      await this.userItems.save(inv);
      this.setQuestion(tree, newQ);
      await this.trees.save(tree);
      const nick = await this.nickname(userId);
      await this.addLog(tree.id, userId, 'hole', `${nick} 使用了话题锦囊，换了一道新的树洞问题`);

      return { questionId: newQ.id, topicLeft: inv.quantity };
    });
  }

  // ---------------------------------------------------------------------------
  // 定制树牌（改名）
  // ---------------------------------------------------------------------------

  async renameTree(userId: string, treeId: number, treeName: string) {
    return this.lock.run({ treeId }, async () => {
      const tree = await this.getTreeForUser(userId, treeId);
      if (tree.status !== 1) throw new BizException('小树不在正常合种状态');
      const nameErr = validateTreeName(treeName);
      if (nameErr) throw new BizException(nameErr);
      const name = treeName.trim();
      if (name === tree.treeName) throw new BizException('新树名和现在的一样哦');

      const inv = await this.userItems.findOne({ where: { treeId: tree.id, userId, itemId: ITEMS.plate } });
      if (!inv || inv.quantity <= 0) throw new BizException('需要一张定制树牌才能为小树改名，先去商城看看吧', 402);

      inv.quantity -= 1;
      await this.userItems.save(inv);
      tree.treeName = name;
      await this.trees.save(tree);
      const nick = await this.nickname(userId);
      await this.addLog(tree.id, userId, 'shop', `${nick} 为小树挂上了新树牌「${name}」`);
      return { treeName: name, plateLeft: inv.quantity };
    });
  }
}

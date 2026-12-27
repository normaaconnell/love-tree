import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { CoupleTreeEntity } from '../entities/couple-tree.entity';
import { UserEntity } from '../entities/user.entity';
import { TreeDailyActionEntity } from '../entities/tree-daily-action.entity';
import { TreeHoleQuestionEntity } from '../entities/tree-hole-question.entity';
import { TreeHoleAnswerEntity } from '../entities/tree-hole-answer.entity';
import { TreeLogEntity } from '../entities/tree-log.entity';
import { UserItemEntity } from '../entities/user-item.entity';
import { BizException } from '../common/biz.exception';
import { LockService } from '../common/lock.service';
import { validateTreeName } from '../common/sensitive';
import {
  CONFIG, RULES, STAGES, ITEMS, MAX_EXP, EFFECT_VISIBLE_MS, MAX_ACTIVE_TREES_PER_USER,
  levelForExp, stageOfExp, todayStr, toDate
} from '../config';

@Injectable()
export class TreeService {
  constructor(
    @InjectRepository(CoupleTreeEntity) private readonly trees: Repository<CoupleTreeEntity>,
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    @InjectRepository(TreeDailyActionEntity) private readonly daily: Repository<TreeDailyActionEntity>,
    @InjectRepository(TreeHoleQuestionEntity) private readonly questions: Repository<TreeHoleQuestionEntity>,
    @InjectRepository(TreeHoleAnswerEntity) private readonly answers: Repository<TreeHoleAnswerEntity>,
    @InjectRepository(TreeLogEntity) private readonly logs: Repository<TreeLogEntity>,
    @InjectRepository(UserItemEntity) private readonly userItems: Repository<UserItemEntity>,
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
      const partnerId = t.userAId === userId ? t.userBId : t.userAId;
      active.push({
        treeId: t.id,
        treeName: t.treeName,
        exp: t.exp,
        level: t.level,
        levelName: STAGES.find((s) => s.level === t.level)?.name || '',
        partnerId,
        partnerName: await this.nickname(partnerId),
        days: this.daysOf(t)
      });
    }
    return {
      active,
      greenhouseCount: list.filter((x) => x.status === 3).length,
      maxActive: MAX_ACTIVE_TREES_PER_USER
    };
  }

  async bind(userId: string, partnerId: string, treeName: string) {
    if (partnerId === userId) throw new BizException('不能和自己合种小树哦');
    const nameErr = validateTreeName(treeName);
    if (nameErr) throw new BizException(nameErr);

    return this.lock.run('bind', async () => {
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

      const activeCount = await this.trees.count({
        where: [{ userAId: userId, status: 1 }, { userBId: userId, status: 1 }]
      });
      if (activeCount >= MAX_ACTIVE_TREES_PER_USER) {
        throw new BizException(`每人同时最多合种 ${MAX_ACTIVE_TREES_PER_USER} 棵小树，先完成或移栽一棵吧`);
      }

      const tree = this.trees.create({
        userAId: userId,
        userBId: partnerId,
        treeName: treeName.trim(),
        exp: 0,
        level: 1,
        status: 1,
        activeEvent: 'none',
        activeQuestionId: null,
        lastActorId: null,
        comboExpireAt: null
      });
      await this.trees.save(tree);
      const nick = await this.nickname(userId);
      await this.addLog(tree.id, userId, 'system', `${nick} 和 ${partner.nickname} 一起种下了「${tree.treeName}」，快快浇水发芽吧！`);
      return { treeId: tree.id, treeName: tree.treeName };
    });
  }

  async transplant(userId: string, treeId: number) {
    return this.lock.run(`tree:${treeId}`, async () => {
      const tree = await this.getTreeForUser(userId, treeId);
      if (tree.status === 3) throw new BizException('这棵小树已经在回忆温室里啦', 409);
      tree.status = 3;
      tree.activeEvent = 'none';
      tree.activeQuestionId = null;
      tree.comboExpireAt = null;
      tree.lastActorId = null;
      await this.trees.save(tree);
      await this.addLog(tree.id, userId, 'transplant', '你们把这棵小树移栽到了回忆温室，曾经的美好都会留在这里');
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
      const partnerId = t.userAId === userId ? t.userBId : t.userAId;
      const lastLog = await this.logs.findOne({ where: { treeId: t.id }, order: { id: 'DESC' } });
      result.push({
        treeId: t.id,
        treeName: t.treeName,
        exp: t.exp,
        level: t.level,
        levelName: STAGES.find((s) => s.level === t.level)?.name || '',
        days: this.daysOf(t),
        partnerId,
        partnerName: await this.nickname(partnerId),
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
    const partnerId = isA ? tree.userBId : tree.userAId;
    const [meUser, partnerUser] = await Promise.all([
      this.users.findOne({ where: { id: userId } }),
      this.users.findOne({ where: { id: partnerId } })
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
      const q = await this.questions.findOne({ where: { id: tree.activeQuestionId } });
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
        lastActorId: tree.lastActorId,
        comboExpireAt: comboAt ? comboAt.getTime() : null,
        comboActive: !!comboAt && comboAt.getTime() > now,
        me: { id: userId, nickname: meUser?.nickname || '我' },
        partner: { id: partnerId, nickname: partnerUser?.nickname || 'TA' }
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
      activeEvent: {
        type: tree.activeEvent,
        questionId: tree.activeEvent === 'treehole' ? tree.activeQuestionId : null
      },
      question,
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
  // 每日动作（浇水 / 施肥）与双人默契暴击
  // ---------------------------------------------------------------------------

  async action(userId: string, treeId: number, type: 'water' | 'fertilize') {
    return this.lock.run(`tree:${treeId}`, async () => {
      const tree = await this.getTreeForUser(userId, treeId);
      if (tree.status === 3) throw new BizException('这棵小树已移栽到回忆温室，无法继续操作');
      if (tree.status !== 1) throw new BizException('小树正在休眠中，暂时无法操作');

      const today = todayStr();
      let row = await this.daily.findOne({ where: { treeId: tree.id, userId, actionDate: today } });
      if (!row) {
        row = this.daily.create({ treeId: tree.id, userId, actionDate: today, waterCount: 0, fertilizeCount: 0 });
      }
      const limit = type === 'water' ? RULES.waterDailyLimit : RULES.fertilizeDailyLimit;
      const used = type === 'water' ? row.waterCount : row.fertilizeCount;
      if (used >= limit) {
        throw new BizException(type === 'water' ? '今日浇水次数已用完，明天再来吧～' : '今日施肥次数已用完，明天再来吧～');
      }

      const now = Date.now();
      const comboAt = toDate(tree.comboExpireAt);
      // 默契暴击：上一次操作是对方且在 2 小时窗口内（本人连续操作不触发）
      const isCrit = !!comboAt && comboAt.getTime() > now && !!tree.lastActorId && tree.lastActorId !== userId;
      const base = type === 'water' ? RULES.waterExp : RULES.fertilizeExp;
      const expToAdd = base + (isCrit ? RULES.comboExp : 0);

      const levelBefore = tree.level;
      const result = this.applyExp(tree, expToAdd);
      // 本次操作重新开启 2 小时默契窗口
      tree.lastActorId = userId;
      tree.comboExpireAt = new Date(now + RULES.comboWindowMs);

      if (type === 'water') row.waterCount = used + 1;
      else row.fertilizeCount = used + 1;
      await this.daily.save(row);
      await this.trees.save(tree);

      const label = type === 'water' ? '浇水' : '施肥';
      const nick = await this.nickname(userId);
      await this.addLog(
        tree.id,
        userId,
        isCrit ? 'combo' : 'action',
        isCrit ? `${nick} ${label}触发双人默契暴击，小树成长 +${expToAdd}` : `${nick} 给小树${label}了 (+${expToAdd})`
      );
      await this.logLevelUpIfNeeded(tree, result.leveledUp, levelBefore);

      return {
        exp: tree.exp,
        gained: expToAdd,
        isCrit,
        level: tree.level,
        leveledUp: result.leveledUp,
        levelName: STAGES.find((s) => s.level === tree.level)?.name || '',
        comboExpireAt: tree.comboExpireAt.getTime(),
        daily: {
          waterLeft: Math.max(0, RULES.waterDailyLimit - row.waterCount),
          fertilizeLeft: Math.max(0, RULES.fertilizeDailyLimit - row.fertilizeCount)
        }
      };
    });
  }

  /** 使用时光回溯露：恢复今日已用完的浇水、施肥次数各 1 次 */
  async useRewind(userId: string, treeId: number) {
    return this.lock.run(`tree:${treeId}`, async () => {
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

  async triggerEvent(userId: string, treeId: number, eventType: 'rainstorm' | 'caterpillar' | 'treehole', allowNonMember = false) {
    return this.lock.run(`tree:${treeId}`, async () => {
      let tree: CoupleTreeEntity;
      if (allowNonMember) {
        tree = await this.trees.findOne({ where: { id: Number(treeId) } });
        if (!tree) throw new BizException('小树不存在', 404);
      } else {
        tree = await this.getTreeForUser(userId, treeId);
      }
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
          await this.addLog(tree.id, null, 'event', '自动防雨棚生效，替你们挡住了突降暴雨');
          return { autoResolved: true, eventType, activeEvent: tree.activeEvent, umbrellaLeft: umbrellas.reduce((a, u) => a + u.quantity, 0) };
        }
      }

      if (eventType === 'treehole') {
        const q = await this.pickQuestion(tree);
        if (!q) throw new BizException('题库里的题目都被你们答完啦，等管理后台补充新题吧');
        tree.activeQuestionId = q.id;
      } else {
        tree.activeQuestionId = null;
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
    return this.lock.run(`tree:${treeId}`, async () => {
      const tree = await this.getTreeForUser(userId, treeId);
      if (tree.status !== 1) throw new BizException('小树不在正常合种状态');
      if (tree.activeEvent !== eventType) throw new BizException('当前没有这个突发事件待处理', 409);

      tree.activeEvent = 'none';
      tree.activeQuestionId = null;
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
    return this.lock.run(`tree:${treeId}`, async () => {
      const tree = await this.getTreeForUser(userId, treeId);
      if (tree.status !== 1) throw new BizException('小树不在正常合种状态');
      if (tree.activeEvent !== 'treehole' || tree.activeQuestionId !== Number(questionId)) {
        throw new BizException('这道树洞题已经结束啦，刷新看看新动态吧', 409);
      }
      const q = await this.questions.findOne({ where: { id: Number(questionId) } });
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
      }
      await this.trees.save(tree);

      const nick = await this.nickname(userId);
      if (!partnerAnsweredBefore) {
        await this.addLog(tree.id, userId, 'hole', `${nick} 完成了「树洞问答」，破冰成长 +${gained}`);
      } else {
        await this.addLog(tree.id, userId, 'hole', `${nick} 也回答了树洞问题，彼此的选择已解锁`);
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
    return this.lock.run(`tree:${treeId}`, async () => {
      const tree = await this.getTreeForUser(userId, treeId);
      if (tree.status !== 1) throw new BizException('小树不在正常合种状态');
      if (tree.activeEvent !== 'treehole' || tree.activeQuestionId !== Number(questionId)) {
        throw new BizException('这道树洞题已经结束啦', 409);
      }
      const inv = await this.userItems.findOne({ where: { treeId: tree.id, userId, itemId: ITEMS.peek } });
      if (!inv || inv.quantity <= 0) throw new BizException('还没有偷看答案卡，先去商城买一张吧', 402);

      const isA = tree.userAId === userId;
      const ans = await this.ensureAnswerRow(tree.id, Number(questionId));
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
  async skipHole(userId: string, treeId: number) {
    return this.lock.run(`tree:${treeId}`, async () => {
      const tree = await this.getTreeForUser(userId, treeId);
      if (tree.status !== 1) throw new BizException('小树不在正常合种状态');
      if (tree.activeEvent !== 'treehole' || !tree.activeQuestionId) throw new BizException('当前没有进行中的树洞问答', 409);
      const inv = await this.userItems.findOne({ where: { treeId: tree.id, userId, itemId: ITEMS.topic } });
      if (!inv || inv.quantity <= 0) throw new BizException('还没有话题锦囊，先去商城买一个吧', 402);

      const newQ = await this.pickQuestion(tree, tree.activeQuestionId);
      if (!newQ) throw new BizException('题库里暂时没有新题可换了，先答完这一题吧');

      inv.quantity -= 1;
      await this.userItems.save(inv);
      tree.activeQuestionId = newQ.id;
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
    return this.lock.run(`tree:${treeId}`, async () => {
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

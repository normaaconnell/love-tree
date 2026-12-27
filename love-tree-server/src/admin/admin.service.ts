import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThanOrEqual, Repository } from 'typeorm';
import { TreeHoleQuestionEntity } from '../entities/tree-hole-question.entity';
import { ShopItemEntity } from '../entities/shop-item.entity';
import { ShopOrderEntity } from '../entities/shop-order.entity';
import { CoupleTreeEntity } from '../entities/couple-tree.entity';
import { UserEntity } from '../entities/user.entity';
import { TreeLogEntity } from '../entities/tree-log.entity';
import { BizException } from '../common/biz.exception';
import { CONFIG, STAGES, levelForExp, startOfToday, todayStr } from '../config';
import { signToken } from '../common/token.util';
import { TreeService } from '../tree/tree.service';
import { ShopService } from '../shop/shop.service';
import { CompensateDto, ItemUpdateDto, QuestionDto } from '../dto';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(TreeHoleQuestionEntity) private readonly questions: Repository<TreeHoleQuestionEntity>,
    @InjectRepository(ShopItemEntity) private readonly items: Repository<ShopItemEntity>,
    @InjectRepository(ShopOrderEntity) private readonly orders: Repository<ShopOrderEntity>,
    @InjectRepository(CoupleTreeEntity) private readonly trees: Repository<CoupleTreeEntity>,
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    @InjectRepository(TreeLogEntity) private readonly logs: Repository<TreeLogEntity>,
    private readonly treeService: TreeService,
    private readonly shopService: ShopService
  ) {}

  // ---------------------------------------------------------------------------
  // 登录
  // ---------------------------------------------------------------------------

  login(username: string, password: string) {
    if (username !== CONFIG.adminUser || password !== CONFIG.adminPassword) {
      throw new BizException('账号或密码错误', 401);
    }
    return { token: signToken('admin', 'admin', 24), username };
  }

  // ---------------------------------------------------------------------------
  // 题库管理
  // ---------------------------------------------------------------------------

  async listQuestions(stage?: number, keyword?: string) {
    const qb = this.questions.createQueryBuilder('q').orderBy('q.id', 'ASC');
    if (stage) qb.andWhere('q.stage = :stage', { stage });
    if (keyword) qb.andWhere('q.question LIKE :kw', { kw: `%${keyword}%` });
    const rows = await qb.getMany();
    return rows.map((q) => this.toQuestion(q));
  }

  private toQuestion(q: TreeHoleQuestionEntity) {
    return {
      id: q.id,
      stage: q.stage,
      question: q.question,
      options: q.options,
      isActive: !!q.isActive,
      createdAt: q.createdAt,
      updatedAt: q.updatedAt
    };
  }

  private validateQuestion(dto: QuestionDto) {
    const q = (dto.question || '').trim();
    if (q.length < 4 || q.length > 255) throw new BizException('题目长度需在 4-255 字之间');
    const opts = (dto.options || []).map((o) => (o || '').trim()).filter(Boolean);
    if (opts.length < 2 || opts.length > 6) throw new BizException('选项数量需在 2-6 个之间');
    if (opts.some((o) => o.length > 60)) throw new BizException('单个选项不能超过 60 字');
    return { stage: dto.stage, question: q, options: opts };
  }

  async createQuestion(dto: QuestionDto) {
    const data = this.validateQuestion(dto);
    const maxRow = await this.questions
      .createQueryBuilder('q')
      .select('MAX(q.id)', 'max')
      .getRawOne();
    const id = Number(maxRow?.max || 0) + 1;
    const saved = await this.questions.save(
      this.questions.create({ id, ...data, isActive: dto.isActive !== false })
    );
    return this.toQuestion(saved);
  }

  async updateQuestion(id: number, dto: QuestionDto) {
    const row = await this.questions.findOne({ where: { id: Number(id) } });
    if (!row) throw new BizException('题目不存在', 404);
    const data = this.validateQuestion(dto);
    row.stage = data.stage;
    row.question = data.question;
    row.options = data.options;
    if (typeof dto.isActive === 'boolean') row.isActive = dto.isActive;
    const saved = await this.questions.save(row);
    return this.toQuestion(saved);
  }

  // ---------------------------------------------------------------------------
  // 商品管理
  // ---------------------------------------------------------------------------

  async listItems() {
    const rows = await this.items.find({ order: { sortOrder: 'ASC', id: 'ASC' } });
    return rows.map((i) => this.toItem(i));
  }

  private toItem(i: ShopItemEntity) {
    return {
      id: i.id,
      name: i.name,
      priceCents: i.priceCents,
      priceYuan: +(i.priceCents / 100).toFixed(2),
      expBonus: i.expBonus,
      category: i.category,
      dailyLimit: i.dailyLimit,
      description: i.description,
      isActive: !!i.isActive,
      sortOrder: i.sortOrder,
      updatedAt: i.updatedAt
    };
  }

  async updateItem(id: string, dto: ItemUpdateDto) {
    const row = await this.items.findOne({ where: { id } });
    if (!row) throw new BizException('道具不存在', 404);
    if (dto.name !== undefined) row.name = dto.name.trim();
    if (dto.priceCents !== undefined) row.priceCents = dto.priceCents;
    if (dto.expBonus !== undefined) row.expBonus = dto.expBonus;
    if (dto.category !== undefined) row.category = dto.category;
    if (dto.dailyLimit !== undefined) row.dailyLimit = dto.dailyLimit;
    if (dto.description !== undefined) row.description = dto.description;
    if (typeof dto.isActive === 'boolean') row.isActive = dto.isActive;
    if (dto.sortOrder !== undefined) row.sortOrder = dto.sortOrder;
    if (row.priceCents < 0) throw new BizException('价格不能为负数');
    const saved = await this.items.save(row);
    return this.toItem(saved);
  }

  // ---------------------------------------------------------------------------
  // 订单查询与补发
  // ---------------------------------------------------------------------------

  async listOrders(filter: { buyerId?: string; orderNo?: string; channel?: string; status?: number; page?: number; pageSize?: number }) {
    const page = Math.max(1, Number(filter.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(filter.pageSize) || 20));
    const qb = this.orders.createQueryBuilder('o').orderBy('o.createdAt', 'DESC').addOrderBy('o.orderNo', 'DESC');
    if (filter.buyerId) qb.andWhere('o.buyer_id = :buyerId', { buyerId: filter.buyerId });
    if (filter.orderNo) qb.andWhere('o.order_no LIKE :orderNo', { orderNo: `%${filter.orderNo}%` });
    if (filter.channel) qb.andWhere('o.pay_channel = :channel', { channel: filter.channel });
    if (filter.status !== undefined && filter.status !== null && !isNaN(Number(filter.status))) {
      qb.andWhere('o.status = :status', { status: Number(filter.status) });
    }
    const total = await qb.getCount();
    const rows = await qb.skip((page - 1) * pageSize).take(pageSize).getMany();
    const items = await this.items.find();
    const itemMap = new Map(items.map((i) => [i.id, i.name]));
    return {
      page,
      pageSize,
      total,
      list: rows.map((o) => ({
        orderNo: o.orderNo,
        treeId: o.treeId,
        buyerId: o.buyerId,
        itemId: o.itemId,
        itemName: itemMap.get(o.itemId) || o.itemId,
        amountCents: o.amountCents,
        amountYuan: +(o.amountCents / 100).toFixed(2),
        payChannel: o.payChannel,
        status: o.status,
        transactionId: o.transactionId,
        paidAt: o.paidAt,
        remark: o.remark,
        createdAt: o.createdAt
      }))
    };
  }

  async compensate(dto: CompensateDto) {
    const tree = await this.trees.findOne({ where: { id: Number(dto.treeId) } });
    if (!tree) throw new BizException('小树不存在', 404);
    if (!dto.itemId && !dto.exp) throw new BizException('请至少填写要补发的道具或成长值');

    const buyerId = dto.buyerId || tree.userAId;
    if (buyerId !== tree.userAId && buyerId !== tree.userBId) throw new BizException('被补发用户不是这棵树的合种人');
    const reason = (dto.reason || '').trim() || '客诉补发';

    const result: any = { treeId: tree.id, buyerId, reason };
    if (dto.itemId) {
      const item = await this.items.findOne({ where: { id: dto.itemId } });
      if (!item) throw new BizException('要补发的道具不存在', 404);
      result.gift = await this.shopService.compensateGift(tree.id, buyerId, item.id, reason);
    }
    if (dto.exp) {
      result.exp = await this.shopService.compensateExp(tree.id, dto.exp, reason);
    }
    return result;
  }

  // ---------------------------------------------------------------------------
  // 树列表 / 触发事件
  // ---------------------------------------------------------------------------

  async listTrees(filter: { keyword?: string; status?: number; page?: number; pageSize?: number }) {
    const page = Math.max(1, Number(filter.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(filter.pageSize) || 20));
    const qb = this.trees.createQueryBuilder('t').orderBy('t.id', 'DESC');
    if (filter.status !== undefined && filter.status !== null && !isNaN(Number(filter.status))) {
      qb.andWhere('t.status = :status', { status: Number(filter.status) });
    }
    if (filter.keyword) {
      const kw = `%${filter.keyword}%`;
      const matchedUsers = await this.users
        .createQueryBuilder('u')
        .where('u.nickname LIKE :kw OR u.id LIKE :kw', { kw })
        .take(100)
        .getMany();
      const ids = matchedUsers.map((u) => u.id);
      if (ids.length > 0) {
        qb.andWhere('(t.tree_name LIKE :kw OR t.user_a_id IN (:...ids) OR t.user_b_id IN (:...ids))', { kw, ids });
      } else {
        qb.andWhere('t.tree_name LIKE :kw', { kw });
      }
    }
    const total = await qb.getCount();
    const rows = await qb.skip((page - 1) * pageSize).take(pageSize).getMany();
    const list = [];
    for (const t of rows) {
      list.push({
        id: t.id,
        treeName: t.treeName,
        userAId: t.userAId,
        userAName: await this.treeService.nickname(t.userAId),
        userBId: t.userBId,
        userBName: await this.treeService.nickname(t.userBId),
        exp: t.exp,
        level: t.level,
        levelName: STAGES.find((s) => s.level === t.level)?.name || '',
        status: t.status,
        activeEvent: t.activeEvent,
        activeQuestionId: t.activeQuestionId,
        lastActorId: t.lastActorId,
        comboExpireAt: t.comboExpireAt,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt
      });
    }
    return { page, pageSize, total, list };
  }

  async triggerEvent(treeId: number, eventType: 'rainstorm' | 'caterpillar' | 'treehole') {
    return this.treeService.triggerEvent('admin', treeId, eventType, true);
  }

  // ---------------------------------------------------------------------------
  // 数据看板
  // ---------------------------------------------------------------------------

  async overview() {
    const todayStart = startOfToday();
    const weekStart = new Date(todayStart.getTime() - 6 * 24 * 60 * 60 * 1000);

    const [totalUsers, totalTrees, activeTrees, greenhouseTrees, todayBinds, todayOrdersCount] = await Promise.all([
      this.users.count(),
      this.trees.count(),
      this.trees.count({ where: { status: 1 } }),
      this.trees.count({ where: { status: 3 } }),
      this.trees.count({ where: { createdAt: MoreThanOrEqual(todayStart) } }),
      this.orders.count({ where: { status: 1, createdAt: MoreThanOrEqual(todayStart) } })
    ]);

    const allPaid = await this.orders.find({ where: { status: 1 } });
    const paid = allPaid.filter((o) => o.payChannel !== 'admin_gift');
    const revenueCents = paid.reduce((a, o) => a + o.amountCents, 0);
    const todayRevenueCents = paid.filter((o) => new Date(o.createdAt).getTime() >= todayStart.getTime()).reduce((a, o) => a + o.amountCents, 0);
    const buyers = new Set(paid.map((o) => o.buyerId));
    const arppu = buyers.size > 0 ? +(revenueCents / buyers.size / 100).toFixed(2) : 0;

    const items = await this.items.find();
    const itemNames = new Map(items.map((i) => [i.id, i.name]));
    const rankMap = new Map<string, { itemId: string; name: string; count: number; amountCents: number }>();
    for (const o of paid) {
      const cur = rankMap.get(o.itemId) || { itemId: o.itemId, name: itemNames.get(o.itemId) || o.itemId, count: 0, amountCents: 0 };
      cur.count += 1;
      cur.amountCents += o.amountCents;
      rankMap.set(o.itemId, cur);
    }
    const itemsRanking = [...rankMap.values()].sort((a, b) => b.count - a.count || b.amountCents - a.amountCents);

    const weekLogs = await this.logs.find({
      where: { createdAt: MoreThanOrEqual(weekStart), type: In(['action', 'combo', 'hole', 'event']) }
    });
    const weekTrees = await this.trees.find({ where: { createdAt: MoreThanOrEqual(weekStart) } });
    const weekOrders = await this.orders.find({ where: { status: 1, createdAt: MoreThanOrEqual(weekStart) } });

    const dailyTrend = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(todayStart.getTime() - i * 24 * 60 * 60 * 1000);
      const date = todayStr(d);
      const dayStart = d.getTime();
      const dayEnd = dayStart + 24 * 60 * 60 * 1000;
      dailyTrend.push({
        date,
        binds: weekTrees.filter((t) => new Date(t.createdAt).getTime() >= dayStart && new Date(t.createdAt).getTime() < dayEnd).length,
        activeActions: weekLogs.filter((l) => new Date(l.createdAt).getTime() >= dayStart && new Date(l.createdAt).getTime() < dayEnd).length,
        paidOrders: weekOrders.filter((o) => new Date(o.createdAt).getTime() >= dayStart && new Date(o.createdAt).getTime() < dayEnd).length,
        revenueCents: weekOrders
          .filter((o) => o.payChannel !== 'admin_gift' && new Date(o.createdAt).getTime() >= dayStart && new Date(o.createdAt).getTime() < dayEnd)
          .reduce((a, o) => a + o.amountCents, 0)
      });
    }
    const todayTrend = dailyTrend[dailyTrend.length - 1];

    return {
      cards: {
        totalUsers,
        totalTrees,
        activeTrees,
        greenhouseTrees,
        todayBinds,
        todayActions: todayTrend.activeActions,
        todayOrders: todayOrdersCount,
        todayRevenueCents,
        revenueCents,
        arppu,
        paidBuyers: buyers.size,
        paidOrders: paid.length
      },
      itemsRanking,
      dailyTrend
    };
  }
}

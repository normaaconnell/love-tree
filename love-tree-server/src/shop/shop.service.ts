import { Injectable } from '@nestjs/common';
import { MoreThanOrEqual, Not } from 'typeorm';
import { randomBytes } from 'crypto';
import { ShopItemEntity } from '../entities/shop-item.entity';
import { ShopOrderEntity } from '../entities/shop-order.entity';
import { CoupleTreeEntity } from '../entities/couple-tree.entity';
import { UserItemEntity } from '../entities/user-item.entity';
import { BizException } from '../common/biz.exception';
import { LockService } from '../common/lock.service';
import { CompensateDto } from '../dto';
import { TreeService } from '../tree/tree.service';
import { CONFIG, EFFECT_ITEMS, INVENTORY_ITEMS, ITEMS, MAX_EXP, RULES, STAGES, levelForExp, startOfToday } from '../config';

@Injectable()
export class ShopService {
  private get items() { return this.lock.repo(ShopItemEntity); }
  private get orders() { return this.lock.repo(ShopOrderEntity); }
  private get trees() { return this.lock.repo(CoupleTreeEntity); }
  private get userItems() { return this.lock.repo(UserItemEntity); }

  constructor(
    private readonly treeService: TreeService,
    private readonly lock: LockService
  ) {}

  // ---------------------------------------------------------------------------
  // 商城列表
  // ---------------------------------------------------------------------------

  async listItems(userId: string) {
    const items = await this.items.find({ where: { isActive: true }, order: { sortOrder: 'ASC', id: 'ASC' } });
    const counts = await this.orders.createQueryBuilder('o')
      .select('o.itemId', 'itemId').addSelect('COUNT(*)', 'total')
      .where({ buyerId: userId, status: 1, paidAt: MoreThanOrEqual(startOfToday()), payChannel: Not('admin_gift') })
      .groupBy('o.itemId').getRawMany<{ itemId: string; total: string }>();
    const bought = new Map(counts.map(row => [row.itemId, Number(row.total)]));
    const list = [];
    for (const item of items) {
      const todayBought = bought.get(item.id) ?? 0;
      list.push({
        id: item.id,
        name: item.name,
        priceCents: item.priceCents,
        priceYuan: +(item.priceCents / 100).toFixed(2),
        expBonus: item.expBonus,
        category: item.category,
        dailyLimit: item.dailyLimit,
        todayBought,
        remaining: item.dailyLimit > 0 ? Math.max(0, item.dailyLimit - todayBought) : null,
        description: item.description,
        sortOrder: item.sortOrder
      });
    }
    return list;
  }

  async countTodayPaid(buyerId: string, itemId: string): Promise<number> {
    return this.orders.count({
      where: { buyerId, itemId, status: 1, payChannel: Not('admin_gift'), paidAt: MoreThanOrEqual(startOfToday()) }
    });
  }

  private snapshot(item: ShopItemEntity, priceCents = item.priceCents) {
    const { id, name, category, expBonus, dailyLimit } = item;
    return { id, name, category, expBonus, dailyLimit, priceCents };
  }

  private genOrderNo(prefix = 'LT'): string {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    const ts = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
    return `${prefix}${ts}${randomBytes(3).toString('hex').toUpperCase()}`;
  }

  // ---------------------------------------------------------------------------
  // 下单（返回支付参数；生产环境替换为微信统一下单 / H5 支付签名）
  // ---------------------------------------------------------------------------

  async createOrder(userId: string, treeId: number, itemId: string, channel: 'wx_h5' | 'wx_mini' | 'alipay' = 'wx_h5') {
    if (CONFIG.nodeEnv === 'production') throw new BizException('正式支付尚未接入', 503);
    return this.lock.run({ treeId, users: [userId] }, async () => {
      const tree = await this.treeService.getTreeForUser(userId, treeId);
      if (tree.status !== 1) throw new BizException('小树不在正常合种状态，暂时无法购买道具');

      const item = await this.items.findOne({ where: { id: itemId } });
      if (!item || !item.isActive) throw new BizException('这个道具暂时买不到啦', 404);

      if (item.dailyLimit > 0) {
        const bought = await this.countTodayPaid(userId, item.id);
        if (bought >= item.dailyLimit) {
          throw new BizException(`「${item.name}」每日限购 ${item.dailyLimit} 次，今天已经买满啦，明天再来吧`, 429);
        }
      }

      const order = this.orders.create({
        orderNo: this.genOrderNo('LT'),
        treeId: tree.id,
        buyerId: userId,
        itemId: item.id,
        itemSnapshot: this.snapshot(item),
        amountCents: item.priceCents,
        payChannel: channel,
        status: 0,
        transactionId: null,
        paidAt: null,
        remark: ''
      });
      await this.orders.save(order);

      return {
        orderNo: order.orderNo,
        amountCents: order.amountCents,
        amountYuan: +(order.amountCents / 100).toFixed(2),
        payChannel: channel,
        item: { id: item.id, name: item.name, expBonus: item.expBonus, category: item.category },
        // 演示/灰度环境：支付参数为 mock，前端拉起支付后调用 /api/pay/mock-notify 模拟微信支付回调
        // 生产环境：这里返回 wx.requestPayment / JSAPI 所需的 timeStamp、nonceStr、package、signType、paySign
        payParams: {
          mock: true,
          orderNo: order.orderNo,
          mockNotifyUrl: '/api/pay/mock-notify'
        }
      };
    });
  }

  // ---------------------------------------------------------------------------
  // 支付回调（幂等）：Mock 通道，前端支付成功后回跳调用
  // ---------------------------------------------------------------------------

  async mockNotify(userId: string, orderNo: string) {
    if (CONFIG.nodeEnv === 'production') throw new BizException('模拟支付已关闭', 403);
    const target = await this.orders.findOneBy({ orderNo });
    if (!target) throw new BizException('订单不存在', 404);
    if (target.buyerId !== userId) throw new BizException('无权操作他人订单', 403);
    return this.lock.run({ treeId: target.treeId, users: [userId] }, async () => {
      const order = await this.orders.findOne({ where: { orderNo } });
      if (!order) throw new BizException('订单不存在', 404);
      if (order.buyerId !== userId) throw new BizException('无权操作他人订单', 403);

      // 幂等：已支付订单直接返回，不重复发奖
      if (order.status === 1) {
        return { orderNo, alreadyPaid: true, status: 1, itemId: order.itemId };
      }
      if (order.status === 3) throw new BizException('订单已取消', 409);
      if (order.status === 2) throw new BizException('订单已退款，无法支付', 409);

      const item = order.itemSnapshot;
      if (!item) throw new BizException('订单缺少商品快照，请联系客服', 409);

      // 支付成功前再校验一次限购（防止并发下单绕过）
      if (item.dailyLimit > 0) {
        const bought = await this.countTodayPaid(order.buyerId, item.id);
        if (bought >= item.dailyLimit) {
          throw new BizException(`「${item.name}」每日限购 ${item.dailyLimit} 次，今天已经买满啦`, 429);
        }
      }

      order.status = 1;
      order.transactionId = `MOCK-${order.orderNo}`;
      order.paidAt = new Date();
      await this.orders.save(order);

      const effect = await this.applyItemEffect(order);
      return { orderNo, alreadyPaid: false, status: 1, itemId: order.itemId, effect };
    });
  }

  // ---------------------------------------------------------------------------
  // 道具生效（下单回调 / 管理端补发共用）
  // ---------------------------------------------------------------------------

  private async applyItemEffect(order: ShopOrderEntity) {
    const tree = await this.trees.findOne({ where: { id: order.treeId } });
    if (!tree || tree.status !== 1) throw new BizException('小树不在正常合种状态', 409);
    const item = order.itemSnapshot;
    if (!item) throw new BizException('道具不存在', 404);
    const itemName = item.name;
    const expBonus = item.expBonus;

    let expGained = 0;
    if (expBonus > 0) {
      const before = tree.exp;
      tree.exp = Math.min(MAX_EXP, tree.exp + expBonus);
      tree.level = levelForExp(tree.exp);
      expGained = tree.exp - before;
      await this.trees.save(tree);
    }

    const isInventory = item.category === 'inventory' || (INVENTORY_ITEMS as readonly string[]).includes(item.id);
    if (isInventory) {
      let inv = await this.userItems.findOne({ where: { treeId: tree.id, userId: order.buyerId, itemId: order.itemId } });
      if (!inv) inv = this.userItems.create({ treeId: tree.id, userId: order.buyerId, itemId: order.itemId, quantity: 0 });
      inv.quantity += 1;
      await this.userItems.save(inv);
    }

    const nick = await this.treeService.nickname(order.buyerId);
    const isGift = order.payChannel === 'admin_gift';
    if (EFFECT_ITEMS.includes(order.itemId as any)) {
      await this.treeService.addLog(tree.id, order.buyerId, 'effect', `${nick} 为你们送出了「${itemName}」，一起看这场浪漫吧`, { itemId: order.itemId });
    } else if (isGift) {
      await this.treeService.addLog(tree.id, order.buyerId, 'shop', `客服为 ${nick} 补发了「${itemName}」${expGained > 0 ? `，小树成长 +${expGained}` : ''}`);
    } else {
      await this.treeService.addLog(tree.id, order.buyerId, 'shop', `${nick} 获得了「${itemName}」${expGained > 0 ? `，小树成长 +${expGained}` : ''}`);
    }

    return {
      expGained,
      exp: tree.exp,
      level: tree.level,
      levelName: STAGES.find((s) => s.level === tree.level)?.name || '',
      itemId: order.itemId,
      inventory: isInventory
    };
  }

  async compensate(dto: CompensateDto) {
    return this.lock.run({ treeId: dto.treeId }, async () => {
      const tree = await this.trees.findOne({ where: { id: Number(dto.treeId) } });
      if (!tree) throw new BizException('小树不存在', 404);
      if (tree.status !== 1) throw new BizException('小树不在正常合种状态', 409);
      if (!dto.itemId && !dto.exp) throw new BizException('请至少填写要补发的道具或成长值');

      const buyerId = dto.buyerId || tree.userAId;
      if (buyerId !== tree.userAId && buyerId !== tree.userBId) throw new BizException('被补发用户不是这棵树的合种人');
      const reason = (dto.reason || '').trim() || '客诉补发';

      const result: any = { treeId: tree.id, buyerId, reason };
      if (dto.itemId) {
        const item = await this.items.findOne({ where: { id: dto.itemId } });
        if (!item) throw new BizException('要补发的道具不存在', 404);
        result.gift = await this.compensateGift(tree.id, buyerId, item, reason);
      }
      if (dto.exp) {
        result.exp = await this.compensateExp(tree.id, dto.exp, reason);
      }
      return result;
    });
  }

  /** 管理端：补发道具（写 admin_gift 审计订单并立即生效） */
  private async compensateGift(treeId: number, buyerId: string, item: ShopItemEntity, reason: string) {
    const order = this.orders.create({
      orderNo: this.genOrderNo('ADM'),
      treeId,
      buyerId,
      itemId: item.id,
      itemSnapshot: this.snapshot(item, 0),
      amountCents: 0,
      payChannel: 'admin_gift',
      status: 1,
      transactionId: null,
      paidAt: new Date(),
      remark: reason || '客诉补发'
    });
    await this.orders.save(order);
    const effect = await this.applyItemEffect(order);
    return { orderNo: order.orderNo, ...effect };
  }

  /** 管理端：补发成长值 */
  private async compensateExp(treeId: number, amount: number, reason: string) {
    const tree = await this.trees.findOne({ where: { id: treeId } });
    if (!tree || tree.status !== 1) throw new BizException('小树不在正常合种状态', 409);
    const before = tree.exp;
    tree.exp = Math.min(MAX_EXP, tree.exp + amount);
    tree.level = levelForExp(tree.exp);
    await this.trees.save(tree);
    const gained = tree.exp - before;
    await this.treeService.addLog(tree.id, null, 'shop', `客服为你们补发了成长值 +${gained}${reason ? `（${reason}）` : ''}`);
    return { exp: tree.exp, gained, level: tree.level };
  }
}

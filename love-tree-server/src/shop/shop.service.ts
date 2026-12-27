import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { randomBytes } from 'crypto';
import { ShopItemEntity } from '../entities/shop-item.entity';
import { ShopOrderEntity } from '../entities/shop-order.entity';
import { CoupleTreeEntity } from '../entities/couple-tree.entity';
import { UserItemEntity } from '../entities/user-item.entity';
import { BizException } from '../common/biz.exception';
import { LockService } from '../common/lock.service';
import { TreeService } from '../tree/tree.service';
import { EFFECT_ITEMS, INVENTORY_ITEMS, ITEMS, MAX_EXP, RULES, STAGES, levelForExp, startOfToday } from '../config';

@Injectable()
export class ShopService {
  constructor(
    @InjectRepository(ShopItemEntity) private readonly items: Repository<ShopItemEntity>,
    @InjectRepository(ShopOrderEntity) private readonly orders: Repository<ShopOrderEntity>,
    @InjectRepository(CoupleTreeEntity) private readonly trees: Repository<CoupleTreeEntity>,
    @InjectRepository(UserItemEntity) private readonly userItems: Repository<UserItemEntity>,
    private readonly treeService: TreeService,
    private readonly lock: LockService
  ) {}

  // ---------------------------------------------------------------------------
  // 商城列表
  // ---------------------------------------------------------------------------

  async listItems(userId: string) {
    const items = await this.items.find({ where: { isActive: true }, order: { sortOrder: 'ASC', id: 'ASC' } });
    const list = [];
    for (const item of items) {
      const todayBought = await this.countTodayPaid(userId, item.id);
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
      where: { buyerId, itemId, status: 1, createdAt: MoreThanOrEqual(startOfToday()) }
    });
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
    return this.lock.run(`tree:${treeId}`, async () => {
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
    return this.lock.run(`order:${orderNo}`, async () => {
      const order = await this.orders.findOne({ where: { orderNo } });
      if (!order) throw new BizException('订单不存在', 404);
      if (order.buyerId !== userId) throw new BizException('无权操作他人订单', 403);

      // 幂等：已支付订单直接返回，不重复发奖
      if (order.status === 1) {
        return { orderNo, alreadyPaid: true, status: 1, itemId: order.itemId };
      }
      if (order.status === 2) throw new BizException('订单已退款，无法支付', 409);

      const item = await this.items.findOne({ where: { id: order.itemId } });
      if (!item) throw new BizException('订单对应的道具已不存在', 404);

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

  async applyItemEffect(order: Pick<ShopOrderEntity, 'treeId' | 'buyerId' | 'itemId' | 'orderNo' | 'payChannel'>) {
    const tree = await this.trees.findOne({ where: { id: order.treeId } });
    if (!tree) return { expGained: 0, exp: 0, level: 1 };
    const item = await this.items.findOne({ where: { id: order.itemId } });
    const itemName = item?.name || order.itemId;
    const expBonus = item?.expBonus || 0;

    let expGained = 0;
    if (expBonus > 0) {
      const before = tree.exp;
      tree.exp = Math.min(MAX_EXP, tree.exp + expBonus);
      tree.level = levelForExp(tree.exp);
      expGained = tree.exp - before;
      await this.trees.save(tree);
    }

    const isInventory = item ? item.category === 'inventory' || (INVENTORY_ITEMS as readonly string[]).includes(item.id) : false;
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

  /** 管理端：补发道具（写 admin_gift 审计订单并立即生效） */
  async compensateGift(treeId: number, buyerId: string, itemId: string, reason: string) {
    return this.lock.run(`tree:${treeId}`, async () => {
      const order = this.orders.create({
        orderNo: this.genOrderNo('ADM'),
        treeId,
        buyerId,
        itemId,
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
    });
  }

  /** 管理端：补发成长值 */
  async compensateExp(treeId: number, amount: number, reason: string) {
    return this.lock.run(`tree:${treeId}`, async () => {
      const tree = await this.trees.findOne({ where: { id: treeId } });
      if (!tree) throw new BizException('小树不存在', 404);
      const before = tree.exp;
      tree.exp = Math.min(MAX_EXP, tree.exp + amount);
      tree.level = levelForExp(tree.exp);
      await this.trees.save(tree);
      const gained = tree.exp - before;
      await this.treeService.addLog(tree.id, null, 'shop', `客服为你们补发了成长值 +${gained}${reason ? `（${reason}）` : ''}`);
      return { exp: tree.exp, gained, level: tree.level };
    });
  }
}

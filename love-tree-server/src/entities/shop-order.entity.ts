import { Entity, PrimaryColumn, Column, CreateDateColumn, Index } from 'typeorm';

@Entity('shop_orders')
@Index('idx_buyer', ['buyerId'])
@Index('idx_tree', ['treeId'])
@Index('idx_buyer_item_paid', ['buyerId', 'itemId', 'paidAt'])
export class ShopOrderEntity {
  @PrimaryColumn({ name: 'order_no', type: 'varchar', length: 64 })
  orderNo: string;

  @Column({ name: 'tree_id', type: 'int' })
  treeId: number;

  @Column({ name: 'buyer_id', type: 'varchar', length: 64 })
  buyerId: string;

  @Column({ name: 'item_id', type: 'varchar', length: 32 })
  itemId: string;

  @Column({ name: 'item_snapshot', type: 'jsonb', nullable: true })
  itemSnapshot: {
    id: string; name: string; category: string; expBonus: number; dailyLimit: number; priceCents: number;
  } | null;

  @Column({ name: 'amount_cents', type: 'int' })
  amountCents: number;

  @Column({ name: 'pay_channel', type: 'varchar', length: 16 })
  payChannel: string;

  @Column({ type: 'int', default: 0 })
  status: number;

  @Column({ name: 'transaction_id', type: 'varchar', length: 128, nullable: true, unique: true })
  transactionId: string | null;

  @Column({ name: 'paid_at', type: 'timestamptz', nullable: true })
  paidAt: Date | null;

  @Column({ type: 'varchar', length: 255, default: '' })
  remark: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

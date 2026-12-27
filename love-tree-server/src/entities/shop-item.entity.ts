import { Entity, PrimaryColumn, Column, UpdateDateColumn } from 'typeorm';

@Entity('shop_items')
export class ShopItemEntity {
  @PrimaryColumn({ type: 'varchar', length: 32 })
  id: string;

  @Column({ type: 'varchar', length: 64 })
  name: string;

  @Column({ name: 'price_cents', type: 'int' })
  priceCents: number;

  @Column({ name: 'exp_bonus', type: 'int', default: 0 })
  expBonus: number;

  @Column({ type: 'varchar', length: 16, default: 'inventory' })
  category: string;

  @Column({ name: 'daily_limit', type: 'int', default: 0 })
  dailyLimit: number;

  @Column({ type: 'varchar', length: 255, default: '' })
  description: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

import { Entity, PrimaryGeneratedColumn, Column, Unique, UpdateDateColumn } from 'typeorm';

@Entity('user_items')
@Unique('uk_tree_user_item', ['treeId', 'userId', 'itemId'])
export class UserItemEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'tree_id', type: 'int' })
  treeId: number;

  @Column({ name: 'user_id', type: 'varchar', length: 64 })
  userId: string;

  @Column({ name: 'item_id', type: 'varchar', length: 32 })
  itemId: string;

  @Column({ type: 'int', default: 0 })
  quantity: number;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

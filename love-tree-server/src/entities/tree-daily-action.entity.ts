import { Entity, PrimaryGeneratedColumn, Column, Unique } from 'typeorm';

@Entity('tree_daily_actions')
@Unique('uk_tree_user_date', ['treeId', 'userId', 'actionDate'])
export class TreeDailyActionEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'tree_id', type: 'int' })
  treeId: number;

  @Column({ name: 'user_id', type: 'varchar', length: 64 })
  userId: string;

  @Column({ name: 'action_date', type: 'varchar', length: 10 })
  actionDate: string;

  @Column({ name: 'water_count', type: 'int', default: 0 })
  waterCount: number;

  @Column({ name: 'fertilize_count', type: 'int', default: 0 })
  fertilizeCount: number;
}

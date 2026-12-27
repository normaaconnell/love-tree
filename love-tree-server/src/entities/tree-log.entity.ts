import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index } from 'typeorm';

@Entity('tree_logs')
@Index('idx_tree_id', ['treeId', 'id'])
export class TreeLogEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'tree_id', type: 'int' })
  treeId: number;

  @Column({ name: 'actor_id', type: 'varchar', length: 64, nullable: true })
  actorId: string | null;

  @Column({ type: 'varchar', length: 16, default: 'system' })
  type: string;

  @Column({ type: 'varchar', length: 255 })
  content: string;

  @Column({ name: 'payload_json', type: 'simple-json', nullable: true })
  payload: Record<string, any> | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt: Date;
}

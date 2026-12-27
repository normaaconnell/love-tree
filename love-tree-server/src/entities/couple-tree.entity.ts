import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('couple_trees')
export class CoupleTreeEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'user_a_id', type: 'varchar', length: 64 })
  userAId: string;

  @Column({ name: 'user_b_id', type: 'varchar', length: 64, nullable: true })
  userBId: string | null;

  @Column({ name: 'tree_name', type: 'varchar', length: 32, default: '我们的约定树' })
  treeName: string;

  @Column({ type: 'int', default: 0 })
  exp: number;

  @Column({ type: 'int', default: 1 })
  level: number;

  @Column({ type: 'int', default: 1 })
  status: number;

  @Column({ name: 'active_event', type: 'varchar', length: 32, default: 'none' })
  activeEvent: string;

  @Column({ name: 'active_question_id', type: 'int', nullable: true })
  activeQuestionId: number | null;

  @Column({ name: 'question_snapshot', type: 'jsonb', nullable: true })
  questionSnapshot: { id: number; stage: number; question: string; options: string[] } | null;

  @Column({ name: 'last_actor_id', type: 'varchar', length: 64, nullable: true })
  lastActorId: string | null;

  @Column({ name: 'combo_expire_at', type: 'timestamptz', nullable: true })
  comboExpireAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

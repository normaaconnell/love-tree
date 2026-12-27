import { Entity, PrimaryGeneratedColumn, Column, Unique, CreateDateColumn } from 'typeorm';

@Entity('tree_hole_answers')
@Unique('uk_tree_q', ['treeId', 'questionId'])
export class TreeHoleAnswerEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'tree_id', type: 'int' })
  treeId: number;

  @Column({ name: 'question_id', type: 'int' })
  questionId: number;

  @Column({ name: 'user_a_choice', type: 'int', nullable: true })
  userAChoice: number | null;

  @Column({ name: 'user_b_choice', type: 'int', nullable: true })
  userBChoice: number | null;

  @Column({ name: 'a_peeked', type: 'boolean', default: false })
  aPeeked: boolean;

  @Column({ name: 'b_peeked', type: 'boolean', default: false })
  bPeeked: boolean;

  @Column({ name: 'a_answered_at', type: 'timestamptz', nullable: true })
  aAnsweredAt: Date | null;

  @Column({ name: 'b_answered_at', type: 'timestamptz', nullable: true })
  bAnsweredAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

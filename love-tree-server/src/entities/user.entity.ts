import { Entity, PrimaryColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('users')
export class UserEntity {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  id: string;

  @Column({ type: 'varchar', length: 64 })
  nickname: string;

  @Column({ type: 'varchar', length: 255, default: '' })
  avatar: string;

  @Column({ name: 'is_verified', type: 'boolean', default: false })
  isVerified: boolean;

  /** 在线积分余额 */
  @Column({ name: 'points', type: 'int', default: 0 })
  points: number;

  /** 今日已获得的在线积分（配合 points_date 每日重置） */
  @Column({ name: 'points_today', type: 'int', default: 0 })
  pointsToday: number;

  @Column({ name: 'points_date', type: 'date', nullable: true })
  pointsDate: string | null;

  /** 每日首次进入游戏奖励的领取日期（YYYY-MM-DD，不等于今天则下次心跳补发） */
  @Column({ name: 'points_bonus_date', type: 'date', nullable: true })
  pointsBonusDate: string | null;

  /** 上一次在线心跳时间（用于计算两次心跳之间的在线时长） */
  @Column({ name: 'points_heartbeat_at', type: 'timestamptz', nullable: true })
  pointsHeartbeatAt: Date | null;

  /** 积分进度（不足 1 积分的部分）：1 积分 = 600 单位，在线 1 秒 +10，离线 1 秒 +1 */
  @Column({ name: 'points_progress', type: 'int', default: 0 })
  pointsProgress: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

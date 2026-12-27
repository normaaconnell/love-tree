import { Injectable } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';
import { DataSource, EntityManager, EntityTarget } from 'typeorm';
import { CoupleTreeEntity } from '../entities/couple-tree.entity';
import { UserEntity } from '../entities/user.entity';

interface Resources {
  treeId?: number;
  /** 需要同时锁定的多棵树（如合并两棵个人树时） */
  treeIds?: number[];
  users?: string[];
}

@Injectable()
export class LockService {
  private readonly current = new AsyncLocalStorage<EntityManager>();

  constructor(private readonly db: DataSource) {}

  repo<T extends object>(entity: EntityTarget<T>) {
    return (this.current.getStore() ?? this.db.manager).getRepository(entity);
  }

  run<T>({ treeId, treeIds = [], users = [] }: Resources, fn: () => Promise<T>): Promise<T> {
    const execute = (manager: EntityManager) => this.current.run(manager, async () => {
      // 所有实例按相同顺序锁定用户与树。订单状态和道具都在取得树锁后读取。
      const lock = { mode: 'pessimistic_write' } as const;
      for (const id of [...new Set(users)].sort()) {
        await manager.findOne(UserEntity, { where: { id }, lock });
      }
      const ids = [...new Set([...treeIds, ...(treeId != null ? [treeId] : [])])].sort((a, b) => a - b);
      for (const id of ids) {
        await manager.findOne(CoupleTreeEntity, { where: { id }, lock });
      }
      return fn();
    });
    return this.db.transaction('READ COMMITTED', execute);
  }
}

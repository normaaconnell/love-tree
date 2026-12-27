import { Injectable } from '@nestjs/common';

/**
 * 进程内串行锁。
 * - 开发/单实例（SQLite 单写连接）下对所有树写操作串行化，避免双人并发点击造成成长值错乱、重复扣费、重复回调发奖。
 * - 生产多实例部署时：把 run() 替换为 Redis 分布式锁（key = lock:tree:{treeId}，SET NX PX + Lua 释放），接口语义不变。
 */
@Injectable()
export class LockService {
  private tail: Promise<any> = Promise.resolve();

  run<T>(_key: string, fn: () => Promise<T>): Promise<T> {
    const next = this.tail.then(fn, fn);
    this.tail = next.catch(() => undefined);
    return next;
  }
}

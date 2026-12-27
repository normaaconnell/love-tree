import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHash } from 'crypto';
import { UserEntity } from '../entities/user.entity';
import { BizException } from '../common/biz.exception';
import { CONFIG } from '../config';
import { signToken } from '../common/token.util';
import { hasSensitiveWord } from '../common/sensitive';

@Injectable()
export class AuthService {
  constructor(@InjectRepository(UserEntity) private readonly users: Repository<UserEntity>) {}

  toPublic(user: UserEntity) {
    return { id: user.id, nickname: user.nickname, avatar: user.avatar || '', isVerified: !!user.isVerified };
  }

  /**
   * 统一登录入口（演示/灰度）：
   * - H5 过渡版：传 userId（主平台 SSO 的占位实现，生产环境应校验主平台 token）
   * - 微信小程序：传 code（wx.login 拿到的 code，生产环境调 code2Session 换 openid）
   */
  async login(userId?: string, nickname?: string, code?: string) {
    if (!CONFIG.demoLogin) throw new BizException('演示登录已关闭，请通过主平台授权登录', 403);

    let uid = (userId || '').trim();
    if (!uid && code) {
      const hash = createHash('sha1').update(code).digest('hex').slice(0, 10);
      uid = `wx_${hash}`;
    }
    if (!uid) throw new BizException('缺少 userId 或 code');
    if (!/^[a-zA-Z0-9_-]{2,64}$/.test(uid)) throw new BizException('userId 格式不合法');

    let user = await this.users.findOne({ where: { id: uid } });
    if (!user) {
      let nick = (nickname || '').trim();
      if (nick && hasSensitiveWord(nick)) throw new BizException('昵称包含违规词，请换一个');
      if (nick.length > 16) nick = nick.slice(0, 16);
      // 自动昵称去掉常见前缀，避免出现「用户__ccc」这种双下划线
      const shortName = uid.replace(/^(user_|wx_)/i, '').slice(0, 6) || '新朋友';
      user = await this.users.save(
        this.users.create({ id: uid, nickname: nick || `用户_${shortName}`, isVerified: true })
      );
    }
    return { token: signToken(user.id, 'user'), user: this.toPublic(user) };
  }

  async me(userId: string) {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new BizException('用户不存在', 404);
    return this.toPublic(user);
  }
}

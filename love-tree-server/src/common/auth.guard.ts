import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { BizException } from './biz.exception';
import { IS_PUBLIC_KEY, ROLES_KEY } from './decorators';
import { verifyToken } from './token.util';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest();
    const header: string = req.headers?.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';

    const payload = verifyToken(token);
    if (!payload) throw new BizException('未登录或登录已过期', 401);

    const roles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, targets);
    if (roles && roles.length > 0 && !roles.includes(payload.role)) {
      throw new BizException('无权限访问', 403);
    }

    req.user = { id: payload.sub, role: payload.role };
    return true;
  }
}

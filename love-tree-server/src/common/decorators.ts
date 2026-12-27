import { SetMetadata, createParamDecorator, ExecutionContext } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
export const ROLES_KEY = 'roles';

/** 标记接口无需登录 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** 标记接口所需角色（user / admin） */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

/** 从请求中取当前登录用户 { id, role } */
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  const req = ctx.switchToHttp().getRequest();
  return req.user as { id: string; role: string };
});

import { CallHandler, ExecutionContext, ExceptionFilter, Catch, HttpException, Injectable, NestInterceptor, ArgumentsHost } from '@nestjs/common';
import { Observable, map } from 'rxjs';

/** 统一成功响应：{ code: 0, message: 'ok', data } */
@Injectable()
export class TransformInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      map((data) => ({
        code: 0,
        message: 'ok',
        data: data === undefined ? null : data
      }))
    );
  }
}

/** 统一异常响应：{ code, message } */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse();

    let status = 500;
    let message = '服务器开小差了，请稍后再试';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse() as any;
      if (typeof body === 'string') {
        message = body;
      } else if (Array.isArray(body?.message)) {
        message = body.message.join('；');
      } else if (body?.message) {
        message = body.message;
      }
    } else if (exception instanceof Error) {
      // 开发环境打印堆栈，便于定位
      console.error('[UnhandledError]', exception);
      if (process.env.NODE_ENV !== 'production') message = exception.message || message;
    }

    if (status >= 500) console.error('[HTTP500]', exception);

    res.status(status).json({ code: status, message });
  }
}

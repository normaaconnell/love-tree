import { HttpException } from '@nestjs/common';

/** 业务异常：HTTP 状态码与业务 code 保持一致，响应体 { code, message } */
export class BizException extends HttpException {
  constructor(message: string, status = 400) {
    super({ code: status, message }, status);
  }
}

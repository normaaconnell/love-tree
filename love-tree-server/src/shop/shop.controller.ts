import { Body, Controller, Get, Post } from '@nestjs/common';
import { ShopService } from './shop.service';
import { CurrentUser } from '../common/decorators';
import { CreateOrderDto, MockNotifyDto } from '../dto';

@Controller('shop')
export class ShopController {
  constructor(private readonly shop: ShopService) {}

  @Get('items')
  items(@CurrentUser() user: { id: string }) {
    return this.shop.listItems(user.id);
  }

  @Post('order')
  order(@CurrentUser() user: { id: string }, @Body() dto: CreateOrderDto) {
    return this.shop.createOrder(user.id, dto.treeId, dto.itemId, dto.channel || 'wx_h5');
  }
}

@Controller('pay')
export class PayController {
  constructor(private readonly shop: ShopService) {}

  /** 模拟微信/支付宝支付成功回调（仅演示环境；生产替换为带验签的支付回调） */
  @Post('mock-notify')
  mockNotify(@CurrentUser() user: { id: string }, @Body() dto: MockNotifyDto) {
    return this.shop.mockNotify(user.id, dto.orderNo);
  }
}

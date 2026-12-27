import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { AdminService } from './admin.service';
import { Public, Roles } from '../common/decorators';
import { AdminLoginDto, CompensateDto, ItemUpdateDto, QuestionDto } from '../dto';
import { BizException } from '../common/biz.exception';

@Controller('admin')
@Roles('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Public()
  @Post('login')
  login(@Body() dto: AdminLoginDto) {
    return this.admin.login(dto.username, dto.password);
  }

  // ---------------- 题库 ----------------

  @Get('questions')
  listQuestions(@Query('stage') stage?: string, @Query('keyword') keyword?: string) {
    return this.admin.listQuestions(stage ? Number(stage) : undefined, keyword);
  }

  @Post('questions')
  createQuestion(@Body() dto: QuestionDto) {
    return this.admin.createQuestion(dto);
  }

  @Put('questions/:id')
  updateQuestion(@Param('id') id: string, @Body() dto: QuestionDto) {
    return this.admin.updateQuestion(Number(id), dto);
  }

  // ---------------- 商品 ----------------

  @Get('items')
  listItems() {
    return this.admin.listItems();
  }

  @Put('items/:id')
  updateItem(@Param('id') id: string, @Body() dto: ItemUpdateDto) {
    return this.admin.updateItem(id, dto);
  }

  // ---------------- 订单 ----------------

  @Get('orders')
  listOrders(
    @Query('buyerId') buyerId?: string,
    @Query('orderNo') orderNo?: string,
    @Query('channel') channel?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string
  ) {
    return this.admin.listOrders({
      buyerId,
      orderNo,
      channel,
      status: status === undefined || status === '' ? undefined : Number(status),
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 20
    });
  }

  @Post('orders/compensate')
  compensate(@Body() dto: CompensateDto) {
    return this.admin.compensate(dto);
  }

  // ---------------- 数据看板 ----------------

  @Get('stats/overview')
  overview() {
    return this.admin.overview();
  }

  // ---------------- 树管理 ----------------

  @Get('trees')
  listTrees(
    @Query('keyword') keyword?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string
  ) {
    return this.admin.listTrees({
      keyword,
      status: status === undefined || status === '' ? undefined : Number(status),
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 20
    });
  }

  @Post('trees/:id/trigger-event')
  triggerEvent(@Param('id') id: string, @Body('eventType') eventType: string) {
    if (!['rainstorm', 'caterpillar', 'treehole'].includes(eventType)) {
      throw new BizException('eventType 需为 rainstorm / caterpillar / treehole');
    }
    return this.admin.triggerEvent(Number(id), eventType as any);
  }
}

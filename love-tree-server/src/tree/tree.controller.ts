import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { TreeService } from './tree.service';
import { CurrentUser, Roles } from '../common/decorators';
import { BizException } from '../common/biz.exception';
import {
  ActionDto, BindDto, CreateTreeDto, EventResolveDto, EventTriggerDto, HoleAnswerDto, HoleQuestionDto, RenameTreeDto, TreeIdDto
} from '../dto';

function parseTreeId(raw: any): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new BizException('treeId 不合法');
  return id;
}

@Controller('tree')
export class TreeController {
  constructor(private readonly tree: TreeService) {}

  @Get('info')
  info(@CurrentUser() user: { id: string }, @Query('treeId') treeId: string) {
    return this.tree.getInfo(user.id, parseTreeId(treeId));
  }

  @Get('list')
  list(@CurrentUser() user: { id: string }) {
    return this.tree.listTrees(user.id);
  }

  @Post('create')
  create(@CurrentUser() user: { id: string }, @Body() dto: CreateTreeDto) {
    return this.tree.createSolo(user.id, dto.treeName);
  }

  @Post('bind')
  bind(@CurrentUser() user: { id: string }, @Body() dto: BindDto) {
    return this.tree.bind(user.id, dto.partnerId, dto.treeName);
  }

  @Post('action')
  action(@CurrentUser() user: { id: string }, @Body() dto: ActionDto) {
    return this.tree.action(user.id, dto.treeId, dto.type);
  }

  @Get('points')
  points(@CurrentUser() user: { id: string }) {
    return this.tree.getPoints(user.id);
  }

  @Post('points/heartbeat')
  pointsHeartbeat(@CurrentUser() user: { id: string }) {
    return this.tree.heartbeatPoints(user.id);
  }

  @Roles('admin')
  @Post('event/trigger')
  triggerEvent(@Body() dto: EventTriggerDto) {
    return this.tree.triggerEvent(dto.treeId, dto.eventType);
  }

  @Post('event/resolve')
  resolveEvent(@CurrentUser() user: { id: string }, @Body() dto: EventResolveDto) {
    return this.tree.resolveEvent(user.id, dto.treeId, dto.eventType);
  }

  @Post('hole/answer')
  answerHole(@CurrentUser() user: { id: string }, @Body() dto: HoleAnswerDto) {
    return this.tree.answerHole(user.id, dto.treeId, dto.questionId, dto.choiceIndex);
  }

  @Post('hole/peek')
  peekHole(@CurrentUser() user: { id: string }, @Body() dto: HoleQuestionDto) {
    return this.tree.peekHole(user.id, dto.treeId, dto.questionId);
  }

  @Post('hole/skip')
  skipHole(@CurrentUser() user: { id: string }, @Body() dto: HoleQuestionDto) {
    return this.tree.skipHole(user.id, dto.treeId, dto.questionId);
  }

  @Post('rename')
  rename(@CurrentUser() user: { id: string }, @Body() dto: RenameTreeDto) {
    return this.tree.renameTree(user.id, dto.treeId, dto.treeName);
  }

  @Post('rewind')
  rewind(@CurrentUser() user: { id: string }, @Body() dto: TreeIdDto) {
    return this.tree.useRewind(user.id, dto.treeId);
  }

  @Post('transplant')
  transplant(@CurrentUser() user: { id: string }, @Body() dto: TreeIdDto) {
    return this.tree.transplant(user.id, dto.treeId);
  }

  @Get('greenhouse')
  greenhouse(@CurrentUser() user: { id: string }) {
    return this.tree.greenhouse(user.id);
  }

  @Get('logs')
  logs(@CurrentUser() user: { id: string }, @Query('treeId') treeId: string, @Query('limit') limit?: string) {
    return this.tree.logsOf(user.id, parseTreeId(treeId), limit ? Number(limit) : 50);
  }
}

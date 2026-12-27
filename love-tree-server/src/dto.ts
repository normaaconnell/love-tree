import {
  IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Length, Max, MaxLength, Min, ArrayMinSize, ArrayMaxSize
} from 'class-validator';
import { Type } from 'class-transformer';

export class LoginDto {
  @IsOptional() @IsString() @MaxLength(64) userId?: string;
  @IsOptional() @IsString() @MaxLength(16) nickname?: string;
  @IsOptional() @IsString() @MaxLength(128) code?: string;
}

export class BindDto {
  @IsString() @IsNotEmpty() @MaxLength(64) partnerId: string;
  /** 选填：新建合种树时使用；合并/加入已有小树时作为可选改名 */
  @IsOptional() @IsString() @Length(2, 32) treeName?: string;
}

export class CreateTreeDto {
  @IsString() @Length(2, 32) treeName: string;
}

export class ActionDto {
  @Type(() => Number) @IsInt() @Min(1) treeId: number;
  @IsIn(['water', 'fertilize']) type: 'water' | 'fertilize';
}

export class EventTriggerDto {
  @Type(() => Number) @IsInt() @Min(1) treeId: number;
  @IsIn(['rainstorm', 'caterpillar', 'treehole']) eventType: 'rainstorm' | 'caterpillar' | 'treehole';
}

export class EventResolveDto {
  @Type(() => Number) @IsInt() @Min(1) treeId: number;
  @IsIn(['rainstorm', 'caterpillar']) eventType: 'rainstorm' | 'caterpillar';
}

export class HoleAnswerDto {
  @Type(() => Number) @IsInt() @Min(1) treeId: number;
  @Type(() => Number) @IsInt() @Min(1) questionId: number;
  @Type(() => Number) @IsInt() @Min(0) choiceIndex: number;
}

export class HoleQuestionDto {
  @Type(() => Number) @IsInt() @Min(1) treeId: number;
  @Type(() => Number) @IsInt() @Min(1) questionId: number;
}

export class TreeIdDto {
  @Type(() => Number) @IsInt() @Min(1) treeId: number;
}

export class RenameTreeDto {
  @Type(() => Number) @IsInt() @Min(1) treeId: number;
  @IsString() @Length(2, 32) treeName: string;
}

export class CreateOrderDto {
  @Type(() => Number) @IsInt() @Min(1) treeId: number;
  @IsString() @IsNotEmpty() @MaxLength(32) itemId: string;
  @IsOptional() @IsIn(['wx_h5', 'wx_mini', 'alipay']) channel?: 'wx_h5' | 'wx_mini' | 'alipay';
}

export class MockNotifyDto {
  @IsString() @IsNotEmpty() @MaxLength(64) orderNo: string;
}

export class AdminLoginDto {
  @IsString() @IsNotEmpty() username: string;
  @IsString() @IsNotEmpty() password: string;
}

export class QuestionDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(3) stage: number;
  @IsString() @Length(4, 255) question: string;
  @IsArray() @ArrayMinSize(2) @ArrayMaxSize(6) @IsString({ each: true }) options: string[];
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class ItemUpdateDto {
  @IsOptional() @IsString() @Length(1, 64) name?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) priceCents?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) expBonus?: number;
  @IsOptional() @IsIn(['growth', 'inventory', 'effect']) category?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100) dailyLimit?: number;
  @IsOptional() @IsString() @MaxLength(255) description?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() sortOrder?: number;
}

export class CompensateDto {
  @Type(() => Number) @IsInt() @Min(1) treeId: number;
  @IsOptional() @IsString() @MaxLength(64) buyerId?: string;
  @IsOptional() @IsString() @MaxLength(32) itemId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(3500) exp?: number;
  @IsOptional() @IsString() @MaxLength(255) reason?: string;
}

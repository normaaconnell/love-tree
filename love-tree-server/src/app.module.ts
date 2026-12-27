import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CONFIG } from './config';
import { UserEntity } from './entities/user.entity';
import { CoupleTreeEntity } from './entities/couple-tree.entity';
import { TreeDailyActionEntity } from './entities/tree-daily-action.entity';
import { TreeHoleQuestionEntity } from './entities/tree-hole-question.entity';
import { TreeHoleAnswerEntity } from './entities/tree-hole-answer.entity';
import { ShopItemEntity } from './entities/shop-item.entity';
import { ShopOrderEntity } from './entities/shop-order.entity';
import { UserItemEntity } from './entities/user-item.entity';
import { TreeLogEntity } from './entities/tree-log.entity';
import { AuthGuard } from './common/auth.guard';
import { AllExceptionsFilter, TransformInterceptor } from './common/http';
import { LockService } from './common/lock.service';
import { SeedService } from './seed/seed.service';
import { AuthService } from './auth/auth.service';
import { AuthController } from './auth/auth.controller';
import { TreeService } from './tree/tree.service';
import { TreeController } from './tree/tree.controller';
import { ShopService } from './shop/shop.service';
import { ShopController, PayController } from './shop/shop.controller';
import { AdminService } from './admin/admin.service';
import { AdminController } from './admin/admin.controller';

export const ALL_ENTITIES = [
  UserEntity,
  CoupleTreeEntity,
  TreeDailyActionEntity,
  TreeHoleQuestionEntity,
  TreeHoleAnswerEntity,
  ShopItemEntity,
  ShopOrderEntity,
  UserItemEntity,
  TreeLogEntity
];

@Module({
  imports: [
    TypeOrmModule.forRoot(
      CONFIG.dbType === 'mysql'
        ? {
            type: 'mysql',
            host: CONFIG.dbHost,
            port: CONFIG.dbPort,
            username: CONFIG.dbUser,
            password: CONFIG.dbPassword,
            database: CONFIG.dbName,
            entities: ALL_ENTITIES,
            synchronize: false,
            charset: 'utf8mb4',
            timezone: '+08:00'
          }
        : {
            type: 'better-sqlite3',
            database: CONFIG.dbPath,
            entities: ALL_ENTITIES,
            synchronize: true
          }
    ),
    TypeOrmModule.forFeature(ALL_ENTITIES)
  ],
  controllers: [AuthController, TreeController, ShopController, PayController, AdminController],
  providers: [
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    LockService,
    SeedService,
    AuthService,
    TreeService,
    ShopService,
    AdminService
  ]
})
export class AppModule {}

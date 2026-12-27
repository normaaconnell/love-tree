import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { existsSync, mkdirSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { AppModule } from './app.module';
import { CONFIG } from './config';

async function bootstrap() {
  if (CONFIG.dbType === 'sqlite') {
    mkdirSync(dirname(resolve(CONFIG.dbPath)), { recursive: true });
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.enableCors({ origin: true, credentials: true });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));

  // 托管管理后台构建产物（love-tree-admin/dist → /admin-ui）
  const adminDir = resolve(__dirname, '..', CONFIG.adminUiDist);
  if (existsSync(join(adminDir, 'index.html'))) {
    app.useStaticAssets(adminDir, { prefix: '/admin-ui' });
  }

  // 托管 H5 网页版构建产物（love-tree-uniapp/dist/build/h5 → /h5），方便本地一条命令全栈演示
  const h5Dir = resolve(__dirname, '..', CONFIG.h5UiDist);
  if (existsSync(join(h5Dir, 'index.html'))) {
    app.useStaticAssets(h5Dir, { prefix: '/h5' });
  }

  await app.listen(CONFIG.port);
  console.log(`[love-tree] 服务已启动: http://localhost:${CONFIG.port}  (db=${CONFIG.dbType})`);
  if (existsSync(join(h5Dir, 'index.html'))) {
    console.log(`[love-tree] H5 网页版: http://localhost:${CONFIG.port}/h5/`);
  }
  if (existsSync(join(adminDir, 'index.html'))) {
    console.log(`[love-tree] 管理后台: http://localhost:${CONFIG.port}/admin-ui/`);
  }
}

bootstrap();

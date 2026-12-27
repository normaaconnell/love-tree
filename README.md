# 心动小树（相亲平台情侣合种小游戏）项目交付包

本项目是面向相亲平台的**双人合种小游戏**：用一棵 21 天开花的「小树」把尴尬的查户口变成自然互动，并提供道具商城与线下权益形成商业闭环。

**当前状态：全栈可运行（网页版 H5 优先，同一套 uni-app 代码可编译微信小程序）。**

- 产品策划与数值体系 → `docs/01-项目策划与整体规划书.md`
- 接口清单、架构与业务规则 → `docs/02-后端接口清单与技术架构.md`
- 后端服务、管理后台、H5 前端均已实现并通过端到端测试（177 项断言）。

## 目录结构

```text
love-tree-project-package/
├── README.md
├── .gitignore
├── docs/
│   ├── 01-项目策划与整体规划书.md        # 产品定位、KPI、数值、商业化、排期
│   ├── 02-后端接口清单与技术架构.md      # 已落地的架构、全部接口、规则与生产接入清单
│   └── 心动小树-美术风格提案.md          # 纸艺绘本风锚点、色板、资产规格、特效规范与禁忌
├── database/
│   └── schema.sql                       # MySQL 8.0 建表 + 种子数据（9 张表、8 个道具、4 道题、演示用户/树）
├── love-tree-server/                    # 后端：NestJS 12 + TypeORM（开发 SQLite / 生产 MySQL 8.0）
│   ├── src/
│   │   ├── main.ts / app.module.ts / config.ts
│   │   ├── common/                      # 鉴权守卫、统一响应/异常、串行锁、Token、违规词
│   │   ├── entities/                    # 9 个实体（与 schema.sql 对齐）
│   │   ├── auth/ tree/ shop/ admin/ seed/
│   │   └── dto.ts
│   ├── test/e2e.mjs                     # 全链路 e2e 测试脚本（177 项断言）
│   ├── .env.example
│   └── package.json
├── love-tree-uniapp/                    # 前端：Uni-app (Vue 3 + TS + Vite)
│   ├── src/
│   │   ├── api/                         # request 封装 + 类型 + 接口方法
│   │   ├── stores/treeStore.ts          # 登录态、树状态、轮询、特效、购买链路
│   │   ├── utils/platformAdapter.ts     # H5 / 微信小程序双端适配（iOS 虚拟支付拦截）
│   │   ├── config/stages.ts             # 阶段数值 + 道具图标
│   │   └── pages/
│   │       ├── login/index.vue          # 登录页（演示账号 / 自定义 ID / 微信一键登录）
│   │       ├── tree/index.vue           # 主场景：成长树、浇水施肥、暴击、树洞、商城、背包、改名、特效
│   │       ├── bind/index.vue           # 我的合种：进入小树、移栽、发起新合种、温室入口、退出
│   │       └── greenhouse/index.vue     # 回忆温室
│   ├── .env.development / .env.production
│   └── package.json
└── love-tree-admin/                     # 管理后台：Vue 3 + Vite（构建产物由后端托管于 /admin-ui）
    └── src/views/                       # 登录、数据看板、树洞题库、道具商品、订单流水、小树管理
```

## 快速开始

环境要求：**Node.js 20+（建议 22）**、**pnpm 9+**。本地默认使用 SQLite，**不需要安装 MySQL / Redis**。

### 方式一：一条命令跑完整套（H5 + 管理后台 + API，推荐体验）

```bash
# 1) 构建前端与管理后台（首次需要安装依赖，网络慢时耐心等待）
cd love-tree-uniapp && pnpm install && pnpm build:h5 && pnpm build:mp-weixin
cd ../love-tree-admin && pnpm install && pnpm build
# 2) 启动后端（自动建库、自动写入演示数据，并托管 H5 与管理后台）
cd ../love-tree-server && pnpm install && pnpm build && pnpm start
```

启动后访问：

| 入口 | 地址 |
| :--- | :--- |
| H5 网页版 | http://localhost:3001/h5/ |
| 管理后台 | http://localhost:3001/admin-ui/ |
| API 根地址 | http://localhost:3001/api |

> 注：`pnpm build:mp-weixin` 是给微信开发者工具用的产物，纯 H5 体验可跳过；`love-tree-server/pnpm start` 读取 `.env`（没有则用默认值：`PORT=3001`、`DB_TYPE=sqlite`、`DB_PATH=./data/love-tree.sqlite`，可先 `cp .env.example .env` 再改）。

### 方式二：开发模式

```bash
# 终端 1：后端（3001）
cd love-tree-server && pnpm build && pnpm start

# 终端 2：H5 开发服务器（5173，/api 自动代理到 3001，热更新）
cd love-tree-uniapp && pnpm dev:h5

# 终端 3（可选）：管理后台开发服务器（5174，/api 自动代理到 3001）
cd love-tree-admin && pnpm dev
```

### 演示账号

| 角色 | 账号 | 说明 |
| :--- | :--- | :--- |
| C 端用户 A | `user_A`（阿澈） | 与 `user_B` 已有一棵演示树（exp 120 / Lv.2 / 有一道待答树洞题） |
| C 端用户 B | `user_B`（林小鹿） | 用另一个浏览器/无痕窗口登录，模拟双人互动（浇水后 2 小时内对方操作触发默契暴击 +50） |
| C 端新用户 | 登录页输入任意 `user_C` 等 ID | 自动注册，可去「合种」页与 `user_B` 绑定新树 |
| 管理后台 | `admin` / `admin123` | 见 `love-tree-server/.env`（`ADMIN_USER` / `ADMIN_PASSWORD`） |

### 跑测试

```bash
cd love-tree-server
pnpm build
pnpm test:e2e
```

测试使用独立端口（3199）与独立 SQLite 文件，不污染开发数据；覆盖登录鉴权、绑定约束、每日次数与默契暴击、事件触发/化解、树洞盲答与偷看卡、道具购买与限购、支付回调幂等、补发、看板、移栽与温室等 **177 项断言**。

## 相比原始原型已落地 / 修正的内容

- 前端原本是纯本地 mock，现在全部接入真实后端接口（`src/api` + `treeStore`），保留轮询同步对方操作与全屏特效。
- **默契暴击** 修正为「上一次操作人不是本人且在 2 小时窗口内」才触发；首次操作、本人连点不再误触发。
- **每日次数** 与规划书对齐：每人每日浇水 1 次（+30）、施肥 1 次（+20），单人每日上限 50 点，服务端强校验。
- **订单**：`transaction_id` 唯一键 + 状态机幂等，重复回调不重复发奖；支付回调校验买家；限购在下单与回调双重校验。
- **数据表** 由 5 张扩到 9 张：新增 `users`、`tree_daily_actions`、`user_items`、`tree_logs`，`couple_trees` 增加 `active_question_id`，`shop_items` 增加 `category`/`daily_limit`，`shop_orders` 增加 `transaction_id`/`paid_at`/`remark`。
- **道具** 从 4 个扩到 8 个（营养液、防雨棚、偷看卡、樱花雨、烟花雨、时光回溯露、话题锦囊、定制树牌），全部可用；1 元~38 元件位与规划一致。
- **新增页面**：登录页、我的合种（绑定 / 移栽）、回忆温室；商城支持「商城 / 我的背包」双 Tab。
- **管理后台** 从只有接口清单补齐为可用后台：看板、题库 CRUD、商品调价/上下架、订单查询与补发、小树列表与手动触发事件。
- **内容安全**：树名 / 昵称违规词校验，违规改名不扣道具。
- **美术体系**：全站升级为「纸艺绘本 / 手帐风」——30 个统一锚点的 SVG 插画（5 阶段成长树、8 个道具图标、功能图标、天空与远山），零 emoji、零渐变；纸卡 + 墨线 + 硬投影；前后端日志与提示文案去除 emoji。详见 `docs/心动小树-美术风格提案.md`。

## 微信小程序路线

同一套 `love-tree-uniapp` 代码已通过 `pnpm build:mp-weixin` 编译验证，产物在 `love-tree-uniapp/dist/build/mp-weixin`：

1. 在 `love-tree-uniapp/src/manifest.json` 的 `mp-weixin.appid` 填入你的 AppID。
2. 在 `love-tree-uniapp/.env.production` 将 `VITE_API_BASE` 设为已备案的 HTTPS 域名（如 `https://api.your-domain.com`），重新 `pnpm build:mp-weixin`。
3. 微信开发者工具导入 `dist/build/mp-weixin` 目录预览 / 真机调试。
4. 建议作为独立分包嵌入现有相亲平台小程序，复用主平台社交/婚恋资质。
5. iOS 端虚拟支付已在 `platformAdapter.isIosWeixin()` 拦截并引导到 H5 网页版。

> 小程序端当前默认演示支付：`platformAdapter.payForItem` 为 mock，需按 `docs/02` 第四节接入真实微信支付与订阅消息。

## 生产上线清单（详见 docs/02 第四节）

1. `.env` 切 MySQL：`DB_TYPE=mysql` + `DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME`，并导入 `database/schema.sql`。
2. 修改 `JWT_SECRET`、`ADMIN_USER`、`ADMIN_PASSWORD`，生产设 `DEMO_LOGIN=false`。
3. C 端登录接入主平台 SSO / 微信 `code2Session`，并同步 `users.is_verified` 实名状态。
4. 支付接入微信统一下单与验签回调（复用 `applyItemEffect` 幂等发奖逻辑）。
5. 多实例部署时把 `LockService` 换成 Redis 分布式锁（`lock:tree:{treeId}`）。
6. 静态资源（树干/树冠高清图、全屏动效）迁至 OSS/COS + CDN，控制小程序分包体积。
7. 每周 2-3 次突发事件的定时调度（可复用 `TreeService.triggerEvent` 内部方法）。

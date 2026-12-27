# 心动小树（相亲平台情侣合种小游戏）项目交付包

本项目是面向相亲平台的**双人合种小游戏**：用一棵 21 天开花的「小树」把尴尬的查户口变成自然互动，并提供道具商城与线下权益形成商业闭环。

**当前状态：全栈可运行（网页版 H5 优先，同一套 uni-app 代码可编译微信小程序）。**

- 产品策划与数值体系 → `docs/01-项目策划与整体规划书.md`
- 接口清单、架构与业务规则 → `docs/02-后端接口清单与技术架构.md`
- 后端接口通过 PostgreSQL 端到端测试（317 项断言）。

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
│   ├── schema.sql                       # PostgreSQL 表结构及索引
│   ├── snapshots.sql                    # 订单与进行中题目的快照升级
│   ├── seed.sql                         # 商品与题库
│   └── demo.sql                         # 可选演示数据
├── love-tree-server/                    # 后端：NestJS 12 + TypeORM + PostgreSQL
│   ├── src/
│   │   ├── main.ts / app.module.ts / config.ts
│   │   ├── common/                      # 鉴权守卫、统一响应/异常、事务和行锁、Token、违规词
│   │   ├── entities/                    # 9 个实体（与 schema.sql 对齐）
│   │   ├── auth/ tree/ shop/ admin/
│   │   └── dto.ts
│   ├── test/e2e.mjs                     # 全链路 e2e 测试脚本（317 项断言）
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

使用 Node.js 22.13+、pnpm 9+ 和 PostgreSQL 17。数据库连接参数见 `love-tree-server/.env.example`。

### 数据库准备

- 本机 Windows 项目已配置便携式 PostgreSQL 17。重启电脑后，在 `love-tree-server` 目录运行 `pnpm db:start`，再执行 `pnpm start`。数据目录为 `data/pg17`，请保留整个 `data` 目录以及本地 `.env`，不要提交到 Git。
- 新环境先创建 PostgreSQL 数据库和应用账号，授权该账号在目标 schema 中建表。复制 `.env.example` 为 `.env`，填写连接信息。安装依赖后执行 `pnpm db:init` 创建表、商品和题库。开发环境开启演示登录时，空库会生成演示账号。
- 迁移旧版 SQLite 时先停旧服务，使用空的目标库，直接执行 `pnpm db:import`，跳过 `db:init`。默认只读导入 `data/love-tree.sqlite`，可在命令后指定路径。目标表已有数据会中止。导入在单个事务中校验行数并同步自增编号。
- 已有 PostgreSQL 库升级时，停旧服务后执行 `pnpm db:migrate`，再启动新版。旧订单和进行中题目按迁移时的配置补齐快照。
- 服务启动时不自动改表，也不自动覆盖商品或账号。

### 方式一：一条命令跑完整套（H5 + 管理后台 + API，推荐体验）

```bash
# 1) 构建前端与管理后台（首次需要安装依赖，网络慢时耐心等待）
cd love-tree-uniapp && pnpm install && pnpm build:h5 && pnpm build:mp-weixin
cd ../love-tree-admin && pnpm install && pnpm build
# 2) 启动后端（完成数据库准备后，托管 H5 与管理后台）
cd ../love-tree-server && pnpm install && pnpm build && pnpm start
```

启动后访问：

| 入口 | 地址 |
| :--- | :--- |
| H5 网页版 | http://localhost:3001/h5/ |
| 管理后台 | http://localhost:3001/admin-ui/ |
| API 根地址 | http://localhost:3001/api |

> 默认 API 端口为 3001，若在后端 .env 指定 PORT，请按实际端口访问。两个 Vite 开发代理启动时自动读取该端口。纯 H5 体验可跳过小程序构建。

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
cd ../love-tree-uniapp
pnpm test:store
```

测试使用独立端口（3199）与随机命名的 PostgreSQL schema（需要数据库 CREATE 权限，结束后自动清理），不污染开发数据；覆盖登录鉴权、个人小树创建与结合合并（成长值相加、道具/订单/日志迁移）、绑定约束、每日次数与默契暴击、在线积分心跳与积分抵扣浇水/施肥、事件触发/化解、树洞盲答与偷看卡、道具购买与限购、支付回调幂等、补发、看板、移栽与温室等 **317 项断言**。

## 相比原始原型已落地 / 修正的内容

- **个人小树 → 结合合并**：每个用户可在「我的合种」页创建自己的小树（个人模式：不触发默契暴击、不能玩树洞，可浇水/施肥/买道具/改名/移栽）；在「和 TA 结合」里输入对方 ID 即可结合：双方都有个人小树 → 合成一棵、**成长值相加**（封顶 3500，道具/当日次数/订单/日志一并并入）；只有一方有 → 直接共用并保留成长值；都没有 → 新建合种树。

- **在线积分 / 离线收益 / 每日首登奖励**：每天首次进入游戏额外奖励 **10 积分**（不占每日上限，独立结算）；在线每分钟 +1 积分，离线也继续累计但速度为在线的 **0.1 倍**（0.1 积分/分钟，离线 10 分钟 = 在线 1 分钟）；离线收益在下次打开时结算并按自然日分别受每日 40 积分上限约束。免费浇水/施肥次数用完后，可用积分抵扣额外次数（浇水 10 积分 / 施肥 6 积分）。主场景进度条行显示积分余额，点按查看规则；免费次数用完后 Dock 角标由剩余次数变为「10分 / 6分」消耗提示，积分不足则按钮禁用并提示。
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

1. 设置 PostgreSQL 的 DB_HOST、DB_PORT、DB_USER、DB_PASSWORD、DB_NAME 和 DB_SCHEMA。按下一项配置生产模式后执行 pnpm db:init 初始化新库。
2. 设 `NODE_ENV=production` 和 `DEMO_LOGIN=false`。启动时检查 `JWT_SECRET` 至少 32 字符、`ADMIN_USER` 非默认账号、`ADMIN_PASSWORD` 至少 12 字符。生产模式关闭模拟支付，下单在正式支付接入前返回 503。
3. C 端登录接入主平台 SSO / 微信 `code2Session`，并同步 `users.is_verified` 实名状态。
4. 支付接入微信统一下单与验签回调（保留回调的订单状态检查和发奖事务，并处理取消后到账的退款）。
5. 在 PostgreSQL 上验证并发写入。树、订单、库存和日志使用事务，按用户、树的顺序加行锁。旧库可为 shop_orders 添加 (buyer_id, item_id, paid_at) 联合索引。
6. 静态资源（树干/树冠高清图、全屏动效）迁至 OSS/COS + CDN，控制小程序分包体积。
7. 每周 2-3 次突发事件的定时调度（可复用 `TreeService.triggerEvent` 内部方法）。

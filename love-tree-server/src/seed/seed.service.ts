import { Injectable, OnApplicationBootstrap, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ShopItemEntity } from '../entities/shop-item.entity';
import { TreeHoleQuestionEntity } from '../entities/tree-hole-question.entity';
import { UserEntity } from '../entities/user.entity';
import { CoupleTreeEntity } from '../entities/couple-tree.entity';
import { TreeLogEntity } from '../entities/tree-log.entity';

const SEED_ITEMS: Partial<ShopItemEntity>[] = [
  { id: 'nutrient', name: '超级营养液', priceCents: 600, expBonus: 150, category: 'growth', dailyLimit: 2, description: '成长值 +150，每日限购 2 次，加速开花结果', isActive: true, sortOrder: 10 },
  { id: 'umbrella', name: '自动防雨棚', priceCents: 300, expBonus: 0, category: 'inventory', dailyLimit: 0, description: '自动替 TA 抵御一次暴雨危机', isActive: true, sortOrder: 20 },
  { id: 'peek', name: '偷看答案卡', priceCents: 300, expBonus: 0, category: 'inventory', dailyLimit: 0, description: '树洞答题时提前查看 TA 的选择', isActive: true, sortOrder: 30 },
  { id: 'sakura', name: '全屏樱花雨', priceCents: 1800, expBonus: 50, category: 'effect', dailyLimit: 0, description: '浪漫全屏樱花雨特效 + 成长值 50', isActive: true, sortOrder: 40 },
  { id: 'fireworks', name: '全屏烟花雨', priceCents: 1800, expBonus: 50, category: 'effect', dailyLimit: 0, description: '浪漫全屏烟花雨特效 + 成长值 50', isActive: true, sortOrder: 50 },
  { id: 'rewind', name: '时光回溯露', priceCents: 100, expBonus: 0, category: 'inventory', dailyLimit: 0, description: '恢复今日已用完的浇水、施肥次数各 1 次', isActive: true, sortOrder: 60 },
  { id: 'topic', name: '话题锦囊', priceCents: 300, expBonus: 0, category: 'inventory', dailyLimit: 0, description: '树洞问答时换一道新题目', isActive: true, sortOrder: 70 },
  { id: 'plate', name: '定制树牌', priceCents: 3800, expBonus: 0, category: 'inventory', dailyLimit: 0, description: '为你们的小树定制一个新名字（消耗 1 张树牌）', isActive: true, sortOrder: 80 }
];

const SEED_QUESTIONS: Partial<TreeHoleQuestionEntity>[] = [
  { id: 1, stage: 1, question: '周末休息日，你更理想的度过方式是？', options: ['睡到自然醒，在家追剧做饭', '约上好友探店喝咖啡拍照', '去周边爬山露营亲近自然'], isActive: true },
  { id: 2, stage: 2, question: '如果两个人吵架了，你更希望怎么处理？', options: ['当场把话说开，不留隔夜仇', '各自冷静一晚，第二天好好聊', '先抱抱哄一下，情绪好了再讲道理'], isActive: true },
  { id: 3, stage: 2, question: '关于婚后的财务管理，你更倾向于？', options: ['各自管理，共同建立家庭基金', '交给更擅长理财的一方统一管理', '完全透明，大额支出互相商量'], isActive: true },
  { id: 4, stage: 3, question: '第一次线下见面，你更希望对方安排什么？', options: ['安静有氛围的咖啡馆聊聊天', '一起吃顿特色美食顺便散步', '看场电影或逛展，避免冷场'], isActive: true }
];

@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger('SeedService');

  constructor(
    @InjectRepository(ShopItemEntity) private readonly items: Repository<ShopItemEntity>,
    @InjectRepository(TreeHoleQuestionEntity) private readonly questions: Repository<TreeHoleQuestionEntity>,
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    @InjectRepository(CoupleTreeEntity) private readonly trees: Repository<CoupleTreeEntity>,
    @InjectRepository(TreeLogEntity) private readonly logs: Repository<TreeLogEntity>
  ) {}

  async onApplicationBootstrap() {
    await this.seedItems();
    await this.seedQuestions();
    await this.seedDemoData();
  }

  private async seedItems() {
    if ((await this.items.count()) > 0) return;
    await this.items.save(SEED_ITEMS.map((i) => this.items.create(i)));
    this.logger.log(`已初始化 ${SEED_ITEMS.length} 个道具商品`);
  }

  private async seedQuestions() {
    if ((await this.questions.count()) > 0) return;
    await this.questions.save(SEED_QUESTIONS.map((q) => this.questions.create(q)));
    this.logger.log(`已初始化 ${SEED_QUESTIONS.length} 道树洞题库`);
  }

  private async seedDemoData() {
    if ((await this.users.count()) === 0) {
      await this.users.save([
        this.users.create({ id: 'user_A', nickname: '阿澈', isVerified: true }),
        this.users.create({ id: 'user_B', nickname: '林小鹿', isVerified: true })
      ]);
      this.logger.log('已初始化演示用户 user_A / user_B');
    }
    if ((await this.trees.count()) === 0) {
      const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
      const tree = this.trees.create({
        id: 1,
        userAId: 'user_A',
        userBId: 'user_B',
        treeName: '我们的约定树',
        exp: 120,
        level: 2,
        status: 1,
        activeEvent: 'treehole',
        activeQuestionId: 2,
        lastActorId: null,
        comboExpireAt: null,
        createdAt: threeDaysAgo
      });
      await this.trees.save(tree);
      // 按时间正序写入，保证自增 id 与日志时间顺序一致（列表按 id 倒序取最近 20 条）
      await this.logs.save([
        this.logs.create({ treeId: 1, actorId: null, type: 'system', content: '阿澈 和 林小鹿 一起种下了「我们的约定树」，快快浇水发芽吧！', createdAt: threeDaysAgo }),
        this.logs.create({ treeId: 1, actorId: 'user_B', type: 'action', content: '林小鹿 给小树浇了水 (+30)', createdAt: new Date(Date.now() - 32 * 60 * 1000) }),
        this.logs.create({ treeId: 1, actorId: 'user_B', type: 'hole', content: '树洞掉下一封新的三观问答', createdAt: new Date(Date.now() - 10 * 60 * 1000) })
      ]);
      this.logger.log('已初始化演示树 #1（阿澈 & 林小鹿）');
    }
  }
}

import { request } from './request';
import type {
  ActionResult,
  BindResult,
  CreateTreeResult,
  EventResolveResult,
  GreenhouseItem,
  HoleAnswerResult,
  HolePeekResult,
  LoginResult,
  NotifyResult,
  OrderResult,
  PointsHeartbeatResult,
  PointsInfo,
  RewindResult,
  ShopItem,
  TreeInfo,
  TreeListResult,
  TreeLog,
  UserInfo
} from './types';

export const api = {
  // ---------------- 登录 ----------------
  login(payload: { userId?: string; nickname?: string; code?: string }) {
    return request<LoginResult>({ url: '/api/auth/login', method: 'POST', data: payload, auth: false });
  },
  me() {
    return request<UserInfo>({ url: '/api/auth/me' });
  },

  // ---------------- 树 ----------------
  treeList() {
    return request<TreeListResult>({ url: '/api/tree/list' });
  },
  treeInfo(treeId: number) {
    return request<TreeInfo>({ url: `/api/tree/info?treeId=${treeId}` });
  },
  /** 创建自己的个人小树 */
  createTree(treeName: string) {
    return request<CreateTreeResult>({ url: '/api/tree/create', method: 'POST', data: { treeName } });
  },
  /** 和 TA 结合：双方都有个人树时合并（成长值相加）；treeName 选填 */
  bind(partnerId: string, treeName?: string) {
    return request<BindResult>({
      url: '/api/tree/bind',
      method: 'POST',
      data: treeName ? { partnerId, treeName } : { partnerId }
    });
  },
  action(treeId: number, type: 'water' | 'fertilize') {
    return request<ActionResult>({ url: '/api/tree/action', method: 'POST', data: { treeId, type } });
  },
  resolveEvent(treeId: number, eventType: 'rainstorm' | 'caterpillar') {
    return request<EventResolveResult>({ url: '/api/tree/event/resolve', method: 'POST', data: { treeId, eventType } });
  },
  answerHole(treeId: number, questionId: number, choiceIndex: number) {
    return request<HoleAnswerResult>({
      url: '/api/tree/hole/answer',
      method: 'POST',
      data: { treeId, questionId, choiceIndex }
    });
  },
  peekHole(treeId: number, questionId: number) {
    return request<HolePeekResult>({ url: '/api/tree/hole/peek', method: 'POST', data: { treeId, questionId } });
  },
  skipHole(treeId: number, questionId: number) {
    return request<{ questionId: number; topicLeft: number }>({ url: '/api/tree/hole/skip', method: 'POST', data: { treeId, questionId } });
  },
  renameTree(treeId: number, treeName: string) {
    return request<{ treeName: string; plateLeft: number }>({
      url: '/api/tree/rename',
      method: 'POST',
      data: { treeId, treeName }
    });
  },
  useRewind(treeId: number) {
    return request<RewindResult>({ url: '/api/tree/rewind', method: 'POST', data: { treeId } });
  },
  transplant(treeId: number) {
    return request<{ treeId: number; status: number }>({ url: '/api/tree/transplant', method: 'POST', data: { treeId } });
  },
  greenhouse() {
    return request<GreenhouseItem[]>({ url: '/api/tree/greenhouse' });
  },
  treeLogs(treeId: number, limit = 50) {
    return request<TreeLog[]>({ url: `/api/tree/logs?treeId=${treeId}&limit=${limit}` });
  },

  // ---------------- 在线积分 ----------------
  points() {
    return request<PointsInfo>({ url: '/api/tree/points' });
  },
  /** 在线心跳：服务端按两次心跳的真实间隔累计在线时长并折算积分 */
  pointsHeartbeat() {
    return request<PointsHeartbeatResult>({ url: '/api/tree/points/heartbeat', method: 'POST' });
  },

  // ---------------- 商城与支付 ----------------
  shopItems() {
    return request<ShopItem[]>({ url: '/api/shop/items' });
  },
  createOrder(treeId: number, itemId: string, channel: 'wx_h5' | 'wx_mini' | 'alipay' = 'wx_h5') {
    return request<OrderResult>({ url: '/api/shop/order', method: 'POST', data: { treeId, itemId, channel } });
  },
  mockNotify(orderNo: string) {
    return request<NotifyResult>({ url: '/api/pay/mock-notify', method: 'POST', data: { orderNo } });
  }
};

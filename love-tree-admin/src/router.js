import { createRouter, createWebHashHistory } from 'vue-router';
import { getToken } from './api';
import Login from './views/Login.vue';
import Dashboard from './views/Dashboard.vue';
import Questions from './views/Questions.vue';
import Items from './views/Items.vue';
import Orders from './views/Orders.vue';
import Trees from './views/Trees.vue';

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/login', component: Login, meta: { public: true, title: '登录' } },
    { path: '/dashboard', component: Dashboard, meta: { title: '数据看板' } },
    { path: '/questions', component: Questions, meta: { title: '树洞题库' } },
    { path: '/items', component: Items, meta: { title: '道具商品' } },
    { path: '/orders', component: Orders, meta: { title: '订单流水' } },
    { path: '/trees', component: Trees, meta: { title: '小树管理' } },
    { path: '/:pathMatch(.*)*', redirect: '/dashboard' }
  ]
});

router.beforeEach((to) => {
  document.title = `${to.meta.title || ''} · 心动小树运营后台`;
  if (!to.meta.public && !getToken()) return '/login';
  if (to.path === '/login' && getToken()) return '/dashboard';
  return true;
});

export default router;

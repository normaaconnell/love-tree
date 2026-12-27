<template>
  <router-view v-if="isLoginPage" />
  <div v-else class="layout">
    <aside class="sidebar">
      <div class="brand">
        <svg class="brand-mark" viewBox="0 0 48 48" aria-hidden="true">
          <rect x="2" y="2" width="44" height="44" rx="14" fill="#F6EFDD" stroke="#F6EFDD" stroke-width="2.5" />
          <path d="M24 39V26" stroke="#3E2C23" stroke-width="3" stroke-linecap="round" />
          <path d="M24 10c7 0 12 5 12 11 0 5-4 8-12 8s-12-3-12-8c0-6 5-11 12-11Z" fill="#7F9E63" stroke="#3E2C23" stroke-width="2.5" stroke-linejoin="round" />
          <path d="M19 21c3 2 7 2 10 0" stroke="#4C6B3F" stroke-width="2.2" stroke-linecap="round" fill="none" />
        </svg>
        <div>
          <div class="brand-name">心动小树</div>
          <div class="brand-sub">运营管理后台</div>
        </div>
      </div>
      <nav class="nav">
        <router-link to="/dashboard" class="nav-item">数据看板</router-link>
        <router-link to="/questions" class="nav-item">树洞题库</router-link>
        <router-link to="/items" class="nav-item">道具商品</router-link>
        <router-link to="/orders" class="nav-item">订单流水</router-link>
        <router-link to="/trees" class="nav-item">小树管理</router-link>
      </nav>
      <button class="logout-btn" @click="logout">退出登录</button>
    </aside>
    <main class="main">
      <router-view />
    </main>
  </div>

  <div class="toast-wrap">
    <div v-for="t in toasts" :key="t.id" class="toast" :class="t.type">{{ t.msg }}</div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { toasts } from './toast';
import { setToken } from './api';

const route = useRoute();
const router = useRouter();
const isLoginPage = computed(() => route.path === '/login');

function logout() {
  setToken('');
  router.replace('/login');
}
</script>

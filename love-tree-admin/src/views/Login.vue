<template>
  <div class="login-page">
    <div class="login-card">
      <div class="mark-wrap">
        <svg class="mark" viewBox="0 0 48 48" aria-hidden="true">
          <rect x="2" y="2" width="44" height="44" rx="14" fill="#F6EFDD" stroke="#3E2C23" stroke-width="2.5" />
          <path d="M24 39V26" stroke="#3E2C23" stroke-width="3" stroke-linecap="round" />
          <path d="M24 10c7 0 12 5 12 11 0 5-4 8-12 8s-12-3-12-8c0-6 5-11 12-11Z" fill="#7F9E63" stroke="#3E2C23" stroke-width="2.5" stroke-linejoin="round" />
          <path d="M19 21c3 2 7 2 10 0" stroke="#4C6B3F" stroke-width="2.2" stroke-linecap="round" fill="none" />
        </svg>
      </div>
      <h1>心动小树 · 运营后台</h1>
      <p class="sub">内容配置 · 订单客诉 · 内容安全 · 数据看板</p>

      <form @submit.prevent="submit">
        <div class="field">
          <label>管理员账号</label>
          <input class="input" v-model="username" placeholder="请输入账号" autocomplete="username" />
        </div>
        <div class="field">
          <label>密码</label>
          <input class="input" v-model="password" type="password" placeholder="请输入密码" autocomplete="current-password" />
        </div>
        <button class="btn primary submit" type="submit" :disabled="loading">
          {{ loading ? '登录中...' : '登录' }}
        </button>
      </form>
      <p class="hint">演示环境默认账号：admin / admin123（生产请在服务端 .env 修改）</p>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { api, setToken } from '../api';
import { toast } from '../toast';

const router = useRouter();
const username = ref('admin');
const password = ref('');
const loading = ref(false);

async function submit() {
  if (loading.value) return;
  if (!username.value.trim() || !password.value) {
    toast('请输入账号和密码', 'error');
    return;
  }
  loading.value = true;
  try {
    const res = await api.login(username.value.trim(), password.value);
    setToken(res.token);
    toast('登录成功');
    router.replace('/dashboard');
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.login-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background-color: var(--paper, #f6efdd);
  background-image: radial-gradient(rgba(62, 44, 35, 0.07) 1.2px, transparent 1.2px);
  background-size: 16px 16px;
}
.login-card {
  position: relative;
  width: 100%;
  max-width: 400px;
  background: var(--paper-card, #fffbf0);
  border: 1.5px solid var(--ink, #3e2c23);
  border-radius: 22px;
  padding: 36px 32px 28px;
  box-shadow: 9px 9px 0 rgba(62, 44, 35, 0.22);
  text-align: center;
}
.login-card::before {
  content: '';
  position: absolute;
  top: -14px;
  left: 50%;
  margin-left: -52px;
  width: 104px;
  height: 28px;
  background: rgba(217, 164, 65, 0.68);
  border-left: 1.5px dashed rgba(62, 44, 35, 0.28);
  border-right: 1.5px dashed rgba(62, 44, 35, 0.28);
  transform: rotate(-2deg);
}
.mark-wrap {
  display: flex;
  justify-content: center;
  margin-bottom: 14px;
}
.mark {
  width: 64px;
  height: 64px;
}
.login-card h1 {
  margin: 0;
  font-size: 22px;
  letter-spacing: 2px;
  font-family: var(--font-display, 'Songti SC', serif);
  color: var(--ink, #3e2c23);
}
.sub {
  color: var(--ink-soft, #6b5544);
  font-size: 13px;
  margin: 8px 0 26px;
}
.login-card .field {
  text-align: left;
}
.submit {
  width: 100%;
  height: 44px;
  margin-top: 6px;
  font-size: 15px;
  letter-spacing: 2px;
}
.hint {
  margin: 18px 0 0;
  font-size: 12px;
  color: var(--ink-mute, #9a8672);
  line-height: 1.6;
}
</style>

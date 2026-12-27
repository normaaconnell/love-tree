<template>
  <div>
    <header class="page-head">
      <div>
        <h1>数据看板</h1>
        <p>今日运营概览与近 7 日趋势</p>
      </div>
      <button class="btn ghost" @click="load">刷新数据</button>
    </header>

    <template v-if="data">
      <div class="cards">
        <div class="stat-card">
          <span class="stat-label">今日新增绑定</span>
          <span class="stat-value green">{{ data.cards.todayBinds }}</span>
          <span class="stat-sub">活跃合种树 {{ data.cards.activeTrees }} 棵 · 回忆温室 {{ data.cards.greenhouseTrees }} 棵</span>
        </div>
        <div class="stat-card">
          <span class="stat-label">今日互动操作</span>
          <span class="stat-value">{{ data.cards.todayActions }}</span>
          <span class="stat-sub">浇水 / 施肥 / 暴击 / 树洞 / 事件</span>
        </div>
        <div class="stat-card">
          <span class="stat-label">今日营收</span>
          <span class="stat-value green">¥{{ yuan(data.cards.todayRevenueCents) }}</span>
          <span class="stat-sub">今日支付订单 {{ data.cards.todayOrders }} 笔</span>
        </div>
        <div class="stat-card">
          <span class="stat-label">累计营收</span>
          <span class="stat-value">¥{{ yuan(data.cards.revenueCents) }}</span>
          <span class="stat-sub">付费订单 {{ data.cards.paidOrders }} 笔（不含客诉补发单）</span>
        </div>
        <div class="stat-card">
          <span class="stat-label">ARPPU</span>
          <span class="stat-value">¥{{ data.cards.arppu }}</span>
          <span class="stat-sub">付费用户 {{ data.cards.paidBuyers }} 人</span>
        </div>
        <div class="stat-card">
          <span class="stat-label">总用户 / 总树</span>
          <span class="stat-value">{{ data.cards.totalUsers }} / {{ data.cards.totalTrees }}</span>
          <span class="stat-sub">灰度期重点观察：绑定渗透与 7 日留存</span>
        </div>
      </div>

      <div class="grid two">
        <section class="panel">
          <h2>道具销量排行（已支付订单）</h2>
          <div v-if="data.itemsRanking.length === 0" class="empty">暂无付费订单</div>
          <div v-for="r in data.itemsRanking" :key="r.itemId" class="rank-row">
            <span class="rank-name">{{ r.name }}</span>
            <div class="rank-bar">
              <div class="rank-fill" :style="{ width: Math.max(6, Math.round((r.count / maxRankCount) * 100)) + '%' }"></div>
            </div>
            <span class="rank-val">{{ r.count }} 单 · ¥{{ yuan(r.amountCents) }}</span>
          </div>
        </section>

        <section class="panel">
          <h2>近 7 日趋势</h2>
          <div class="table-wrap" style="border: none">
            <table class="table trend-table">
              <thead>
                <tr>
                  <th>日期</th>
                  <th>新增绑定</th>
                  <th>互动次数</th>
                  <th>支付订单</th>
                  <th>营收</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="d in data.dailyTrend" :key="d.date">
                  <td>{{ d.date.slice(5) }}</td>
                  <td>{{ d.binds }}</td>
                  <td>{{ d.activeActions }}</td>
                  <td>{{ d.paidOrders }}</td>
                  <td class="trend-revenue">¥{{ yuan(d.revenueCents) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </template>
    <div v-else class="panel empty">正在加载看板数据...</div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { api } from '../api';
import { toast } from '../toast';

const data = ref(null);

const maxRankCount = computed(() => {
  if (!data.value || data.value.itemsRanking.length === 0) return 1;
  return Math.max(...data.value.itemsRanking.map((r) => r.count), 1);
});

function yuan(cents) {
  return ((cents || 0) / 100).toFixed(2);
}

async function load() {
  try {
    data.value = await api.overview();
  } catch (e) {
    toast(e.message, 'error');
  }
}

onMounted(load);
</script>

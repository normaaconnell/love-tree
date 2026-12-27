<template>
  <div>
    <header class="page-head">
      <div>
        <h1>小树管理</h1>
        <p>查看合种树状态、树名内容核查，并支持手动触发突发事件（灰度测试/周常事件兜底）</p>
      </div>
      <button class="btn ghost" @click="load">刷新</button>
    </header>

    <div class="filters">
      <input class="input" v-model="filters.keyword" placeholder="树名 / 昵称 / 用户ID" @keyup.enter="search" />
      <select class="select" v-model="filters.status" @change="search">
        <option value="">全部状态</option>
        <option value="1">正常合种</option>
        <option value="2">休眠</option>
        <option value="3">回忆温室</option>
      </select>
      <button class="btn ghost" @click="search">查询</button>
    </div>

    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th style="width: 56px">ID</th>
            <th>树名</th>
            <th>合种人</th>
            <th style="width: 110px">成长值 / 阶段</th>
            <th style="width: 96px">状态</th>
            <th style="width: 110px">当前事件</th>
            <th style="width: 200px">触发突发事件</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="t in list" :key="t.id">
            <td class="mono">{{ t.id }}</td>
            <td style="font-weight: 600">{{ t.treeName }}</td>
            <td>
              <div>{{ t.userAName }} <span class="muted mono">({{ t.userAId }})</span></div>
              <div v-if="t.userBId" style="margin-top: 2px">{{ t.userBName }} <span class="muted mono">({{ t.userBId }})</span></div>
              <div v-else style="margin-top: 2px"><span class="tag slate">个人小树</span></div>
            </td>
            <td>{{ t.exp }} · Lv.{{ t.level }} {{ t.levelName }}</td>
            <td>
              <span class="tag" :class="t.status === 1 ? 'green' : t.status === 3 ? 'blue' : 'amber'">
                {{ statusName(t.status) }}
              </span>
            </td>
            <td><span class="tag slate">{{ eventName(t.activeEvent) }}</span></td>
            <td>
              <div style="display: flex; gap: 6px; flex-wrap: wrap">
                <button class="btn ghost sm" :disabled="t.status !== 1 || busyId === t.id" @click="fire(t, 'rainstorm')">暴雨</button>
                <button class="btn ghost sm" :disabled="t.status !== 1 || busyId === t.id" @click="fire(t, 'caterpillar')">毛毛虫</button>
                <button class="btn ghost sm" :disabled="t.status !== 1 || busyId === t.id || !t.userBId" :title="t.userBId ? '' : '个人小树需先结合才能玩树洞'" @click="fire(t, 'treehole')">树洞</button>
              </div>
            </td>
          </tr>
          <tr v-if="!loading && list.length === 0">
            <td colspan="7"><div class="empty">没有符合条件的小树</div></td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="pagination">
      <span>共 {{ total }} 棵 · 第 {{ page }} / {{ totalPages }} 页</span>
      <button class="btn ghost sm" :disabled="page <= 1" @click="goto(page - 1)">上一页</button>
      <button class="btn ghost sm" :disabled="page >= totalPages" @click="goto(page + 1)">下一页</button>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { api } from '../api';
import { toast } from '../toast';

const list = ref([]);
const total = ref(0);
const page = ref(1);
const pageSize = 10;
const loading = ref(false);
const busyId = ref(null);
const filters = reactive({ keyword: '', status: '' });

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)));
const STATUS_NAMES = { 1: '正常合种', 2: '休眠', 3: '回忆温室' };
const EVENT_NAMES = { none: '无', rainstorm: '暴雨', caterpillar: '毛毛虫', treehole: '树洞问答' };
const statusName = (s) => STATUS_NAMES[s] || s;
const eventName = (e) => EVENT_NAMES[e] || e;

async function load() {
  loading.value = true;
  try {
    const res = await api.trees({ ...filters, page: page.value, pageSize });
    list.value = res.list;
    total.value = res.total;
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    loading.value = false;
  }
}

function search() {
  page.value = 1;
  load();
}

function goto(p) {
  if (p < 1 || p > totalPages.value) return;
  page.value = p;
  load();
}

async function fire(t, eventType) {
  if (busyId.value) return;
  busyId.value = t.id;
  try {
    const res = await api.triggerEvent(t.id, eventType);
    if (res.autoResolved) {
      toast('已触发暴雨，但被自动防雨棚抵御（未进入待处理事件）');
    } else {
      toast(`已为「${t.treeName}」触发${eventName(eventType)}事件`);
    }
    await load();
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    busyId.value = null;
  }
}

onMounted(load);
</script>

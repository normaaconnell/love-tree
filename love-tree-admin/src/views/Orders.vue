<template>
  <div>
    <header class="page-head">
      <div>
        <h1>订单流水</h1>
        <p>付费流水查询与客诉补发（补发会写入 admin_gift 审计记录）</p>
      </div>
      <button class="btn primary" @click="openCompensate">＋ 客诉补发</button>
    </header>

    <div class="filters">
      <input class="input" v-model="filters.buyerId" placeholder="买家 ID，如 user_A" @keyup.enter="search" />
      <input class="input" v-model="filters.orderNo" placeholder="订单号（模糊）" @keyup.enter="search" />
      <select class="select" v-model="filters.channel" @change="search">
        <option value="">全部渠道</option>
        <option value="wx_h5">wx_h5</option>
        <option value="wx_mini">wx_mini</option>
        <option value="alipay">alipay</option>
        <option value="admin_gift">admin_gift</option>
      </select>
      <select class="select" v-model="filters.status" @change="search">
        <option value="">全部状态</option>
        <option value="0">待支付</option>
        <option value="1">已支付生效</option>
        <option value="2">已退款</option>
        <option value="3">已取消</option>
      </select>
      <button class="btn ghost" @click="search">查询</button>
      <button class="btn ghost" @click="reset">重置</button>
    </div>

    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>订单号</th>
            <th>买家</th>
            <th>树ID</th>
            <th>道具</th>
            <th>金额</th>
            <th>渠道</th>
            <th>状态</th>
            <th>支付时间</th>
            <th>备注</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="o in list" :key="o.orderNo">
            <td class="mono">{{ o.orderNo }}</td>
            <td>{{ o.buyerId }}</td>
            <td>{{ o.treeId }}</td>
            <td>{{ o.itemName }}</td>
            <td style="font-weight: 700; color: #059669">¥{{ o.amountYuan }}</td>
            <td><span class="tag slate">{{ o.payChannel }}</span></td>
            <td>
              <span class="tag" :class="o.status === 1 ? 'green' : o.status === 0 ? 'amber' : 'slate'">
                {{ o.status === 1 ? '已支付' : o.status === 0 ? '待支付' : o.status === 3 ? '已取消' : '已退款' }}
              </span>
            </td>
            <td class="muted" style="font-size: 12px">{{ fmt(o.paidAt) }}</td>
            <td class="muted" style="font-size: 12px">{{ o.remark || '—' }}</td>
          </tr>
          <tr v-if="!loading && list.length === 0">
            <td colspan="9"><div class="empty">没有符合条件的订单</div></td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="pagination">
      <span>共 {{ total }} 条 · 第 {{ page }} / {{ totalPages }} 页</span>
      <button class="btn ghost sm" :disabled="page <= 1" @click="goto(page - 1)">上一页</button>
      <button class="btn ghost sm" :disabled="page >= totalPages" @click="goto(page + 1)">下一页</button>
    </div>

    <div v-if="showCompensate" class="modal-mask" @click.self="showCompensate = false">
      <div class="modal">
        <h3>客诉补发</h3>
        <div class="form-row">
          <div class="field">
            <label>小树 ID</label>
            <input class="input" type="number" min="1" v-model.number="comp.treeId" />
          </div>
          <div class="field">
            <label>补发给（不填默认树的 userA）</label>
            <input class="input" v-model="comp.buyerId" placeholder="如 user_B" />
          </div>
        </div>
        <div class="form-row">
          <div class="field">
            <label>补发道具</label>
            <select class="select" v-model="comp.itemId">
              <option value="">不补发道具</option>
              <option v-for="i in items" :key="i.id" :value="i.id">{{ i.name }}（{{ i.id }}）</option>
            </select>
          </div>
          <div class="field">
            <label>补发成长值（可单独填写）</label>
            <input class="input" type="number" min="0" max="3500" v-model.number="comp.exp" placeholder="如 100" />
          </div>
        </div>
        <div class="field">
          <label>补发原因（写入审计备注）</label>
          <input class="input" v-model="comp.reason" maxlength="255" placeholder="如：支付成功未到账，客服核实补发" />
        </div>
        <div class="modal-actions">
          <button class="btn ghost" @click="showCompensate = false">取消</button>
          <button class="btn primary" :disabled="saving" @click="submitCompensate">{{ saving ? '提交中...' : '确认补发' }}</button>
        </div>
      </div>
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
const filters = reactive({ buyerId: '', orderNo: '', channel: '', status: '' });
const showCompensate = ref(false);
const saving = ref(false);
const items = ref([]);
const comp = reactive({ treeId: 1, buyerId: '', itemId: '', exp: '', reason: '' });

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)));

function fmt(v) {
  if (!v) return '—';
  const d = new Date(v);
  if (isNaN(d.getTime())) return '—';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

async function load() {
  loading.value = true;
  try {
    const res = await api.orders({ ...filters, page: page.value, pageSize });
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

function reset() {
  Object.assign(filters, { buyerId: '', orderNo: '', channel: '', status: '' });
  search();
}

function goto(p) {
  if (p < 1 || p > totalPages.value) return;
  page.value = p;
  load();
}

async function openCompensate() {
  if (items.value.length === 0) {
    try {
      items.value = await api.items();
    } catch (e) {
      /* 忽略，仍可只补成长值 */
    }
  }
  Object.assign(comp, { treeId: 1, buyerId: '', itemId: '', exp: '', reason: '' });
  showCompensate.value = true;
}

async function submitCompensate() {
  if (saving.value) return;
  if (!comp.itemId && !Number(comp.exp)) {
    toast('请至少选择补发道具或填写补发成长值', 'error');
    return;
  }
  saving.value = true;
  try {
    const body = { treeId: Number(comp.treeId) };
    if (comp.buyerId.trim()) body.buyerId = comp.buyerId.trim();
    if (comp.itemId) body.itemId = comp.itemId;
    if (Number(comp.exp)) body.exp = Number(comp.exp);
    if (comp.reason.trim()) body.reason = comp.reason.trim();
    const res = await api.compensate(body);
    toast(`补发成功${res.gift ? '，补发单号 ' + res.gift.orderNo : ''}`);
    showCompensate.value = false;
    await load();
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

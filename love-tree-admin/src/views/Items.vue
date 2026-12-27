<template>
  <div>
    <header class="page-head">
      <div>
        <h1>道具商品</h1>
        <p>热更新道具价格、附赠成长值、每日限购与上下架状态</p>
      </div>
      <button class="btn ghost" @click="load">刷新</button>
    </header>

    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th style="width: 110px">ID</th>
            <th>名称 / 描述</th>
            <th style="width: 100px">价格</th>
            <th style="width: 90px">附赠成长值</th>
            <th style="width: 100px">类型</th>
            <th style="width: 100px">每日限购</th>
            <th style="width: 90px">状态</th>
            <th style="width: 90px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in list" :key="item.id">
            <td class="mono">{{ item.id }}</td>
            <td>
              <div style="font-weight: 600">{{ item.name }}</div>
              <div class="muted" style="font-size: 12px; margin-top: 4px">{{ item.description }}</div>
            </td>
            <td style="font-weight: 700; color: #059669">¥{{ item.priceYuan }}</td>
            <td>{{ item.expBonus > 0 ? '+' + item.expBonus : '—' }}</td>
            <td><span class="tag slate">{{ categoryName(item.category) }}</span></td>
            <td>{{ item.dailyLimit > 0 ? item.dailyLimit + ' 次/人/日' : '不限' }}</td>
            <td>
              <span class="tag" :class="item.isActive ? 'green' : 'slate'">{{ item.isActive ? '在售' : '已下架' }}</span>
            </td>
            <td><button class="btn ghost sm" @click="openEdit(item)">编辑</button></td>
          </tr>
          <tr v-if="list.length === 0">
            <td colspan="8"><div class="empty">正在加载商品...</div></td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="showModal && editing" class="modal-mask" @click.self="showModal = false">
      <div class="modal">
        <h3>编辑道具 · {{ editing.id }}</h3>
        <div class="form-row">
          <div class="field">
            <label>道具名称</label>
            <input class="input" v-model="form.name" maxlength="64" />
          </div>
          <div class="field">
            <label>价格（元）</label>
            <input class="input" type="number" min="0" step="0.01" v-model.number="form.priceYuan" />
          </div>
        </div>
        <div class="form-row">
          <div class="field">
            <label>附赠成长值</label>
            <input class="input" type="number" min="0" step="10" v-model.number="form.expBonus" />
          </div>
          <div class="field">
            <label>道具类型</label>
            <select class="select" v-model="form.category">
              <option value="growth">growth · 直接加成长值</option>
              <option value="inventory">inventory · 进入背包</option>
              <option value="effect">effect · 全屏特效</option>
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="field">
            <label>每日限购（0 = 不限）</label>
            <input class="input" type="number" min="0" step="1" v-model.number="form.dailyLimit" />
          </div>
          <div class="field">
            <label>排序（越小越靠前）</label>
            <input class="input" type="number" step="1" v-model.number="form.sortOrder" />
          </div>
        </div>
        <div class="field">
          <label>描述</label>
          <textarea class="textarea" v-model="form.description" maxlength="255" style="min-height: 70px"></textarea>
        </div>
        <label class="checkbox-row">
          <input type="checkbox" v-model="form.isActive" />
          在售（关闭后商城不展示，已创建的待支付订单回调时限购校验仍生效）
        </label>
        <div class="modal-actions">
          <button class="btn ghost" @click="showModal = false">取消</button>
          <button class="btn primary" :disabled="saving" @click="save">{{ saving ? '保存中...' : '保存修改' }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue';
import { api } from '../api';
import { toast } from '../toast';

const list = ref([]);
const showModal = ref(false);
const editing = ref(null);
const saving = ref(false);
const form = reactive({
  name: '',
  priceYuan: 0,
  expBonus: 0,
  category: 'inventory',
  dailyLimit: 0,
  description: '',
  sortOrder: 0,
  isActive: true
});

const CATEGORY_NAMES = { growth: '成长加速', inventory: '背包道具', effect: '全屏特效' };
const categoryName = (c) => CATEGORY_NAMES[c] || c;

async function load() {
  try {
    list.value = await api.items();
  } catch (e) {
    toast(e.message, 'error');
  }
}

function openEdit(item) {
  editing.value = item;
  Object.assign(form, {
    name: item.name,
    priceYuan: item.priceYuan,
    expBonus: item.expBonus,
    category: item.category,
    dailyLimit: item.dailyLimit,
    description: item.description,
    sortOrder: item.sortOrder,
    isActive: item.isActive
  });
  showModal.value = true;
}

async function save() {
  if (saving.value || !editing.value) return;
  if (!form.name.trim()) return toast('请填写道具名称', 'error');
  if (Number(form.priceYuan) < 0 || Number.isNaN(Number(form.priceYuan))) return toast('价格不能为负数', 'error');
  saving.value = true;
  try {
    await api.updateItem(editing.value.id, {
      name: form.name.trim(),
      priceCents: Math.round(Number(form.priceYuan) * 100),
      expBonus: Number(form.expBonus) || 0,
      category: form.category,
      dailyLimit: Number(form.dailyLimit) || 0,
      description: form.description,
      sortOrder: Number(form.sortOrder) || 0,
      isActive: form.isActive
    });
    toast('道具已更新，前端下次拉取即生效');
    showModal.value = false;
    await load();
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

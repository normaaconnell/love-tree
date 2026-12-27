<template>
  <div>
    <header class="page-head">
      <div>
        <h1>树洞题库</h1>
        <p>配置树洞三观问答题库，支持按阶段筛选与上下架</p>
      </div>
      <button class="btn primary" @click="openCreate">＋ 新建题目</button>
    </header>

    <div class="filters">
      <select class="select" v-model="filters.stage" @change="load">
        <option value="">全部阶段</option>
        <option value="1">1 · 破冰</option>
        <option value="2">2 · 三观</option>
        <option value="3">3 · 暧昧</option>
      </select>
      <input class="input" v-model="filters.keyword" placeholder="搜索题目关键词" @keyup.enter="load" />
      <button class="btn ghost" @click="load">查询</button>
    </div>

    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th style="width: 64px">ID</th>
            <th style="width: 110px">阶段</th>
            <th>题目</th>
            <th style="width: 90px">选项数</th>
            <th style="width: 90px">状态</th>
            <th style="width: 90px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="q in list" :key="q.id">
            <td class="mono">{{ q.id }}</td>
            <td><span class="tag blue">{{ q.stage }} · {{ stageName(q.stage) }}</span></td>
            <td>
              <div style="font-weight: 600">{{ q.question }}</div>
              <div class="muted" style="font-size: 12px; margin-top: 4px">
                {{ q.options.map((o, i) => `${i + 1}. ${o}`).join('　') }}
              </div>
            </td>
            <td>{{ q.options.length }} 项</td>
            <td>
              <span class="tag" :class="q.isActive ? 'green' : 'slate'">{{ q.isActive ? '上架中' : '已下架' }}</span>
            </td>
            <td><button class="btn ghost sm" @click="openEdit(q)">编辑</button></td>
          </tr>
          <tr v-if="!loading && list.length === 0">
            <td colspan="6"><div class="empty">没有符合条件的题目</div></td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="showModal" class="modal-mask" @click.self="showModal = false">
      <div class="modal">
        <h3>{{ editing ? `编辑题目 #${editing.id}` : '新建树洞题目' }}</h3>
        <div class="form-row">
          <div class="field">
            <label>所属阶段</label>
            <select class="select" v-model.number="form.stage">
              <option :value="1">1 · 破冰</option>
              <option :value="2">2 · 三观</option>
              <option :value="3">3 · 暧昧</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label>题目内容</label>
          <input class="input" v-model="form.question" maxlength="255" placeholder="如：如果两个人吵架了，你更希望怎么处理？" />
        </div>
        <div class="field">
          <label>选项（每行一个，2-6 个）</label>
          <textarea class="textarea" v-model="form.optionsText" placeholder="每行填写一个选项"></textarea>
        </div>
        <label class="checkbox-row">
          <input type="checkbox" v-model="form.isActive" />
          上架（关闭后新触发的树洞问答不会抽到该题）
        </label>
        <div class="modal-actions">
          <button class="btn ghost" @click="showModal = false">取消</button>
          <button class="btn primary" :disabled="saving" @click="save">{{ saving ? '保存中...' : '保存' }}</button>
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
const loading = ref(false);
const saving = ref(false);
const showModal = ref(false);
const editing = ref(null);
const filters = reactive({ stage: '', keyword: '' });
const form = reactive({ stage: 1, question: '', optionsText: '', isActive: true });

const STAGE_NAMES = { 1: '破冰', 2: '三观', 3: '暧昧' };
const stageName = (s) => STAGE_NAMES[s] || s;

async function load() {
  loading.value = true;
  try {
    list.value = await api.questions({ stage: filters.stage, keyword: filters.keyword.trim() });
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  editing.value = null;
  Object.assign(form, { stage: 1, question: '', optionsText: '', isActive: true });
  showModal.value = true;
}

function openEdit(q) {
  editing.value = q;
  Object.assign(form, { stage: q.stage, question: q.question, optionsText: q.options.join('\n'), isActive: q.isActive });
  showModal.value = true;
}

async function save() {
  if (saving.value) return;
  const question = form.question.trim();
  const options = form.optionsText
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  if (question.length < 4) return toast('题目至少 4 个字', 'error');
  if (options.length < 2) return toast('至少填写 2 个选项（每行一个）', 'error');
  saving.value = true;
  try {
    const body = { stage: Number(form.stage), question, options, isActive: form.isActive };
    if (editing.value) {
      await api.updateQuestion(editing.value.id, body);
      toast('题目已更新');
    } else {
      await api.createQuestion(body);
      toast('题目已新增');
    }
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

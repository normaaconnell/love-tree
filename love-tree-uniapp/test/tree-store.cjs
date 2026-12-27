const { test } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const { readFileSync } = require('node:fs');

const { outputText } = ts.transpileModule(readFileSync('src/stores/treeStore.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
});

function setup(active) {
  const storage = new Map([['lt_tree_id', 1]]);
  const routes = [];
  const uni = {
    getStorageSync: key => storage.get(key),
    setStorageSync: (key, value) => storage.set(key, value),
    removeStorageSync: key => storage.delete(key),
    reLaunch: ({ url }) => routes.push(url),
    showToast() {}
  };
  const api = {
    treeInfo: async id => ({ tree: { id, status: active.includes(id) ? 1 : 3 }, effects: [] }),
    treeList: async () => ({ active: active.map(treeId => ({ treeId })), greenhouseCount: 1 })
  };
  const store = {};
  const modules = { vue: require('vue'), '../api': { api }, '../config/stages': {}, '../utils/platformAdapter': {} };
  new Function('exports', 'require', 'uni', outputText)(store, name => modules[name], uni);
  return { store, storage, routes, api };
}

test('首页跳过缓存中已移栽的树，选择其他活跃树', async () => {
  const { store, storage } = setup([2]);
  assert.equal(await store.resolveInitialTree(), 'tree');
  assert.equal(store.treeState.info.tree.id, 2);
  assert.equal(storage.get('lt_tree_id'), 2);
});

test('对方移栽后刷新会清空当前树，无其他活跃树时回到合种页', async () => {
  const active = [1];
  const { store, storage, routes } = setup(active);
  await store.resolveInitialTree();
  active.pop();
  await store.refresh();
  assert.equal(store.treeState.info, null);
  assert.equal(storage.has('lt_tree_id'), false);
  assert.deepEqual(routes, ['/pages/tree/index']);
  assert.equal(await store.resolveInitialTree(), 'bind');
});

test('对方已作答时不购买或消耗锦囊', async () => {
  const { store, api } = setup([1]);
  await store.resolveInitialTree();
  const info = store.treeState.info;
  info.activeEvent = { type: 'treehole' };
  info.question = { id: 3, partnerAnswered: true };
  let calls = 0;
  api.createOrder = api.skipHole = () => { calls++; };
  for (const topic of [0, 1]) {
    info.stock = { topic };
    assert.equal(await store.skipHoleQuestion(), false);
  }
  assert.equal(calls, 0);
});

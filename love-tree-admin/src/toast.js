import { reactive } from 'vue';

export const toasts = reactive([]);

export function toast(msg, type = 'success') {
  const id = Date.now() + Math.random();
  toasts.push({ id, msg, type });
  setTimeout(() => {
    const idx = toasts.findIndex((t) => t.id === id);
    if (idx > -1) toasts.splice(idx, 1);
  }, 2600);
}

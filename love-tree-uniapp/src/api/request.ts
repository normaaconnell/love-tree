// 统一请求封装：解包 { code, message, data }，401 时自动回登录页
const BASE_URL: string = (import.meta.env.VITE_API_BASE as string) || '';

const TOKEN_KEY = 'lt_token';

export interface RequestOptions {
  url: string;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  data?: Record<string, any>;
  /** 是否携带 token（默认 true） */
  auth?: boolean;
  /** 是否静默处理错误（不弹 toast，由调用方自行处理） */
  silent?: boolean;
}

function redirectToLogin() {
  try {
    const pages = getCurrentPages();
    const current: any = pages[pages.length - 1];
    const route = current?.route || '';
    if (route === 'pages/login/index') return;
    uni.reLaunch({ url: '/pages/login/index' });
  } catch {
    /* ignore */
  }
}

export function request<T = any>(options: RequestOptions): Promise<T> {
  const token = uni.getStorageSync(TOKEN_KEY);
  const needAuth = options.auth !== false;

  return new Promise<T>((resolve, reject) => {
    uni.request({
      url: BASE_URL + options.url,
      method: options.method || 'GET',
      data: options.data,
      timeout: 15000,
      header: {
        'Content-Type': 'application/json',
        ...(needAuth && token ? { Authorization: `Bearer ${token}` } : {})
      },
      success: (res: any) => {
        if (needAuth && token !== uni.getStorageSync(TOKEN_KEY)) {
          reject(new Error('登录状态已变更'));
          return;
        }
        const body = res.data || {};
        if (res.statusCode >= 200 && res.statusCode < 300 && body.code === 0) {
          resolve(body.data as T);
          return;
        }
        const err: any = new Error(body.message || `请求失败（${res.statusCode}）`);
        err.statusCode = res.statusCode;
        err.code = body.code ?? res.statusCode;
        if (res.statusCode === 401 && needAuth) {
          uni.removeStorageSync(TOKEN_KEY);
          uni.removeStorageSync('lt_user');
          redirectToLogin();
        }
        reject(err);
      },
      fail: () => {
        reject(new Error('网络异常，请确认服务已启动后重试'));
      }
    });
  });
}

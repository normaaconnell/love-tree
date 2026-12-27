// utils/platformAdapter.ts
// H5 网页过渡版与微信小程序正式版双端适配层

export const PlatformAdapter = {
  /** 判断是否为 iOS 微信小程序（规避 iOS 虚拟商品支付审核风险） */
  isIosWeixin(): boolean {
    // #ifdef MP-WEIXIN
    try {
      const sys = uni.getSystemInfoSync();
      return sys.platform === 'ios';
    } catch {
      return false;
    }
    // #endif
    return false;
  },

  /** 当前支付渠道标识 */
  payChannel(): 'wx_h5' | 'wx_mini' {
    // #ifdef MP-WEIXIN
    return 'wx_mini';
    // #endif
    // #ifdef H5
    return 'wx_h5';
    // #endif
    return 'wx_h5';
  },

  /** iOS 小程序端虚拟支付拦截提示 */
  showIosPayBlocked() {
    uni.showModal({
      title: '温馨提示',
      content: '受苹果平台规范限制，iOS 端暂不支持直接购买虚拟装扮。你可以复制链接到浏览器打开网页版 H5 购买，或参与线下权益活动获取哦～',
      showCancel: false,
      confirmText: '我知道了'
    });
  },

  /** 喊 TA 来 / 邀请互动 */
  invitePartner(msg: string) {
    // #ifdef H5
    const shareText = `${msg} 快来看看我们的小树：${typeof window !== 'undefined' ? window.location.href : ''}`;
    uni.setClipboardData({
      data: shareText,
      success: () => {
        uni.showToast({ title: '已复制邀请语，快去发给 TA 吧', icon: 'none' });
      }
    });
    // #endif

    // #ifdef MP-WEIXIN
    uni.showToast({ title: '请点击右下角「喊 TA 来」转发给微信好友', icon: 'none' });
    // #endif
  },

  /** 微信一次性订阅消息（仅小程序端生效） */
  requestSubscribe(tmplIds: string[]) {
    // #ifdef MP-WEIXIN
    uni.requestSubscribeMessage({
      tmplIds,
      success: (res: any) => console.log('订阅结果:', res),
      fail: (err: any) => console.warn('订阅取消或失败:', err)
    });
    // #endif
  },

  /**
   * 拉起支付（灰度/演示环境为 mock 支付，返回 true 后由调用方触发 /api/pay/mock-notify）。
   * 生产环境：这里改为使用服务端下单返回的 payParams 调起 uni.requestPayment（wx.requestPayment），
   * 微信侧支付成功回调由服务端 /api/pay/notify 验签后完成发奖，不依赖客户端 notify。
   */
  async payForItem(_itemId: string, _priceYuan: number): Promise<boolean> {
    if (this.isIosWeixin()) {
      this.showIosPayBlocked();
      return false;
    }
    uni.showLoading({ title: '拉起支付中...', mask: true });
    await new Promise((r) => setTimeout(r, 500));
    uni.hideLoading();
    return true;
  }
};

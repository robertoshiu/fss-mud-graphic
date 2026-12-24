// 滾輪事件的意圖：觸控板兩指滑動＝移動地圖、捏合＝縮放；滑鼠滾輪＝縮放。純函式風格，可測試。
//
// 瀏覽器不會說是哪一種裝置，只能看數值：
// - 捏合：瀏覽器會送出帶 ctrlKey 的 wheel
// - 滑鼠滾輪：一格一格，沒有橫向，wheelDelta 是 120 的倍數（Firefox 用「行」當單位）
// - 其他都當觸控板。同一串滑動（間隔 250 毫秒內）沿用第一個判斷，不會滑到一半變成縮放
export class WheelSense {
  constructor(pref = () => 'auto') {
    this.pref = pref;
    this.last = -Infinity;
    this.kind = 'pan';
  }

  read(e, now = Date.now()) {
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    let dx = (e.deltaX || 0) * unit;
    let dy = (e.deltaY || 0) * unit;
    const pinch = !!(e.ctrlKey || e.metaKey);
    const streaming = now - this.last < 250;
    this.last = now;
    if (pinch) {
      this.last = -Infinity;
      return { kind: 'zoom', factor: Math.exp(-Math.max(-60, Math.min(60, dy)) * 0.012) };
    }
    if (!streaming) {
      const p = this.pref();
      const wd = Math.abs(e.wheelDeltaY ?? e.wheelDelta ?? 0);
      const notch = e.deltaMode === 1 || (!dx && wd >= 120 && wd % 120 === 0 && Math.abs(dy) >= 80);
      this.kind = p === 'zoom' || p === 'pan' ? p : notch && !e.shiftKey ? 'zoom' : 'pan';
    }
    if (this.kind === 'zoom') return { kind: 'zoom', factor: Math.exp(-Math.max(-240, Math.min(240, dy)) * 0.0015) };
    if (e.shiftKey && !dx) [dx, dy] = [dy, 0];
    return { kind: 'pan', dx, dy };
  }
}

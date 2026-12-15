/**
 * 老板键伪装控制器：按下 B 或 Esc 瞬间暂停游戏并切换为高仿真 VS Code 实验代码页面。
 */
export class BossKeyController {
  constructor({ overlayEl, resumeBannerEl, onPause, onResumeReady }) {
    this.overlayEl = overlayEl;
    this.resumeBannerEl = resumeBannerEl;
    this.onPause = onPause;
    this.onResumeReady = onResumeReady;
    this.active = false;
    this.originalTitle = document.title;
  }

  toggle() {
    if (this.active) {
      this.deactivate();
    } else {
      this.activate();
    }
  }

  activate() {
    if (this.active) return;
    this.active = true;
    this.overlayEl.classList.remove('hidden');
    this.overlayEl.setAttribute('aria-hidden', 'false');
    document.title = 'linked_list_lab3.c - Visual Studio Code';
    this.onPause?.();
  }

  deactivate() {
    if (!this.active) return;
    this.active = false;
    this.overlayEl.classList.add('hidden');
    this.overlayEl.setAttribute('aria-hidden', 'true');
    document.title = this.originalTitle;
    this.resumeBannerEl?.classList.remove('hidden');
    this.onResumeReady?.();
  }

  hideResumeBanner() {
    this.resumeBannerEl?.classList.add('hidden');
  }
}

// 書籤頁籤設定：參照 viewer-setting 的正式子插件、dialog、暫存與離開確認。
(() => {
  'use strict';
  const POSITIONS = ['top', 'left', 'right', 'bottom'];
  const OVERFLOWS = ['scroll', 'dropdown', 'wrap'];
  const normalize = value => ({
    position: POSITIONS.includes(value?.position) ? value.position : 'top',
    overflow: OVERFLOWS.includes(value?.overflow) ? value.overflow : 'scroll',
    hoverList: value?.hoverList !== false,
    hoverSmall: value?.hoverSmall !== false
  });

  registerPlugin('bookmark-setting', {
    icon: 'setting',
    label: '頁籤設定',
    mode: 'bookmark',
    order: 98,
    open(options) {
      if (!options) {
        const bookmark = window.plugins?.['bookmark'];
        if (!bookmark) return console.error('Bookmark 插件尚未註冊');
        options = {
          position: bookmark.loadData('bookmarkTabPos') || 'top',
          overflow: bookmark.loadData('bookmarkTabOverflow') || 'scroll',
          hoverList: bookmark.loadData('bookmarkHoverPreview')?.list !== false,
          hoverSmall: bookmark.loadData('bookmarkHoverPreview')?.small !== false,
          onApply(next) {
            bookmark.saveData(next.position, 'bookmarkTabPos');
            bookmark.saveData(next.overflow, 'bookmarkTabOverflow');
            bookmark.saveData({list: next.hoverList, small: next.hoverSmall}, 'bookmarkHoverPreview');
            bookmark.applyTabSettings?.(next);
          }
        };
      }
      if (!this.dialog) this.load();
      if (this.dialog.open) return;
      this.onApply = options?.onApply;
      this.baseline = normalize(options || {});
      this.draft = { ...this.baseline };
      this.refreshSettings();
      this.dialog.showModal();
    },
    load(content) {
      if (this.dialog?.isConnected) return;
      const dialog = document.createElement('dialog');
      dialog.className = 'bookmark-setting-dialog app-dialog';
      dialog.setAttribute('aria-label', '書籤設定');
      dialog.innerHTML = `
        <form class="bookmark-setting-box tb-settings app-dialog-panel-medium" method="dialog">
          <header class="app-modal-header">
            <span class="app-modal-header-icon" aria-hidden="true">${resolveIcon('setting')}</span>
            <div class="app-modal-header-info"><h2 class="app-modal-header-title bookmark-setting-title">書籤設定</h2><p class="app-modal-header-subtitle">自訂書籤頁籤與管理資料清理</p></div>
            <button type="button" class="app-modal-header-close bookmark-setting-close" aria-label="關閉設定">✕</button>
          </header>
          <div class="bookmark-setting-workspace app-dialog-body">
            <nav class="guest-settings-nav" aria-label="設定分類">
              <button type="button" data-setting-category="general" aria-current="true">
                ${resolveIcon('bookmark', null, 16)}<span>頁籤設定</span>
              </button>
              <button type="button" data-setting-category="cleanup">資料清理</button>
            </nav>
            <div class="setting-content" data-setting-panel="general">
            <section class="setting-section">
              <div class="setting-section-title"><span>頁籤位置</span><small>選擇頁籤所在的畫面邊緣</small></div>
              <div class="setting-position-layout">
                <div class="setting-position-grid" role="group" aria-label="頁籤位置">
                  <button type="button" class="setting-pos setting-pos-top" data-pos="top">↑ 上方</button>
                  <button type="button" class="setting-pos setting-pos-left" data-pos="left">← 左側</button>
                  <div class="setting-position-preview" aria-hidden="true"><span class="setting-preview-bar"></span><span class="setting-preview-line"></span><span class="setting-preview-line short"></span></div>
                  <button type="button" class="setting-pos setting-pos-right" data-pos="right">右側 →</button>
                  <button type="button" class="setting-pos setting-pos-bottom" data-pos="bottom">↓ 下方</button>
                </div>
              </div>
            </section>
            <section class="setting-section">
              <div class="setting-section-title"><span>頁籤溢出</span><small>上方或下方頁籤過多時的呈現方式</small></div>
              <div class="setting-segments bookmark-setting-overflow" role="group" aria-label="頁籤溢出">
                <button type="button" class="setting-segment" data-of="scroll">捲動</button>
                <button type="button" class="setting-segment" data-of="dropdown">下拉選單</button>
                <button type="button" class="setting-segment" data-of="wrap">多行</button>
              </div>
              <small class="bookmark-setting-hint" hidden>左右側頁籤不使用水平溢出模式</small>
            </section>
            <section class="setting-section bookmark-hover-settings">
              <div class="setting-section-title"><span>快照預覽</span><small>滑鼠經過書籤時，自動顯示快照預覽。</small></div>
              <div class="bookmark-hover-row"><span>${resolveIcon('bookmarkViewList', null, 16)} 清單模式</span><button type="button" class="setting-switch" role="switch" aria-label="清單模式快照預覽" data-hover-setting="hoverList"><span></span></button></div>
              <div class="bookmark-hover-row"><span>${resolveIcon('bookmarkViewSmall', null, 16)} 小圖示模式</span><button type="button" class="setting-switch" role="switch" aria-label="小圖示模式快照預覽" data-hover-setting="hoverSmall"><span></span></button></div>
              <small class="bookmark-hover-hint">關閉後仍可點擊 ${resolveIcon('bookmarkPreview')} 查看快照。</small>
            </section>
            </div>
            <div class="bookmark-setting-cleanup" data-setting-panel="cleanup" hidden>
              ${GuestDiffPanel.cleanupSetting}
            </div>
          </div>
          <footer class="app-dialog-footer">
            <span class="bookmark-setting-unsaved setting-unsaved" aria-live="polite"></span>
            <button type="button" class="bookmark-setting-done setting-apply btn-confirm" data-setting-footer-action="apply">套用設定 ✓</button>
          </footer>
        </form>`;
      (content || document.body).appendChild(dialog);
      this.dialog = dialog;
      GuestDiffPanel.bindCleanupSettings(dialog, target => window.plugins['bookmark-guest'].openGuestCleanup(target));
      const title = dialog.querySelector('.bookmark-setting-title');
      const unsaved = dialog.querySelector('.bookmark-setting-unsaved');
      const changed = () => this.draft.hoverList !== this.baseline.hoverList || this.draft.hoverSmall !== this.baseline.hoverSmall || this.draft.position !== this.baseline.position ||
        ((['top','bottom'].includes(this.draft.position) ? this.draft.overflow : 'scroll') !==
         (['top','bottom'].includes(this.baseline.position) ? this.baseline.overflow : 'scroll'));
      const sync = () => {
        const dirty = changed();
        if (dirty && typeof markEdited === 'function') markEdited(title);
        else if (!dirty && typeof clearEdited === 'function') clearEdited(title);
        unsaved.textContent = dirty ? '● 尚未套用變更' : '';
      };
      const preview = dialog.querySelector('.setting-position-preview');
      this.refreshSettings = () => {
        preview.dataset.position = this.draft.position;
        dialog.querySelectorAll('[data-pos]').forEach(button => {
          const active = button.dataset.pos === this.draft.position;
          button.classList.toggle('active', active);
          button.setAttribute('aria-pressed', String(active));
        });
        const horizontal = ['top','bottom'].includes(this.draft.position);
        dialog.querySelectorAll('[data-of]').forEach(button => {
          button.disabled = !horizontal;
          const active = horizontal && button.dataset.of === this.draft.overflow;
          button.classList.toggle('active', active);
          button.setAttribute('aria-pressed', String(active));
        });
        dialog.querySelector('.bookmark-setting-hint').hidden = horizontal;
        dialog.querySelectorAll('[data-hover-setting]').forEach(button => {
          const active = this.draft[button.dataset.hoverSetting];
          button.classList.toggle('on', active);
          button.setAttribute('aria-checked', String(active));
        });
        sync();
      };
      dialog.querySelectorAll('[data-hover-setting]').forEach(button => button.addEventListener('click', () => {
        const key = button.dataset.hoverSetting;
        this.draft[key] = !this.draft[key];
        this.refreshSettings();
      }));
      dialog.querySelectorAll('[data-pos]').forEach(button => button.addEventListener('click', () => {
        this.draft.position = button.dataset.pos;
        this.refreshSettings();
      }));
      dialog.querySelectorAll('[data-of]').forEach(button => button.addEventListener('click', () => {
        if (button.disabled) return;
        this.draft.overflow = button.dataset.of;
        this.refreshSettings();
      }));
      { const root = dialog.querySelector('.bookmark-setting-overflow'); root.classList.add('site-switch','setting-choice-switch'); root.querySelectorAll('button').forEach(b=>{b.dataset.value=b.dataset.of; if(!b.querySelector('span')){const span=document.createElement('span');span.textContent=b.textContent;b.replaceChildren(span);}}); const control=SiteSwitch.bind(root,this.draft?.overflow ?? normalize({}).overflow); const refresh=this.refreshSettings; this.refreshSettings=()=>{refresh();control.setValue(this.draft.overflow);}; }
      const close = () => {
        if (!changed()) { dialog.close(); return; }
        const discard = () => { dialog.close(); this.draft = { ...this.baseline }; this.refreshSettings(); };
        if (typeof confirmLeave === 'function') confirmLeave(true, discard);
        else if (window.confirm('設定尚未套用，確定放棄變更？')) discard();
      };
      dialog.querySelector('.bookmark-setting-close').addEventListener('click', close);
      dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
      dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
      dialog.querySelector('form').addEventListener('submit', event => event.preventDefault());
      const footerAction = dialog.querySelector('[data-setting-footer-action]');
      footerAction.addEventListener('click', () => {
        if (footerAction.dataset.settingFooterAction === 'close') { close(); return; }
        const next = { position: this.draft.position,
          overflow: ['top','bottom'].includes(this.draft.position) ? this.draft.overflow : 'scroll', hoverList: this.draft.hoverList, hoverSmall: this.draft.hoverSmall };
        try {
          if (typeof this.onApply === 'function') this.onApply(next);
          this.baseline = { ...next };
          this.draft = { ...next };
          dialog.close();
          this.refreshSettings();
        } catch (error) { console.error('書籤頁籤設定套用失敗:', error); }
      });
    }
  });
})();

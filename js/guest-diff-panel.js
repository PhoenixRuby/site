/* Shared presentation shell. Storage, identity, archiving and content belong to each mode. */
const GuestDiffPanel = (() => {
  let dialogId = 0;
  const pinMarkup = (prefix = 'guest-diff') => `<div class="guest-diff-pin-options ${prefix}-pin-options">
    <label class="${prefix}-pin"><input type="checkbox" role="switch"> 釘選以歸檔</label>
    <label class="${prefix}-keep" hidden><input type="checkbox" role="switch" checked> 歸檔後保留訪客原檔</label>
  </div>`;

  function createShell({ mode, noun, prefix = mode + '-guest', sideClass = prefix + '-side', sideHTML = '', archive = false, viewOriginals = false }) {
    const panel = document.createElement('section');
    const titleId = mode + 'GuestTitle';
    const sideId = mode + 'GuestSide';
    panel.className = `guest-diff-panel ${prefix}-panel`;
    panel.hidden = true;
    panel.setAttribute('aria-labelledby', titleId);
    panel.innerHTML = `<div class="guest-diff-divider ${prefix}-divider" role="separator" tabindex="0"
        aria-label="調整上下區域比例" aria-controls="app-content" aria-orientation="horizontal" aria-valuemin="22" aria-valuemax="70" aria-valuenow="46"></div>
      <header class="app-modal-header guest-diff-header ${prefix}-header">
        <div class="guest-diff-heading ${prefix}-heading">
          <span class="app-modal-header-icon" aria-hidden="true">${resolveIcon('compare')}</span>
          <div class="app-modal-header-info"><h2 class="app-modal-header-title" id="${titleId}">發現訪客未歸檔項目</h2>
            <p class="app-modal-header-subtitle">釘選要歸檔的${noun}</p></div>
        </div>
        <div class="guest-diff-actions ${prefix}-actions"><div class="guest-diff-filters ${prefix}-filters" role="group" aria-label="篩選未歸檔${noun}">
          <button type="button" data-filter="all">全部 <span>0</span></button>
          <button type="button" data-filter="selected">已釘選 <span>0</span></button>
          <button type="button" data-filter="unselected">未釘選 <span>0</span></button>
        </div>
          <div class="guest-diff-batch-switch guest-diff-pin-options">
            <label><input type="checkbox" role="switch" data-batch-mode> 批次釘選</label>
          </div>
          <div class="guest-diff-batch-actions" data-batch-actions hidden>
            <button type="button" data-batch-all>全部釘選</button>
            <button type="button" data-batch-clear>全部取消</button>
          </div>
        </div>
        <div class="guest-diff-header-controls ${prefix}-header-controls">
          ${viewOriginals ? '<button type="button" class="btn-reset" data-view-originals><span data-svgicon="incognito" data-svgsize="16" aria-hidden="true"></span>查看訪客原檔 <span data-guest-original-count></span></button>' : ''}
          ${archive ? '<button type="button" data-archive hidden>歸檔至本機</button>' : ''}
          <button type="button" class="${prefix}-upload" data-upload hidden>上傳至雲端</button>
          <button type="button" class="app-modal-header-close" aria-label="關閉訪客差異">×</button>
        </div>
      </header>
      <div class="guest-diff-split ${prefix}-split">
        <div class="guest-diff-list ${prefix}-list"><div class="${prefix}-grid"></div><p class="${prefix}-empty" data-empty hidden>這個篩選下沒有${noun}。</p></div>
        <div class="guest-diff-side-divider ${prefix}-side-divider" role="separator" tabindex="0"
          aria-label="調整右側明細寬度" aria-controls="${sideId}" aria-orientation="vertical" aria-valuemin="26" aria-valuemax="55" aria-valuenow="33"></div>
        <div class="guest-diff-side ${sideClass}" id="${sideId}" hidden>${sideHTML}</div>
      </div>`;
    return { panel, list: panel.querySelector('.guest-diff-list'), split: panel.querySelector('.guest-diff-split'),
      side: panel.querySelector('.guest-diff-side'), divider: panel.querySelector('.guest-diff-divider'),
      sideDivider: panel.querySelector('.guest-diff-side-divider') };
  }

  class Controller {
    constructor(options) {
      Object.assign(this, options);
      this.opened = false;
      this.closing = false;
      this.upperShare = 46;
      this.sideShare = 100 / 3;
      this.scrolls = new Map();
      this.events = new AbortController();
      const { signal } = this.events;
      this.panel.querySelector('.app-modal-header-close').addEventListener('click', () => this.close(), { signal });
      this.batchSwitch = this.panel.querySelector('[data-batch-mode]');
      this.batchActions = this.panel.querySelector('[data-batch-actions]');
      this.batchAll = this.panel.querySelector('[data-batch-all]');
      this.batchClear = this.panel.querySelector('[data-batch-clear]');
      this.batchSwitch.onchange = () => this.setBatchMode(this.batchSwitch.checked);
      this.batchAll.onclick = () => this.onBatchPin(this.batchFingerprints, true);
      this.batchClear.onclick = () => this.onBatchPin(this.batchFingerprints, false);
      this.list.addEventListener('click', event => this.handleBatchTile(event), { capture: true, signal });
      this.list.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') this.handleBatchTile(event);
      }, { capture: true, signal });
      this.list.addEventListener('contextmenu', event => {
        if (!this.batchMode) return;
        event.preventDefault();
        event.stopPropagation();
      }, { capture: true, signal });
      this.bindDivider(this.divider, 'upper');
      this.bindDivider(this.sideDivider, 'side');
      this.modeObserver = new MutationObserver(() => {
        if (window.viewMode !== this.mode) {
          this.cancelAnimations();
          if (this.closing) { this.closing = false; this.opened = false; }
          this.layout(false);
          this.onModeExit?.();
        } else if (this.opened) this.layout(true);
      });
      this.modeObserver.observe(document.body, { attributes: true, attributeFilter: ['data-view-mode'] });
      document.addEventListener('wheel', event => {
        if (!this.opened || this.panel.hidden || window.viewMode !== this.mode || event.ctrlKey || event.metaKey ||
            event.shiftKey || event.defaultPrevented || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
            event.target.closest?.('dialog, [role="dialog"]')) return;
        event.stopPropagation();
      }, { passive: true, signal });
      document.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || event.defaultPrevented || !this.opened || window.viewMode !== this.mode ||
            document.querySelector('dialog[open]')) return;
        if (this.onEscape?.()) return;
        if (event.target.closest?.('[role="menu"]')) return;
        event.preventDefault();
        if (this.batchSwitch.checked) {
          this.setBatchMode(false);
          this.batchSwitch.focus();
        } else this.close();
      }, { signal });
    }
    get batchMode() { return this.batchSwitch.checked; }
    get wrapper() { return document.getElementById('app-content'); }
    get listScroll() { return this.scrolls.get(this.list); }
    get animating() { return Boolean(this.panelAnimation); }
    motion() { return !matchMedia('(prefers-reduced-motion: reduce)').matches; }
    layout(visible) {
      visible = visible && window.viewMode === this.mode && (this.isAvailable?.() ?? true);
      const wrapper = this.wrapper;
      if (!this.panel.isConnected) wrapper.after(this.panel);
      this.panel.hidden = !visible;
      if (this.compareClass) wrapper.classList.toggle(this.compareClass, visible);
      if (visible) {
        wrapper.style.setProperty('--guest-diff-upper', this.upperShare + 'dvh');
        wrapper.dataset.guestDiffMode = this.mode;
        wrapper.classList.add('guest-diff-active');
        this.attachScrolls();
      } else {
        this.cancelAnimations();
        if (wrapper.dataset.guestDiffMode === this.mode) {
          delete wrapper.dataset.guestDiffMode;
          wrapper.classList.remove('guest-diff-active');
        }
        this.destroyScrolls();
      }
    }
    open(render) {
      if (this.isAvailable?.() === false) return;
      const box = this.wrapper.getBoundingClientRect();
      const style = getComputedStyle(this.wrapper);
      const position = { left: box.left + (parseFloat(style.paddingLeft) || 0),
        right: box.right - (parseFloat(style.paddingRight) || 0),
        top: box.top + window.scrollY + (parseFloat(style.paddingTop) || 0) };
      this.batchSwitch.checked = false;
      this.opened = true;
      this.layout(true);
      render?.();
      const compare = this.wrapper.getBoundingClientRect();
      for (const [edge, distance] of Object.entries({ left: position.left - compare.left,
        right: compare.right - position.right, top: position.top - compare.top - window.scrollY })) {
        this.wrapper.style.setProperty('--guest-diff-padding-' + edge, Math.max(0, distance) + 'px');
      }
      this.slidePanel(true, () => { this.attachScrolls(); this.onResize?.(); });
    }
    close() {
      if (!this.opened || this.closing) return;
      this.closing = true;
      this.beforeClose?.();
      this.slidePanel(false, () => {
        this.closing = false; this.opened = false; this.layout(false); this.onClose?.();
        window.niceScroll?.updateScrollbar?.();
        if (!this.wrapper.hasAttribute('tabindex')) this.wrapper.tabIndex = -1;
        this.wrapper.focus({ preventScroll: true });
      });
    }
    slidePanel(opening, finish) {
      const box = this.wrapper.getBoundingClientRect();
      const fullHeight = this.panel.getBoundingClientRect().bottom - box.top;
      const from = !opening || this.panelAnimation ? box.height : fullHeight;
      this.panelAnimation?.cancel(); this.panelAnimation = undefined;
      this.destroyScrolls();
      if (!this.motion() || typeof this.wrapper.animate !== 'function') {
        this.panel.classList.remove('is-sliding'); finish(); return;
      }
      this.panel.classList.add('is-sliding');
      const animation = this.wrapper.animate([{ height: from + 'px' }, { height: (opening ? box.height : fullHeight) + 'px' }],
        { duration: 220, easing: 'ease-in-out', fill: 'forwards' });
      this.panelAnimation = animation;
      animation.finished.then(() => {
        if (this.panelAnimation !== animation) return;
        this.panelAnimation = undefined; animation.cancel(); this.panel.classList.remove('is-sliding'); finish();
      }, () => {});
    }
    cancelAnimations() {
      this.panelAnimation?.cancel(); this.sideAnimation?.cancel();
      this.panelAnimation = this.sideAnimation = undefined;
      this.panel.classList.remove('is-sliding');
      if (this.sideVisible === false) {
        this.side.hidden = true; this.split.classList.remove('has-reader'); this.clearSide?.();
      }
    }
    destroyScrolls() {
      for (const scroll of this.scrolls.values()) scroll.destroy();
      this.scrolls.clear();
    }
    destroySideScrolls() {
      for (const target of this.sideScrollTargets?.() ?? []) {
        this.scrolls.get(target)?.destroy(); this.scrolls.delete(target);
      }
    }
    attachScrolls() {
      if (this.panel.hidden || this.panelAnimation || typeof NiceScroll !== 'function') return;
      const targets = [this.wrapper, this.list, ...(!this.side.hidden && !this.sideAnimation ? this.sideScrollTargets?.() ?? [] : [])];
      for (const target of targets) {
        let scroll = this.scrolls.get(target);
        if (scroll && !scroll.scrollbar.isConnected) { scroll.destroy(); scroll = undefined; }
        if (!scroll) { scroll = new NiceScroll(target); this.scrolls.set(target, scroll); }
        scroll.updateScrollbar();
      }
    }
    renderSide(visible, render, { clear = () => {}, animate = true } = {}) {
      this.sideVisible = visible;
      this.clearSide = clear;
      const wasOpen = !this.side.hidden;
      const wasAnimating = Boolean(this.sideAnimation);
      const transform = getComputedStyle(this.side).transform;
      this.sideAnimation?.cancel(); this.sideAnimation = undefined;
      this.destroySideScrolls();
      const finishClose = () => {
        this.side.hidden = true; this.split.classList.remove('has-reader'); clear();
        this.attachScrolls(); this.onResize?.();
      };
      if (!visible) {
        if (!wasOpen || !animate || this.panel.hidden || !this.motion() || typeof this.side.animate !== 'function') { finishClose(); return; }
        this.animateSide([{ transform }, { transform: 'translateX(100%)' }], 'ease-in', finishClose);
        return;
      }
      this.side.hidden = false; this.split.classList.add('has-reader'); render();
      if ((!wasOpen || wasAnimating) && animate && !this.panel.hidden && this.motion() && typeof this.side.animate === 'function') {
        this.animateSide([{ transform: wasOpen ? transform : 'translateX(100%)' }, { transform: 'translateX(0)' }], 'ease-out', () => this.attachScrolls());
      }
      this.attachScrolls();
      if (!wasOpen) this.onResize?.();
    }
    animateSide(frames, easing, finish) {
      const animation = this.side.animate(frames, { duration: 220, easing, fill: 'forwards' });
      this.sideAnimation = animation;
      animation.finished.then(() => {
        if (this.sideAnimation !== animation) return;
        this.sideAnimation = undefined; animation.cancel(); finish();
      }, () => {});
    }
    resizeUpper(value) {
      this.upperShare = Math.round(Math.min(70, Math.max(22, value)));
      this.wrapper.style.setProperty('--guest-diff-upper', this.upperShare + 'dvh');
      this.divider.setAttribute('aria-valuenow', String(this.upperShare));
      this.attachScrolls(); this.onResize?.();
    }
    resizeSide(value) {
      this.sideShare = Math.min(55, Math.max(26, value));
      this.split.style.setProperty('--guest-diff-side-share', String(this.sideShare / 100));
      this.sideDivider.setAttribute('aria-valuenow', String(Math.round(this.sideShare)));
      this.attachScrolls(); this.onResize?.();
    }
    bindDivider(node, kind) {
      let drag;
      const side = kind === 'side';
      const { signal } = this.events;
      node.addEventListener('pointerdown', event => {
        if (event.button !== 0 || drag) return;
        const available = side ? this.split.clientWidth - node.offsetWidth : window.innerHeight;
        if (available <= 0) return;
        event.preventDefault(); node.focus(); node.setPointerCapture(event.pointerId); node.classList.add('is-dragging');
        drag = { id: event.pointerId, position: side ? event.clientX : event.clientY, share: side ? this.sideShare : this.upperShare, available };
      }, { signal });
      node.addEventListener('pointermove', event => {
        if (drag?.id !== event.pointerId) return;
        const delta = ((side ? event.clientX : event.clientY) - drag.position) * 100 / drag.available;
        if (side) this.resizeSide(drag.share - delta); else this.resizeUpper(drag.share + delta);
      }, { signal });
      node.addEventListener('lostpointercapture', event => {
        if (drag?.id !== event.pointerId) return;
        drag = undefined; node.classList.remove('is-dragging');
      }, { signal });
      node.addEventListener('keydown', event => {
        const values = side ? { ArrowLeft: this.sideShare + 4, ArrowRight: this.sideShare - 4, Home: 26, End: 55 }
          : { ArrowUp: this.upperShare - 4, ArrowDown: this.upperShare + 4, Home: 22, End: 70 };
        if (!Object.hasOwn(values, event.key)) return;
        event.preventDefault(); if (side) this.resizeSide(values[event.key]); else this.resizeUpper(values[event.key]);
      }, { signal });
    }
    setBatchMode(enabled) {
      this.batchSwitch.checked = enabled;
      this.onBatchModeChange();
    }
    handleBatchTile(event) {
      if (!this.batchMode) return;
      const tile = event.target.closest?.('[data-batch-tile]');
      if (!this.batchTiles.has(tile)) return;
      event.preventDefault();
      event.stopPropagation();
      if (this.batchSwitch.disabled || event.repeat) return;
      const fingerprint = this.batchTiles.get(tile);
      const restoreFocus = event.type === 'keydown' || tile.contains(document.activeElement);
      this.onBatchPin([fingerprint], tile.getAttribute('aria-pressed') !== 'true');
      if (restoreFocus) {
        const current = [...this.batchTiles].find(([node, id]) => !node.hidden && id === fingerprint)?.[0];
        (current ?? this.panel.querySelector('[data-filter][aria-pressed="true"]'))?.focus({ preventScroll: true });
      }
    }
    updateBatch(tiles, fingerprints, pinned, busy) {
      const active = this.batchMode;
      this.batchFingerprints = fingerprints;
      this.batchTiles = new Map();
      this.batchSwitch.disabled = busy;
      this.batchActions.hidden = !active;
      this.batchAll.disabled = busy || pinned.size >= fingerprints.length;
      this.batchClear.disabled = busy || pinned.size === 0;
      for (const { tile, fingerprint } of tiles) {
        tile.toggleAttribute('data-batch-tile', active);
        if (active) {
          this.batchTiles.set(tile, fingerprint);
          tile.setAttribute('role', 'button');
          tile.setAttribute('aria-pressed', String(pinned.has(fingerprint)));
          tile.removeAttribute('aria-haspopup');
        } else {
          tile.removeAttribute('role');
          tile.removeAttribute('aria-pressed');
          tile.setAttribute('aria-haspopup', 'menu');
        }
      }
    }
    updateFilters(total, selected, filter) {
      const counts = { all: total, selected, unselected: total - selected };
      for (const button of this.panel.querySelectorAll('[data-filter]')) {
        button.querySelector('span').textContent = counts[button.dataset.filter];
        button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
      }
    }
    destroy() {
      this.opened = false; this.closing = false;
      this.cancelAnimations(); this.layout(false); this.events.abort(); this.modeObserver.disconnect(); this.panel.remove();
    }
  }

  function createDialog({ title, subtitle = '', panelClass = '', bodyClass = '', bodyHTML = '', footerHTML = '', icon, sourceIcon,
    scroll = false, restoreFocus, onClose }) {
    const dialog = document.createElement('dialog'); dialog.className = 'app-dialog';
    const id = 'guestDiffDialogTitle' + ++dialogId; dialog.setAttribute('aria-labelledby', id);
    dialog.innerHTML = `<section class="app-dialog-panel-medium ${panelClass}">
      <header class="app-modal-header">${icon ? `<span class="app-modal-header-icon" aria-hidden="true">${resolveIcon(icon)}</span>` : ''}${sourceIcon ? `<span class="app-modal-header-icon guest-cleanup-source-icon" data-cleanup-source-icon="${sourceIcon}" aria-hidden="true">${resolveIcon(sourceIcon)}</span>` : ''}
        <div class="app-modal-header-info">
          <h2 class="app-modal-header-title" id="${id}"></h2>
          ${subtitle ? `<p class="app-modal-header-subtitle" id="${id}-subtitle"></p>` : ''}
        </div>
        <button type="button" class="app-modal-header-close" aria-label="關閉">×</button></header>
      <div class="app-dialog-body ${bodyClass}">${bodyHTML}</div>
      <footer class="app-dialog-footer">${footerHTML}<button type="button" class="${footerHTML.trim() ? 'btn-reset' : 'btn-confirm'}" data-guest-dialog-close>關閉</button></footer></section>`;
    dialog.querySelector('h2').textContent = title;
    if (subtitle) {
      dialog.querySelector('.app-modal-header-subtitle').textContent = subtitle;
      dialog.setAttribute('aria-describedby', id + '-subtitle');
    }
    const body = dialog.querySelector('.app-dialog-body');
    let niceScroll;
    const close = () => ModalManager.closeDialog(dialog);
    dialog.querySelector('.app-modal-header-close').onclick = close;
    dialog.querySelector('[data-guest-dialog-close]').onclick = close;
    dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
    dialog.addEventListener('close', () => {
      niceScroll?.destroy(); dialog.remove(); onClose?.(); restoreFocus?.();
    }, { once: true });
    return { dialog, body, close, updateScroll: () => niceScroll?.updateScrollbar(), show() {
      document.body.append(dialog); ModalManager.showDialog(dialog, close);
      if (scroll && typeof NiceScroll === 'function') {
        body.classList.add('guest-diff-dialog-scroll'); niceScroll = new NiceScroll(body);
      }
    } };
  }

  function createPinControls({ pinned, keep, busy, onPin, onKeep }) {
    const footer = document.createElement('footer'); footer.innerHTML = pinMarkup();
    const pin = footer.querySelector('.guest-diff-pin input');
    const keepLabel = footer.querySelector('.guest-diff-keep');
    const keepInput = keepLabel.querySelector('input');
    pin.checked = pinned; pin.disabled = busy;
    keepLabel.hidden = !pinned; keepInput.checked = keep; keepInput.disabled = busy || !pinned;
    pin.onchange = () => onPin(pin.checked);
    keepInput.onchange = () => onKeep(keepInput.checked);
    return footer;
  }
  function confirmAccountArchive({ noun, count, removeCount }, onConfirm) {
    confirmAction({
      message: `將 ${count} 筆${noun}存為此裝置上目前登入帳號的加密副本。訪客原檔：保留 ${count - removeCount} 筆，移除 ${removeCount} 筆。`,
      cancelText: '返回',
      confirmText: removeCount ? '確認歸檔並移除原檔' : '確認歸檔'
    }, onConfirm);
  }

  const cleanupSetting = `<section class="guest-cleanup-setting">
    <h3>資料清理</h3>
    <p>選擇要批次刪除的資料來源。</p>
    <div class="guest-cleanup-targets" role="group" aria-label="批次刪除的資料來源">
      <button type="button" class="btn-reset" data-guest-cleanup="guest"><span data-svgicon="incognito" data-svgsize="20" aria-hidden="true"></span><span>批次刪除訪客原檔…</span></button>
      <button type="button" class="btn-reset" data-guest-cleanup="local"><span data-svgicon="locked-copy" data-svgsize="20" aria-hidden="true"></span><span>批次刪除本機帳號副本…</span></button>
    </div>
  </section>`;

  function bindCleanupSettings(dialog, open) {
    const buttons = dialog.querySelectorAll('[data-setting-category]');
    const panels = dialog.querySelectorAll('[data-setting-panel]');
    const footerAction = dialog.querySelector('[data-setting-footer-action]');
    buttons.forEach(button => {
      button.onclick = () => {
        const category = button.dataset.settingCategory;
        buttons.forEach(control => {
          if (control === button) control.setAttribute('aria-current', 'true');
          else control.removeAttribute('aria-current');
        });
        panels.forEach(panel => { panel.hidden = panel.dataset.settingPanel !== category; });
        const cleanup = category === 'cleanup';
        footerAction.dataset.settingFooterAction = cleanup ? 'close' : 'apply';
        footerAction.textContent = cleanup ? '關閉' : '套用設定 ✓';
      };
    });
    dialog.querySelectorAll('[data-guest-cleanup]').forEach(button => {
      button.onclick = () => open(button.dataset.guestCleanup);
    });
  }

  async function openCleanup({ noun, icon, target, read, remove, refresh, viewOriginals = false, pendingCount = 0 }) {
    const scope = AccountStorage.localScope();
    if (!scope) { showToast('請先登入帳號，以比對訪客原檔與帳號副本。'); return; }
    try {
      await AccountStorage.snapshot();
      if (AccountStorage.localScope() !== scope) throw new Error('登入帳號已變更。');
      const snapshot = read();
      const names = { guest: '訪客原檔', local: '本機帳號副本' };
      const sourceIcon = viewOriginals ? undefined : target === 'guest' ? 'incognito' : 'locked-copy';
      const other = target === 'guest' ? 'local' : 'guest';
      const title = viewOriginals ? `查看訪客${noun}原檔` : `批次刪除${noun} · ${names[target]}`;
      const otherLabel = other === 'guest' ? '訪客' : '本機副本';
      const otherContents = new Set(snapshot[other].map(row => row.content));
      const itemRows = snapshot[target].map(row => ({ ...row, matched: otherContents.has(row.content) }));
      const rows = [...itemRows.filter(row => row.matched), ...itemRows.filter(row => !row.matched)];
      const overview = viewOriginals
        ? `<p class="guest-cleanup-empty">本機帳號${noun}：<strong>${snapshot.local.length}</strong> 筆 · 訪客原檔：<strong>${rows.reduce((total, row) => total + (row.count ?? 1), 0)}</strong> 筆 · 待歸檔：<strong>${pendingCount}</strong> 筆</p>`
        : '';
      if (!rows.length) {
        createDialog({
          title, icon, sourceIcon,
          bodyHTML: overview + '<p class="guest-cleanup-empty">沒有可清理的項目。</p>'
        }).show();
        return;
      }
      const hasTags = rows.some(row => row.tags);
      const modal = createDialog({ title, icon, sourceIcon, panelClass: 'guest-cleanup-dialog',
        subtitle: viewOriginals ? (pendingCount ? '此處顯示所有訪客原檔。待歸檔項目可在比對畫面處理。' : '目前沒有待歸檔的項目。可查看訪客原檔，或勾選後確認刪除。') :
          `請勾選要刪除的${names[target]}。${names[other]}會保留。`,
        bodyClass: 'guest-cleanup-workspace',
        bodyHTML: `<div class="guest-cleanup-main">${overview}<div class="guest-cleanup-filter">
          <div class="guest-cleanup-filter-heading">
            ${hasTags ? '<strong>群組標籤</strong>' : ''}
            <label class="guest-diff-pin-options guest-cleanup-match-option"><input type="checkbox" role="switch" data-select-matched aria-describedby="guestCleanupSelectHint"><span>只選與 <strong class="guest-cleanup-source-chip" data-source="${other}">${otherLabel}</strong> 有對應的項目</span></label>
          </div>
          ${hasTags ? '<div data-cleanup-group role="group" aria-label="篩選群組標籤（可多選）"></div>' : ''}
        </div>
        <div data-cleanup-actions hidden>
          <button type="button" class="btn-reset" data-select-visible aria-describedby="guestCleanupSelectHint">全選目前清單</button>
          <button type="button" class="btn-reset" data-clear-selection>清除全部勾選</button>
          <p class="guest-cleanup-select-hint" id="guestCleanupSelectHint"><span class="card-guest-upload-info-icon" aria-hidden="true">i</span><span>全選會勾選目前清單中可選的項目。開啟比對開關後，只能勾選在「${names[other]}」也有相同內容的項目，其他項目的勾選會清除。刪除對象是「${names[target]}」。${hasTags ? '切換標籤會保留勾選。' : ''}</span></p>
        </div>
        <p data-cleanup-summary aria-live="polite"></p>
        <div class="guest-cleanup-rows"></div></div>
        <div class="guest-cleanup-review-host">
          <aside class="guest-cleanup-review" id="guestCleanupReview" aria-labelledby="guestCleanupReviewTitle" hidden>
            <h3 id="guestCleanupReviewTitle" tabindex="-1">待刪除（0）</h3>
            <p data-cleanup-review-empty>尚未勾選項目。</p>
            <ul data-cleanup-review-list></ul>
          </aside>
          <button type="button" class="guest-cleanup-review-toggle" aria-controls="guestCleanupReview" aria-expanded="false"
            aria-label="展開待刪除清單" title="展開待刪除清單"></button>
        </div>`,
        footerHTML: '<button type="button" data-delete-selected disabled>刪除所選</button>' });
      const q = selector => modal.dialog.querySelector(selector);
      const list = q('.guest-cleanup-rows');
      const summary = q('[data-cleanup-summary]');
      const all = q('[data-select-visible]');
      const matched = q('[data-select-matched]');
      const clear = q('[data-clear-selection]');
      const submit = q('[data-delete-selected]');
      const reviewToggle = q('.guest-cleanup-review-toggle');
      const review = q('.guest-cleanup-review');
      const reviewTitle = q('#guestCleanupReviewTitle');
      const reviewList = q('[data-cleanup-review-list]');
      const renderReview = (chosen, count) => {
        reviewTitle.textContent = `待刪除（${count}）`;
        q('[data-cleanup-review-empty]').hidden = chosen.length > 0;
        reviewList.replaceChildren(...chosen.map((row, index) => {
          const item = document.createElement('li');
          const name = document.createElement('span');
          name.textContent = row.title + (row.count > 1 ? `（${row.count} 筆）` : '');
          const undo = document.createElement('button');
          undo.type = 'button';
          undo.textContent = '取消勾選';
          undo.setAttribute('aria-label', `取消勾選「${row.title}」`);
          undo.onclick = () => {
            row.checkbox.checked = false;
            update();
            const next = reviewList.children[Math.min(index, reviewList.children.length - 1)];
            (next?.querySelector('button') ?? reviewTitle).focus({ preventScroll: true });
          };
          item.append(name, undo);
          return item;
        }));
      };
      let reviewAnimation;
      let reviewOpen = false;
      reviewToggle.onclick = () => {
        reviewOpen = !reviewOpen;
        const opening = reviewOpen;
        const label = opening ? '收合待刪除清單' : '展開待刪除清單';
        reviewToggle.setAttribute('aria-expanded', String(opening));
        reviewToggle.setAttribute('aria-label', label);
        reviewToggle.title = label;
        const transform = !review.hidden && typeof getComputedStyle === 'function'
          ? getComputedStyle(review).transform : 'translateX(-100%)';
        reviewAnimation?.cancel();
        reviewAnimation = undefined;
        if (opening) {
          review.hidden = false;
          modal.dialog.classList.add('is-review-open');
          update();
        }
        const finish = () => {
          if (!opening) {
            review.hidden = true;
            modal.dialog.classList.remove('is-review-open');
          }
          (opening ? reviewTitle : reviewToggle).focus({ preventScroll: true });
        };
        if (typeof review.animate !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches) {
          finish();
          return;
        }
        const animation = review.animate([{ transform }, { transform: opening ? 'translateX(0)' : 'translateX(-100%)' }],
          { duration: 220, easing: opening ? 'ease-out' : 'ease-in', fill: 'forwards' });
        reviewAnimation = animation;
        animation.finished.then(() => {
          if (reviewAnimation !== animation) return;
          reviewAnimation = undefined;
          animation.cancel();
          finish();
        }, () => {});
      };
      modal.dialog.addEventListener('close', () => {
        reviewAnimation?.cancel();
        reviewAnimation = undefined;
      }, { once: true });
      let busy = false;
      let visibleRows = rows;
      const groupBadges = new Map();
      const unclassified = Symbol('uncategorized');
      const selected = () => rows.filter(row => row.checkbox.checked && !row.checkbox.disabled);
      const update = () => {
        const chosen = selected();
        const count = chosen.reduce((total, row) => total + (row.count ?? 1), 0);
        const unmatched = chosen.reduce((total, row) => total + (row.matched ? 0 : row.count ?? 1), 0);
        const visible = new Set(visibleRows);
        const outside = chosen.reduce((total, row) => total + (visible.has(row) ? 0 : row.count ?? 1), 0);
        summary.textContent = rows.length
          ? `已選 ${count} 筆，其中 ${unmatched} 筆未找到相同的${names[other]}。` +
            (outside ? `目前清單以外另有 ${outside} 筆已勾選。` : '')
          : '沒有可清理的項目。';
        if (hasTags) {
          const counts = new Map();
          for (const row of chosen) {
            for (const group of new Set(row.tags?.length ? row.tags : [unclassified])) {
              counts.set(group, (counts.get(group) ?? 0) + (row.count ?? 1));
            }
          }
          for (const [group, badge] of groupBadges) {
            const groupCount = group === null ? count : counts.get(group) ?? 0;
            badge.hidden = groupCount === 0;
            badge.textContent = groupCount ? String(groupCount) : '';
            if (groupCount) badge.setAttribute('aria-label', `已勾選 ${groupCount} 筆`);
          }
        }
        all.disabled = busy || !visibleRows.some(row => !row.checkbox.disabled && !row.checkbox.checked);
        matched.disabled = busy || !rows.length;
        clear.disabled = busy || !count;
        submit.disabled = busy || !count;
        submit.textContent = count ? `刪除所選（${count}）` : '刪除所選';
        if (reviewOpen) renderReview(chosen, count);
        return { chosen, count, unmatched, outside };
      };
      q('[data-cleanup-actions]').hidden = !rows.length;
      list.replaceChildren(...rows.map(row => {
        const label = document.createElement('label');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.setAttribute('role', 'switch');
        checkbox.onchange = update;
        row.checkbox = checkbox;
        const item = document.createElement('span');
        const title = document.createElement('span');
        title.textContent = row.title + (row.count > 1 ? `（${row.count} 筆）` : '');
        item.append(title);
        if (row.tags) {
          const tags = document.createElement('span');
          tags.className = 'bm-card-tags guest-cleanup-tags';
          for (const name of row.tags.length ? row.tags : ['未分類']) {
            const tag = document.createElement('span');
            tag.className = 'bm-tag';
            tag.textContent = name;
            tags.append(tag);
          }
          item.append(tags);
        }
        const state = document.createElement('small');
        state.textContent = row.matched ? `有相同的${names[other]}` : `未找到相同的${names[other]}`;
        label.append(checkbox, item, state);
        row.label = label;
        return label;
      }));
      if (hasTags) {
        const filter = q('[data-cleanup-group]');
        const groups = [...new Set(rows.flatMap(row => row.tags ?? []))].sort((a, b) => a.localeCompare(b, 'zh-Hant'));
        const activeGroups = new Set();
        const groupButtons = new Map();
        const addFilter = (group, text, action) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'btn-reset';
          button.textContent = text;
          button.onclick = action;
          const badge = document.createElement('span');
          badge.className = 'guest-cleanup-count';
          badge.hidden = true;
          button.append(badge);
          groupBadges.set(group, badge);
          filter.append(button);
          return button;
        };
        const applyFilter = () => {
          visibleRows = activeGroups.size === 0 ? rows : rows.filter(row =>
            row.tags?.length ? row.tags.some(tag => activeGroups.has(tag)) : activeGroups.has(unclassified));
          allGroups.setAttribute('aria-pressed', String(activeGroups.size === 0));
          for (const [group, button] of groupButtons) button.setAttribute('aria-pressed', String(activeGroups.has(group)));
          list.replaceChildren(...visibleRows.map(row => row.label));
          q('[data-cleanup-actions]').hidden = !visibleRows.length;
          update();
        };
        const allGroups = addFilter(null, '全部標籤', () => {
          if (!activeGroups.size) return;
          activeGroups.clear();
          applyFilter();
        });
        allGroups.setAttribute('aria-pressed', 'true');
        const addGroup = (value, label) => {
          const button = addFilter(value, label, () => {
            if (!activeGroups.delete(value)) activeGroups.add(value);
            applyFilter();
          });
          button.setAttribute('aria-pressed', 'false');
          groupButtons.set(value, button);
        };
        groups.forEach(group => addGroup(group, group));
        if (rows.some(row => !row.tags?.length)) addGroup(unclassified, '未分類');
      }
      update();
      all.onclick = () => {
        visibleRows.forEach(row => { if (!row.checkbox.disabled) row.checkbox.checked = true; });
        update();
      };
      matched.onchange = () => {
        for (const row of rows) {
          row.checkbox.disabled = matched.checked && !row.matched;
          if (row.checkbox.disabled) row.checkbox.checked = false;
        }
        update();
      };
      clear.onclick = () => { rows.forEach(row => { row.checkbox.checked = false; }); update(); };
      submit.onclick = () => {
        const { chosen, count, unmatched, outside } = update();
        if (!count || busy) return;
        confirmAction({
          message: `確定刪除 ${count} 筆${names[target]}？` +
            (outside ? `其中 ${outside} 筆在目前篩選範圍之外。` : '') +
            (unmatched ? `其中 ${unmatched} 筆未找到相同的${names[other]}，可能是此裝置上的唯一副本。` : '') +
            `${names[other]}與 Google Drive 備份會保留。`,
          cancelText: '返回檢查', confirmText: '確認刪除'
        }, async () => {
          if (busy || !modal.dialog.open) return;
          busy = true;
          update();
          modal.close();
          try {
            await AccountStorage.snapshot();
            if (AccountStorage.localScope() !== scope || read().version !== snapshot.version) {
              throw new Error('本機或訪客資料已變更，請重新選擇。');
            }
            await remove(target, chosen, snapshot, scope);
            await refresh();
            showToast(`已刪除 ${count} 筆${names[target]}。`);
          } catch (error) { showToast('批次刪除未完成：' + error.message); }
        });
      };
      modal.show();
    } catch (error) { showToast('無法開啟批次刪除：' + error.message); }
  }

  function groupCleanupGuests(rows) {
    const unique = new Map();
    for (const row of rows) {
      const previous = unique.get(row.content);
      if (previous) previous.count++;
      else unique.set(row.content, { ...row, count: 1 });
    }
    return [...unique.values()];
  }

  return { createShell, create: options => new Controller(options), createDialog, pinMarkup, createPinControls, confirmAccountArchive, cleanupSetting, bindCleanupSettings, openCleanup, groupCleanupGuests };
})();

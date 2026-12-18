registerPlugin('card', {
  main: true,
  menuOrder: 1,
  label: '卡片',
  menuIcon: 'card',
  icon: 'add',
  mode: 'card',
  order: 5,
  
  favicon: function(canvas, ctx) {
    ctx.beginPath();
    ctx.moveTo(16, 4); ctx.lineTo(28, 15); ctx.lineTo(24, 15);
    ctx.lineTo(24, 27); ctx.lineTo(19, 27); ctx.lineTo(19, 20);
    ctx.lineTo(13, 20); ctx.lineTo(13, 27); ctx.lineTo(8, 27);
    ctx.lineTo(8, 15); ctx.lineTo(4, 15); ctx.closePath();
    ctx.fill();
  },
  open: null,
  render: null,
  storageKeys: ['card_order', 'site_data'],
  loadData(key) {
    return AppStorage.load(this.storageKeys, key) || [];
  },
  saveData(arr, key) {
    AppStorage.save(this.storageKeys, arr, key);
  },
  getDataCount(key) {
    return this.loadData(key).length;
  },
  guestReview: {
    label: '比對本機卡片設定',
    keys: /^(site\.crypto\.settings|card_(show_preview|preview_open)|chat_.+|wsl_.+|cicd_.+|guide_.+_v1)$/,
    groups: ['卡片']
  },
  getGuestCount() {
    return 0;
  },
  load() {
	const subCssList = ['card', 'card-export', 'card-import', 'card-totp', 'card-flipbook', 'guest-upload'];
	const subPlugins = ['card-export', 'card-import', 'card-sort', 'card-totp', 'card-setting', 'card-help', 'card-share'];
	
	// 1. 並行（Parallel）載入所有子插件所需的 CSS 樣式表
	const cssPromise = Promise.all(
	  subCssList.map(name => loadPluginCss(name))
	);

    // 2. 並行（Parallel）下載所有子插件的 JavaScript 腳本
    const pluginsPromise = Promise.all(
      subPlugins.map(async name => {
        if (name === 'card-share') await loadCoreScript('drive-share');
        return loadPluginScript(name);
      })
    );

    // 3. 當所有樣式與腳本皆載入完成後，啟動初始化流程
    return Promise.all([cssPromise, pluginsPromise, loadCoreScript('card-flipbook')]).then(() => {
      
      // 4. 遍歷並自動執行各個子插件的生命週期 load 函式
      subPlugins.forEach(name => {
        const sub = window.plugins[name];
        if (sub && typeof sub.load === 'function') {
          sub.load();
        }
      });

      // 5. 觸發核心內容載入
      this.init(); 
    });
  },
  
  init(){
	var self = this;
    // ── Data Management ───────────────────────────────────────────
    function loadData() {
      // 💡 呼叫通用工具讀取（預設抓第一個 Key: 'site_data'）
      const parsed = self.loadData('site_data');
      
      // 如果有合法資料，直接回傳
      if (parsed.length > 0) return parsed;
      
      // ✨ 沒資料時的特殊防呆：複製預設值、寫入儲存區，並回傳
      const initial = JSON.parse(JSON.stringify(defaultData));
      if (!AccountStorage.isActive() && !AccountStorage.isLocked()) self.saveData(initial, 'site_data');
      return initial;
    }

    function saveData() {
      // 💡 改用引數對齊的通用工具儲存（資料在前，Key 在後）
      self.saveData(data, 'site_data');
      if (typeof initModules === 'function') initModules(data).then(() => {
        if (window.viewMode === 'card') renderGrid(false);
      }).catch(error => console.warn('卡片模組載入失敗', error));
      
      // 原本儲存後會即時觸發工具列更新的機制保持不變
      if (typeof renderToolbar === 'function') renderToolbar();
    }

    var data = loadData();
    const defaultEnvs = [{name:'PIC',color:'#f3c920'},{name:'UAT',color:'#ff8400'},{name:'PROD',color:'#fff143'},{name:'LOCAL',color:'#f8b0ff'}];
    let envs;
    try { envs = JSON.parse(localStorage.getItem('card_environments')); } catch (_) {}
    if (!Array.isArray(envs)) envs = defaultEnvs.map(e=>({...e}));
    function ensureEnv(name) { if(name && !envs.some(e=>e.name===name)) envs.push({name,color:'#60a5fa'}); }
    data.forEach(c=>ensureEnv(c.type));
    function envColor(name) { return envs.find(e=>e.name===name)?.color || '#60a5fa'; }


    function loadOrder() {
      try {
        const arr = self.loadData('card_order');
        
        if (Array.isArray(arr) && arr.length === data.length) return arr;
      } catch (e) { }
      return data.map((_, i) => i + 1);
    }

    var currentOrder = loadOrder();

    function resolveIconSrc(icon) {
      if (!icon) return '';
      if (icon.startsWith('data:')) return icon;
      return 'image/icon/' + icon + '.png';
    }

    // CSS-only icons. Keep data-icon / data-copy-content for existing card handlers.
    function createCardIcon(type, copyContent, iconName = type, size = 16) {
		const wrapper = document.createElement('span');
		wrapper.className = 'copy-wrapper';

		if (type) wrapper.dataset.icon = type;
		if (copyContent) wrapper.dataset.copyContent = copyContent;

		wrapper.innerHTML = resolveIcon(iconName, null, size);

		return wrapper;
	}

    function expiryInfo(date, days) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !Number.isInteger(Number(days)) || Number(days)<1 || Number(days)>36500) return null;
      const start = Date.parse(date+'T00:00:00Z');
      if (!Number.isFinite(start)) return null;
      const now = new Date();
      const today = Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());
      const end = start + Number(days)*86400000;
      const remaining = (end-today)/86400000;
      return {end:new Date(end).toISOString().slice(0,10),remaining,color:remaining>14?'green':remaining>7?'yellow':remaining>3?'orange':remaining>0?'red':'expired', label:remaining<0?'已過期 '+(-remaining)+' 天':remaining===0?'今日到期':'剩餘 '+remaining+' 天'};
    }
    function hasExpirySettings(item) {
      return Boolean(item._passwordChangedAt || item._passwordValidityDays);
    }
    const expiryItems = new WeakMap();
    function updateExpiry(li, item) {
      const info = expiryInfo(item._passwordChangedAt,item._passwordValidityDays);
      if (!info) return;
      li.dataset.expiryState = info.color;
      let mark = li.querySelector('.card-expiry-mark');
      if (info.remaining <= 14) {
        if (!mark) { mark = document.createElement('span'); mark.setAttribute('aria-hidden','true'); li.append(mark); }
        mark.className = 'card-expiry-mark '+info.color;
        mark.textContent = info.remaining<=0?'!':String(info.remaining);
      } else if (mark) mark.remove();
      li.dataset.tooltip='設定日期：'+item._passwordChangedAt+'\n有效天數：'+item._passwordValidityDays+' 天\n到期日期：'+info.end+'\n'+info.label;
    }
    function decorateExpiry(li, item) {
      if (item._passwordExpiryEnabled===false || !expiryInfo(item._passwordChangedAt,item._passwordValidityDays)) return;
      expiryItems.set(li,item);
      li.classList.add('card-expiry-host','has-tooltip');
      updateExpiry(li,item);
      li.addEventListener('mouseenter',()=>li.classList.toggle('to-bottom',li.getBoundingClientRect().top<70));
    }
    const expiryDay = () => new Date().toDateString();
    let lastExpiryDay = expiryDay();
    function checkExpiryDay() {
      const day = expiryDay();
      if (day === lastExpiryDay) return;
      lastExpiryDay = day;
      document.querySelectorAll('.card-expiry-host').forEach(li => {
        const item = expiryItems.get(li);
        if (item) updateExpiry(li,item);
      });
      document.querySelectorAll('.cm-expiry-editor').forEach(editor => editor.dispatchEvent(new Event('expirydaychange')));
    }
    self._expiryTimerCleanup?.();
    
    const onExpiryVisible = () => { if (!document.hidden) checkExpiryDay(); };
    window.addEventListener('focus',checkExpiryDay);
    window.addEventListener('pageshow',checkExpiryDay);
    document.addEventListener('visibilitychange',onExpiryVisible);
    self._expiryTimerCleanup = () => {
      window.removeEventListener('focus',checkExpiryDay);
      window.removeEventListener('pageshow',checkExpiryDay);
      document.removeEventListener('visibilitychange',onExpiryVisible);
    };

    // ── renderGrid ────────────────────────────────────────────────

    const guestCardReceiptKey = 'guest-card-import-receipts';

    function readArray(value) {
      try {
        const parsed = JSON.parse(value);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }

    function cardContent(card) {
      if (card == null || typeof card !== 'object') return JSON.stringify(card);
      const { id, ...content } = card;
      return JSON.stringify(content, (_, value) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
        return Object.fromEntries(Object.keys(value).filter(name => !['_cardShareId', '_cardShareItemId'].includes(name)).sort().map(name => [name, value[name]]));
      });
    }

    async function listGuestCards() {
      if (!AccountStorage.isActive()) return [];
      const saved = new Set(readArray(AccountStorage.getItem('site_data')).map(cardContent));
      const receipts = new Set(readArray(AccountStorage.getItem(guestCardReceiptKey)));
      const candidates = new Map();
      const legacy = new Map();
      const guest = new Map();
      for (const [key, value, source] of AccountStorage.legacyEntries()) {
        if (key !== 'site_data' && key !== 'card_order') continue;
        (key === source ? legacy : guest).set(key, value);
      }
      for (const source of [legacy, guest]) {
        const cards = readArray(source.get('site_data'));
        const order = readArray(source.get('card_order'));
        const positions = new Set([...order, ...cards.map((_, index) => index + 1)]);
        for (const position of positions) {
          if (!Number.isInteger(position) || position < 1 || position > cards.length) continue;
          const card = cards[position - 1];
          if (!Array.isArray(card?.itemlist) || !card.itemlist.every(group =>
            Array.isArray(group?.item) && group.item.every(item => item && typeof item === 'object'))) continue;
          const content = cardContent(card);
          if (!saved.has(content)) candidates.set(content, card);
        }
      }
      const encoder = new TextEncoder();
      const cards = await Promise.all([...candidates].map(async ([content, card]) => {
        const digest = await crypto.subtle.digest('SHA-256', encoder.encode(content));
        return { card, fingerprint: btoa(String.fromCharCode(...new Uint8Array(digest))) };
      }));
      return cards.filter(({ fingerprint }) => !receipts.has(fingerprint));
    }

    function adoptGuestCards(fingerprints) {
      return AccountStorage.updateEntries(async () => {
        const candidates = await listGuestCards();
        const selected = candidates.filter(candidate => fingerprints.has(candidate.fingerprint));
        if (!selected.length || selected.length !== fingerprints.size) return null;
        const cards = readArray(AccountStorage.getItem('site_data'));
        const order = new Set(readArray(AccountStorage.getItem('card_order')).filter(position =>
          Number.isInteger(position) && position >= 1 && position <= cards.length));
        cards.forEach((_, index) => order.add(index + 1));
        const receipts = readArray(AccountStorage.getItem(guestCardReceiptKey));
        const ids = new Set(cards.map(card => card?.id));
        for (const { card, fingerprint } of selected) {
          if (card.id != null && ids.has(card.id)) card.id = crypto.randomUUID();
          ids.add(card.id);
          cards.push(card);
          order.add(cards.length);
          receipts.push(fingerprint);
        }
        return [
          ['site_data', JSON.stringify(cards)],
          ['card_order', JSON.stringify([...order])],
          [guestCardReceiptKey, JSON.stringify(receipts)]
        ];
      }, { deferDriveSync: true });
    }

    function removeGuestOriginals(contents) {
      const existing = new Map(AccountStorage.legacyEntries().map(([, value, source]) => [source, value]));
      const writes = [];
      for (const [key, raw] of existing) {
        if (key !== 'site_data' && key !== 'site-guest:site_data') continue;
        const cards = JSON.parse(raw);
        if (!Array.isArray(cards)) continue;
        const remaining = [];
        const positions = new Map();
        cards.forEach((card, index) => {
          if (contents.has(cardContent(card))) return;
          remaining.push(card);
          positions.set(index + 1, remaining.length);
        });
        if (remaining.length === cards.length) continue;
        const orderKey = key.slice(0, -'site_data'.length) + 'card_order';
        const orderRaw = existing.get(orderKey);
        const order = orderRaw == null ? [] : JSON.parse(orderRaw);
        if (!Array.isArray(order)) throw new Error('訪客卡片順序格式不正確。');
        const remainingOrder = new Set(order.filter(position => positions.has(position)).map(position => positions.get(position)));
        for (const position of positions.values()) remainingOrder.add(position);
        writes.push([key, raw, JSON.stringify(remaining)]);
        if (orderRaw != null) writes.push([orderKey, orderRaw, JSON.stringify([...remainingOrder])]);
      }
      const written = [];
      try {
        for (const [key, before, after] of writes) {
          if (localStorage.getItem(key) !== before) throw new Error('訪客資料已變更。');
          localStorage.setItem(key, after);
          written.push([key, before, after]);
        }
      } catch (error) {
        for (const [key, before, after] of written.reverse()) {
          if (localStorage.getItem(key) === after) localStorage.setItem(key, before);
        }
        throw error;
      }
      return writes.length > 0;
    }

    const guestPinMarkup = GuestDiffPanel.pinMarkup('card-guest');
    const guestShell = GuestDiffPanel.createShell({ mode: 'card', noun: '卡片', prefix: 'card-guest', archive: true, viewOriginals: true,
      sideHTML: `<div class="card-guest-reader" aria-label="未歸檔卡片內容"></div>
        <footer class="card-guest-side-footer">${guestPinMarkup}</footer>` });
    const guestPanel = guestShell.panel;
    const guestUpload = guestPanel.querySelector('.card-guest-upload');
    const guestArchive = guestPanel.querySelector('[data-archive]');
    const guestOriginalCount = guestPanel.querySelector('[data-guest-original-count]');
    guestArchive.addEventListener('click', archiveGuestSelection);
    guestPanel.querySelector('[data-view-originals]').addEventListener('click', () => {
      void this.openGuestCleanup('guest', { viewOriginals: true });
    });
    const guestFilters = guestPanel.querySelectorAll('[data-filter]');
    let guestFilter = 'all';
    const focusGuestFilter = () => guestPanel.querySelector('[aria-pressed="true"][data-filter]')?.focus();
    const guestGrid = guestPanel.querySelector('.card-guest-grid');
    const guestList = guestGrid.parentElement;
    guestList.style.overscrollBehaviorY = 'contain';
    const guestEmpty = guestPanel.querySelector('.card-guest-empty');
    const guestReader = guestPanel.querySelector('.card-guest-reader');
    const guestSide = guestReader.parentElement;
    const guestSidePin = guestSide.querySelector('.card-guest-pin input');
    const guestSideKeep = guestSide.querySelector('.card-guest-keep');
    const guestSelection = new Set();
    const removeGuestOriginal = new Set();
    let guestPreviewRequest = 0;
    let guestPreviewKey = '';
    let guestCards = [];
    const diff = GuestDiffPanel.create({ ...guestShell, mode: 'card', compareClass: 'card-guest-compare',
      onResize: () => scheduleCardResize(),
      onBatchModeChange() {
        if (diff.batchMode) {
          removeContextMenu();
          if (viewedGuest !== null) {
            setGuestSideReader(null);
            return;
          }
        }
        updateGuestSelection();
      },
      onBatchPin: setGuestPins,
      beforeClose: () => { cancelAnimationFrame(quicksandFrame); cancelAnimationFrame(guestQuicksandFrame); },
      onClose: () => setGuestCompareLayout(document.getElementById('app-content'), false)
    });
    function destroyCompareScrolls() { diff.destroyScrolls(); }
    function attachCompareScrolls(wrapper, comparing) { if (comparing) diff.attachScrolls(); }
    this.guestReview.open = async () => {
      if (window.viewMode !== 'card') return false;
      if (diff.opened) {
        closeGuestReview();
        return true;
      }
      await refreshGuestCards();
      if (window.viewMode !== 'card') return false;
      if (!guestCards.length) {
        await this.openGuestCleanup('guest', { viewOriginals: true });
        return true;
      }
      const wrapper = document.getElementById('app-content');
      diff.open(() => { setGuestCompareLayout(wrapper, true); renderGuestGrid(); });
      return true;
    };

    function setGuestCompareLayout(wrapper, comparing) {
      diff.layout(comparing);
      wrapper.style.overscrollBehaviorY = comparing ? 'contain' : '';
      const cards = wrapper.querySelectorAll(':scope > .list-container');
      cancelAnimationFrame(quicksandFrame);
      cancelAnimationFrame(guestQuicksandFrame);
      wrapper.style.height = '';
      if (!comparing) guestGrid.style.height = '';
      for (const card of cards) {
        card.style.position = '';
        card.style.top = '';
        card.style.left = '';
      }
    }

    function closeGuestReview() { diff.close(); }
    let guestTiles = [];
    let viewedGuest = null;
    let viewedGroup = -1;
    let viewedItem = -1;
    let selectSideGroup;
    let archivingGuestCards = false;
    this.getGuestCount = () => guestCards.length;

    function setGuestPin(fingerprint, pinned) {
      setGuestPins([fingerprint], pinned);
    }

    function setGuestPins(fingerprints, pinned) {
      if (archivingGuestCards) return;
      const available = new Set(guestCards.map(entry => entry.fingerprint));
      for (const fingerprint of fingerprints) {
        if (!available.has(fingerprint)) continue;
        if (pinned) guestSelection.add(fingerprint);
        else {
          guestSelection.delete(fingerprint);
          removeGuestOriginal.delete(fingerprint);
        }
      }
      updateGuestSelection();
    }

    function updateGuestKeep(control, fingerprint) {
      const input = control.querySelector('input');
      control.hidden = !guestSelection.has(fingerprint);
      input.checked = !removeGuestOriginal.has(fingerprint);
      input.disabled = control.hidden || archivingGuestCards;
    }

    function setGuestKeep(fingerprint, keep) {
      if (!guestSelection.has(fingerprint) || archivingGuestCards) return;
      if (keep) removeGuestOriginal.delete(fingerprint);
      else removeGuestOriginal.add(fingerprint);
      updateGuestKeep(guestSideKeep, viewedGuest);
    }

    function updateGuestSelection() {
      guestArchive.hidden = guestUpload.hidden = guestSelection.size === 0;
      guestArchive.textContent = '歸檔為帳號副本（' + guestSelection.size + '）';
      guestArchive.disabled = archivingGuestCards;
      guestUpload.textContent = '上傳至雲端（' + guestSelection.size + '）';
      guestUpload.disabled = archivingGuestCards;
      diff.updateFilters(guestCards.length, guestSelection.size, guestFilter);
      let visibleCount = 0;
      for (const { tile, fingerprint } of guestTiles) {
        const selected = guestSelection.has(fingerprint);
        tile.classList.toggle('is-selected', selected);
        tile.hidden = guestFilter === 'selected' && !selected ||
          guestFilter === 'unselected' && selected;
        if (!tile.hidden) visibleCount++;
      }
      diff.updateBatch(guestTiles, guestCards.map(entry => entry.fingerprint), guestSelection, archivingGuestCards);
      guestEmpty.hidden = visibleCount > 0;
      if (diff.opened) scheduleCardResize();
      const guestCompareScroll = diff.listScroll;
      if (guestCompareScroll) {
        // Clear the old thumb offset so it cannot extend the filtered list.
        guestCompareScroll.scrollbar.style.top = '0';
        guestCompareScroll.updateScrollbar();
      }
      const previous = viewedGuest;
      if (!guestTiles.some(entry => entry.fingerprint === viewedGuest && !entry.tile.hidden)) {
        viewedGuest = null;
      }
      if (previous !== viewedGuest) {
        viewedGroup = -1;
        viewedItem = -1;
        const restoreFocus = guestSide.contains(document.activeElement);
        renderGuestReader();
        if (restoreFocus) focusGuestFilter();
      }
      guestSidePin.checked = guestSelection.has(viewedGuest);
      guestSidePin.disabled = archivingGuestCards || viewedGuest === null;
      updateGuestKeep(guestSideKeep, viewedGuest);
      for (const { tile, fingerprint } of guestTiles) {
        const current = fingerprint === viewedGuest;
        tile.classList.toggle('is-viewing', current);
        highlightGuestTargets(getGuestTargets(tile), current ? viewedGroup : -2, viewedItem);
        if (current) tile.setAttribute('aria-current', 'true');
        else tile.removeAttribute('aria-current');
      }
      window.niceScroll?.updateScrollbar?.();
    }

    for (const button of guestFilters) {
      button.addEventListener('click', () => {
        guestFilter = button.dataset.filter;
        updateGuestSelection();
      });
    }
    guestSidePin.addEventListener('change', () => setGuestPin(viewedGuest, guestSidePin.checked));
    guestSideKeep.querySelector('input').addEventListener('change', event => {
      setGuestKeep(viewedGuest, event.target.checked);
    });
    guestUpload.addEventListener('click', async () => {
      const drive = window.plugins['google-drive'];
      if (typeof drive?.uploadGuestCards !== 'function') {
        showToast('訪客卡片上傳功能尚未載入。');
        return;
      }
      const entries = guestCards.filter(entry => guestSelection.has(entry.fingerprint));
      if (!entries.length || archivingGuestCards) return;
      await drive.uploadGuestCards(entries.map(entry => entry.card), 'card', async indexes => {
        const fingerprints = new Set(indexes.map(index => entries[index].fingerprint));
        if (!await adoptGuestCards(fingerprints)) {
          throw new Error('未歸檔清單已變更，請確認釘選項目。');
        }
        reloadArchivedCards();
      });
    });

    function archiveGuestSelection() {
      if (archivingGuestCards || !guestSelection.size || window.viewMode !== 'card') return;
      const selected = new Set(guestSelection);
      const removing = guestCards.filter(entry =>
        selected.has(entry.fingerprint) && removeGuestOriginal.has(entry.fingerprint));
      const originals = new Set(removing.map(({ card }) => cardContent(card)));
      GuestDiffPanel.confirmAccountArchive({ noun: '卡片', count: selected.size, removeCount: removing.length },
        () => void commitGuestArchive(selected, originals));
    }

    function reloadArchivedCards() {
      data = loadData();
      currentOrder = loadOrder();
      void initModules(data).then(() => {
        if (window.viewMode === 'card') renderGrid(false);
      }).catch(error => console.warn('卡片模組載入失敗', error));
      renderToolbar();
      if (window.viewMode === 'card') renderGrid();
    }

    async function commitGuestArchive(selected, originals) {
      if (archivingGuestCards || window.viewMode !== 'card') return false;
      archivingGuestCards = true;
      updateGuestSelection();
      try {
        if (await adoptGuestCards(selected)) {
          guestSelection.clear();
          removeGuestOriginal.clear();
          let cleanupError;
          if (originals.size) {
            try {
              removeGuestOriginals(originals);
            } catch (error) {
              cleanupError = error;
            }
          }
          reloadArchivedCards();
          showToast(cleanupError ? '卡片已歸檔，訪客原檔清理未完成：' + cleanupError.message :
            '已歸檔 ' + selected.size + ' 張卡片。');
          return true;
        } else {
          void refreshGuestCards();
          showToast('未歸檔清單已變更，請確認釘選項目。');
        }
      } catch (error) {
        showToast('卡片歸檔未完成：' + error.message);
      } finally {
        archivingGuestCards = false;
        updateGuestSelection();
      }
    }

    this.openGuestCleanup = (target, { viewOriginals = false } = {}) => {
      function read() {
        const raw = AccountStorage.getItem('site_data');
        const order = AccountStorage.getItem('card_order');
        const sources = AccountStorage.legacyEntries().filter(([key]) => key === 'site_data' || key === 'card_order')
          .sort((a, b) => a[2].localeCompare(b[2]));
        const rows = cards => cards.flatMap((card, index) => card && typeof card === 'object' && !Array.isArray(card)
          ? [{ index, title: card.title || '未命名卡片', content: cardContent(card) }] : []);
        return {
          version: JSON.stringify([raw, order, sources]), raw, order,
          local: rows(readArray(raw)),
          guest: GuestDiffPanel.groupCleanupGuests(sources.flatMap(([key, value]) => key === 'site_data' ? rows(readArray(value)) : []))
        };
      }
      return GuestDiffPanel.openCleanup({
        noun: '卡片', icon: 'card', target, read, viewOriginals, pendingCount: guestCards.length,
        async remove(target, chosen, snapshot, scope) {
          if (target === 'guest') {
            removeGuestOriginals(new Set(chosen.map(row => row.content)));
            return;
          }
          await AccountStorage.updateEntries(() => {
            if (AccountStorage.localScope() !== scope || read().version !== snapshot.version) {
              throw new Error('本機或訪客資料已變更，請重新選擇。');
            }
            const deleting = new Set(chosen.map(row => row.index));
            const remaining = [];
            const positions = new Map();
            readArray(snapshot.raw).forEach((card, index) => {
              if (deleting.has(index)) return;
              remaining.push(card);
              positions.set(index + 1, remaining.length);
            });
            const order = new Set(readArray(snapshot.order).map(index => positions.get(index)).filter(Boolean));
            for (const position of positions.values()) order.add(position);
            return [['site_data', JSON.stringify(remaining)], ['card_order', JSON.stringify([...order])]];
          }, { deferDriveSync: true });
        },
        async refresh() { reloadArchivedCards(); await refreshGuestCards(); }
      });
    };

    function renderGuestCard({ card, fingerprint }) {
      const tile = renderCard({ ...card, icon: typeof card.icon === 'string' ? card.icon : '' }, true);
      tile.classList.add('card-guest-tile');
      tile.style.alignSelf = 'start';
      tile.style.height = 'auto';
      tile.tabIndex = 0;
      tile.setAttribute('aria-label', card.title || '未命名卡片');
      tile.setAttribute('aria-haspopup', 'menu');
      const togglePreview = () => {
        setGuestSideReader(viewedGuest === fingerprint ? null : fingerprint);
      };
      bindGuestTargets(getGuestTargets(tile), card, (group, item = -1) => {
        if (viewedGuest === fingerprint && viewedGroup === group && viewedItem === item) {
          setGuestSideReader(null);
          return;
        }
        setGuestSideReader(fingerprint);
        selectSideGroup?.(group, item);
      });
      tile.addEventListener('click', togglePreview);
      tile.addEventListener('keydown', event => {
        if (event.target === tile && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          togglePreview();
        }
      });
      bindContextMenu(tile, (x, y) => {
        showGuestContextMenu(x, y, card, fingerprint, tile);
      });
      return { tile, fingerprint };
    }

    function setGuestSideReader(fingerprint) {
      if (viewedGuest === fingerprint) return;
      viewedGuest = fingerprint;
      viewedGroup = -1;
      viewedItem = -1;
      renderGuestReader();
      updateGuestSelection();
    }

    function deleteGuestCard(card, fingerprint, tile) {
      const canDelete = () => !archivingGuestCards && window.viewMode === 'card' &&
        guestCards.some(entry => entry.fingerprint === fingerprint);
      if (!canDelete()) return;
      tile.focus();
      const title = card.title || '未命名卡片';
      confirmAction({ message: '確定要刪除訪客原檔「' + title + '」？', confirmText: '刪除' }, async () => {
        if (!canDelete()) return;
        try {
          const removed = removeGuestOriginals(new Set([cardContent(card)]));
          await refreshGuestCards();
          if (!guestPanel.hidden) focusGuestFilter();
          showToast(removed ? '已刪除訪客原檔。' : '訪客原檔已變更，請重新確認。');
        } catch (error) {
          tile.focus();
          showToast('無法刪除訪客原檔：' + error.message);
        }
      });
    }

    function showGuestContextMenu(x, y, card, fingerprint, tile) {
      removeContextMenu();
      const menu = document.createElement('div');
      menu.className = 'card-ctx-menu card-guest-menu';
      menu.setAttribute('role', 'menu');
      const actions = [
        ['釘選', () => {
          setGuestPin(fingerprint, !guestSelection.has(fingerprint));
        }, () => guestSelection.has(fingerprint)],
        ['詳細查看', () => openGuestDialog(card, fingerprint)],
        ['刪除訪客原檔', () => void deleteGuestCard(card, fingerprint, tile), null, archivingGuestCards]
      ];
      const archive = document.createElement('button');
      archive.type = 'button';
      archive.setAttribute('role', 'menuitem');
      const updateArchive = () => {
        archive.textContent = '歸檔為帳號副本（' + guestSelection.size + '）';
        archive.hidden = guestSelection.size === 0;
        archive.disabled = archivingGuestCards;
      };
      archive.addEventListener('click', event => {
        event.stopPropagation();
        removeContextMenu();
        tile.focus();
        void archiveGuestSelection();
      });
      for (const [label, action, checked, disabled] of actions) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.setAttribute('role', checked ? 'menuitemcheckbox' : 'menuitem');
        if (checked) {
          button.setAttribute('aria-checked', String(checked()));
        }
        button.disabled = checked ? archivingGuestCards : Boolean(disabled);
        button.addEventListener('click', event => {
          event.stopPropagation();
          if (!checked) removeContextMenu();
          action();
          if (checked) button.setAttribute('aria-checked', String(checked()));
          updateArchive();
          if (tile.hidden) {
            removeContextMenu();
            focusGuestFilter();
          }
        });
        menu.append(button);
      }
      updateArchive();
      menu.append(archive);
      menu.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          removeContextMenu();
          tile.focus();
        } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          event.preventDefault();
          const buttons = [...menu.querySelectorAll('button:not(:disabled):not([hidden])')];
          const index = buttons.indexOf(document.activeElement);
          buttons[(index + (event.key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length].focus();
        }
      });
      mountCardContextMenu(menu, x, y);
      menu.firstElementChild.focus();
    }

    function openGuestDialog(card, fingerprint) {
      const detail = GuestDiffPanel.createDialog({ title: card.title || '未命名卡片',
        panelClass: 'card-guest-dialog', bodyClass: 'card-guest-dialog-body',
        bodyHTML: '<div class="card-guest-dialog-preview"></div><div class="card-guest-reader"></div>',
        footerHTML: guestPinMarkup,
        restoreFocus: () => {
          const tile = guestTiles.find(entry => entry.fingerprint === fingerprint)?.tile;
          if (tile && !tile.hidden) tile.focus(); else focusGuestFilter();
        }
      });
      const dialog = detail.dialog;
      const pin = dialog.querySelector('.card-guest-pin input');
      const keep = dialog.querySelector('.card-guest-keep');
      updateGuestKeep(keep, fingerprint);
      keep.querySelector('input').addEventListener('change', event => {
        setGuestKeep(fingerprint, event.target.checked);
        updateGuestKeep(keep, fingerprint);
      });
      pin.checked = guestSelection.has(fingerprint);
      pin.disabled = archivingGuestCards;
      pin.addEventListener('change', () => {
        setGuestPin(fingerprint, pin.checked);
        pin.checked = guestSelection.has(fingerprint);
        updateGuestKeep(keep, fingerprint);
      });
      const preview = renderCard({ ...card, icon: typeof card.icon === 'string' ? card.icon : '' }, true);
      dialog.querySelector('.card-guest-dialog-preview').append(preview);
      const basic = preview.querySelector('.list-icon');
      const headerIcon = basic.querySelector('.icon-pic').cloneNode(true);
      headerIcon.classList.add('card-guest-header-icon');
      headerIcon.setAttribute('aria-hidden', 'true');
      dialog.querySelector('h2').before(headerIcon);
      const groupTargets = getGuestTargets(preview);
      const isViewed = viewedGuest === fingerprint;
      const selectGroup = fillGuestReader(dialog.querySelector('.card-guest-reader'), card,
        isViewed ? viewedGroup : -1,
        (index, itemIndex) => highlightGuestTargets(groupTargets, index, itemIndex),
        (index, itemIndex) => findGuestTargetItem(groupTargets, index, itemIndex),
        isViewed ? viewedItem : -1);
      bindGuestTargets(groupTargets, card, selectGroup);
      detail.show();
    }

    function getGuestTargets(preview) {
      return [preview.querySelector('.list-icon'), ...preview.querySelectorAll('[data-preview-group]')];
    }

    function findGuestTargetItem(targets, group, item) {
      return targets[group + 1]?.querySelector(`[data-preview-item="${item}"]`);
    }

    function highlightGuestTargets(targets, group, item) {
      targets.forEach((target, position) => {
        const active = position === group + 1;
        target.classList.toggle('is-current-group', active);
        if (position === 0) target.setAttribute('aria-pressed', String(active));
        target.querySelectorAll('[data-preview-item]').forEach(node => {
          node.setAttribute('aria-pressed', String(active && Number(node.dataset.previewItem) === item));
        });
      });
    }

    function bindGuestTargets(groupTargets, card, selectGroup) {
      groupTargets.forEach((target, position) => {
        target.tabIndex = 0;
        target.setAttribute('role', position === 0 ? 'button' : 'group');
        target.setAttribute('aria-label', position === 0
          ? '卡片基本資料' : card.itemlist[position - 1].name || '未命名群組');
        bindGuestSelection(target, () => selectGroup(position - 1));
        target.querySelectorAll('[data-preview-item]').forEach(item => {
          const itemIndex = Number(item.dataset.previewItem);
          const kind = item.firstElementChild.dataset.icon;
          item.tabIndex = 0;
          item.setAttribute('role', 'button');
          item.setAttribute('aria-label', guestFieldLabels[kind] || kind);
          bindGuestSelection(item, () => selectGroup(position - 1, itemIndex));
        });
      });
    }

    function renderGuestReader(animateClose = true) {
      const card = guestCards.find(entry => entry.fingerprint === viewedGuest)?.card;
      diff.renderSide(Boolean(card), () => {
        const tile = guestTiles.find(entry => entry.fingerprint === viewedGuest).tile;
        const targets = getGuestTargets(tile);
        selectSideGroup = fillGuestReader(guestReader, card, viewedGroup, (group, item) => {
          viewedGroup = group;
          viewedItem = item;
          highlightGuestTargets(targets, group, item);
        }, (group, item) => findGuestTargetItem(targets, group, item), viewedItem);
      }, { animate: animateClose, clear: () => { selectSideGroup = undefined; guestReader.replaceChildren(); } });
    }

    const guestFieldLabels = {
      link: '網址', user: '帳號', key: '金鑰', db: '資料庫', ssh: 'SSH',
      guide: '操作指南', modal: '模組'
    };

    function bindGuestSelection(target, select) {
      target.addEventListener('click', event => {
        event.stopPropagation();
        select();
      });
      target.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        event.stopPropagation();
        select();
      });
    }

    function fillGuestReader(reader, card, group, onGroupChange, findPreviewItem, initialItem = -1) {
      const sidebar = document.createElement('nav');
      sidebar.className = 'card-guest-groups';
      sidebar.setAttribute('aria-label', '卡片內容分組');
      const content = document.createElement('div');
      content.className = 'card-guest-preview';
      if (reader === guestReader) {
        sidebar.style.overscrollBehaviorY = 'contain';
        content.style.overscrollBehaviorY = 'contain';
      }
      const heading = document.createElement('h4');
      const fields = document.createElement('dl');
      content.append(heading, fields);
      reader.replaceChildren(sidebar, content);

      const groups = ['卡片基本資料', ...card.itemlist.map(group => group.name || '未命名群組')];
      let currentGroup;
      const buttons = groups.map((name, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = name;
        button.addEventListener('click', () => showGroup(index - 1));
        return button;
      });
      sidebar.append(...buttons);

      function showGroup(index, itemIndex = -1) {
        if (index !== currentGroup) {
          renderGroup(index);
          currentGroup = index;
        }
        for (const row of fields.querySelectorAll('[data-guest-item]')) {
          row.setAttribute('aria-pressed', String(Number(row.dataset.guestItem) === itemIndex));
        }
        onGroupChange?.(index, itemIndex);
      }

      function renderGroup(index) {
        buttons.forEach((button, position) => button.setAttribute('aria-current', String(position === index + 1)));
        heading.textContent = index < 0 ? groups[0] : '項目：' + groups[index + 1];
        fields.replaceChildren();
        const entries = index < 0
          ? [['名稱', card.title || '未命名卡片'], ['類型', card.type]]
          : card.itemlist[index].item.flatMap((item, itemIndex) => item._hidden ? [] :
            Object.entries(item).map(([key, value]) => [key, value, itemIndex]));
        for (const [key, value, itemIndex] of entries) {
          if (key === 'totp' || key === 'recovery' || key.startsWith('_') || value == null || value === '') continue;
          const field = document.createElement('div');
          const name = document.createElement('dt');
          name.textContent = Object.hasOwn(guestFieldLabels, key) ? guestFieldLabels[key] : key;
          const description = document.createElement('dd');
          description.textContent = typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
          field.append(name, description);
          if (itemIndex !== undefined && findPreviewItem?.(index, itemIndex) &&
              Object.hasOwn(guestFieldLabels, key)) {
            field.dataset.guestItem = itemIndex;
            field.tabIndex = 0;
            field.setAttribute('role', 'button');
            bindGuestSelection(field, () => showGroup(index, itemIndex));
          }
          fields.append(field);
        }
      }
      showGroup(group, initialItem);
      return showGroup;
    }

    function renderGuestGrid() {
      guestPanel.hidden = !diff.opened || guestCards.length === 0;
      if (guestPanel.hidden) return;
      guestTiles = guestCards.map(renderGuestCard);
      guestGrid.replaceChildren(...guestTiles.map(({ tile }) => tile));
      updateGuestSelection();
      if (viewedGuest !== null) renderGuestReader();
    }

    async function refreshGuestCards() {
      const request = ++guestPreviewRequest;
      try {
        const cards = await listGuestCards();
        if (request !== guestPreviewRequest || window.viewMode !== 'card') return;
        guestOriginalCount.textContent = `（${AccountStorage.guestItemCount('card')}）`;
        const key = cards.map(({ fingerprint }) => fingerprint).join(',');
        if (key === guestPreviewKey) return;
        guestPreviewKey = key;
        const countChanged = guestCards.length !== cards.length;
        guestCards = cards;
        const fingerprints = new Set(cards.map(({ fingerprint }) => fingerprint));
        for (const selected of guestSelection) {
          if (!fingerprints.has(selected)) {
            guestSelection.delete(selected);
            removeGuestOriginal.delete(selected);
          }
        }
        if (!cards.length) guestFilter = 'all';
        if (countChanged) renderToolbar();
        if (diff.opened) {
          diff.opened = cards.length > 0;
          renderGrid(false);
        }
      } catch (error) {
        console.warn('無法讀取本機未歸檔卡片', error);
      }
    }

    window.addEventListener('site-data-saved', () => {
      if (window.viewMode === 'card') void refreshGuestCards();
    });

    function updateShareTiles(reflow = true) {
      if (window.viewMode !== 'card') return;
      const wrapper = document.getElementById('app-content');
      const share = window.plugins['card-share'];
      if (!wrapper || !share) return;
      const hadReceived = wrapper.querySelector(':scope > .card-received-main');
      const owned = wrapper.querySelectorAll(':scope > [data-owned-card-index]');
      let totpReset = false;
      function resetTotp() {
        if (totpReset) return;
        totpReset = true;
        window.totpBeforeRender?.();
        for (const tile of owned) {
          tile.querySelectorAll(':scope > .list-totp').forEach(node => node.remove());
          const card = data[Number(tile.dataset.ownedCardIndex) - 1];
          if (card) window.totpRenderCard?.(tile, card);
        }
      }
      if (reflow && hadReceived) resetTotp();
      const hasReceived = share.renderReceivedCards(wrapper, (card, live) => {
        const tile = renderCard(card, !live, true);
        if (live && window.totpRenderCard) {
          if (reflow) resetTotp();
          window.totpRenderCard(tile, card);
        }
        return tile;
      }, showReceivedContextMenu, saveReceivedCopy);
      const empty = wrapper.querySelector('.card-empty');
      if (empty) empty.hidden = hasReceived;
      for (const tile of owned) {
        share.markSentCard(tile, data[Number(tile.dataset.ownedCardIndex) - 1]);
      }
      if (totpReset) window.totpAfterRender?.();
      if (reflow && (hadReceived || hasReceived)) resizeQuicksand('#app-content', '#app-content', true);
    }

    window.addEventListener('card_share_registry_v1:received', updateShareTiles);
    window.addEventListener('card_share_registry_v1:sent', updateShareTiles);
    window.addEventListener('site-data-saved', updateShareTiles);
    window.addEventListener('site-account-ready', updateShareTiles);

    window.addEventListener('storage', event => {
      if (window.viewMode === 'card' && (event.key === null ||
          /^(site-guest:)?(site_data|card_order)$/.test(event.key))) void refreshGuestCards();
    });

    function renderGrid(refreshGuests = true) {
      if (typeof window.totpBeforeRender === 'function') window.totpBeforeRender();

      const wrapper = document.getElementById("app-content");
      if (window.viewMode === 'card') {
        if (!guestPanel.isConnected) wrapper.after(guestPanel);
        if (refreshGuests) void refreshGuestCards();
      }
      const comparing = window.viewMode === 'card' && diff.opened && guestCards.length > 0;
      setGuestCompareLayout(wrapper, comparing);
      destroyCompareScrolls();
      wrapper.innerHTML = "";

      if (data.length === 0) {
        if (window.viewMode === 'card') renderGuestGrid();
        var emptyDiv = document.createElement('div');
        emptyDiv.className = 'card-empty';
        emptyDiv.innerHTML = `<div class="card-empty-icon">${resolveIcon("card", '#38bdf8', 64)}</div><div>尚無卡片</div><div style="font-size:12px;margin-top:4px">點擊工具列 <kbd style="background:var(--surface);border:1px solid var(--border);border-bottom-width:3px;border-radius:4px;padding:1px 6px;font-size:11px;color:var(--text)">+</kbd> 按鈕新增</div><div style="font-size:12px;margin-top:6px;color:var(--text-dim)">或拖曳 JSON 檔至畫面快速匯入</div>`;
        wrapper.appendChild(emptyDiv);
        updateShareTiles(false);
        window.totpAfterRender?.();
        attachCompareScrolls(wrapper, comparing);
        resizeQuicksand("#app-content", "#app-content");
        return;
      }

      currentOrder.forEach(oneBasedIdx => {
        const block = data[oneBasedIdx - 1];
        const container = renderCard(block);
        container.dataset.ownedCardIndex = oneBasedIdx;
        if (typeof window.totpRenderCard === 'function') window.totpRenderCard(container, block);

        bindContextMenu(container, (x, y) => {
          if (typeof window.showCardContextMenu === 'function') {
            window.showCardContextMenu(x, y, oneBasedIdx);
          }
        });

        wrapper.appendChild(container);
      });

      updateShareTiles(false);
      if (window.viewMode === 'card') renderGuestGrid();
      window.totpAfterRender?.();
      attachCompareScrolls(wrapper, comparing);
      resizeQuicksand("#app-content", "#app-content");
    }

    // ── resizeQuicksand ───────────────────────────────────────────
    function renderCard(block, preview = false, received = false) {
      const container = document.createElement("div");
      container.className = "list-container";

      const main = document.createElement("div");
      main.className = "list-main";

      const left = document.createElement("div");
      left.className = "list-icon";
      var iconSrc = resolveIconSrc(block.icon);
      var iconDiv;
      if (iconSrc) {
        iconDiv = document.createElement("img");
        iconDiv.className = "icon-pic";
        iconDiv.src = iconSrc;
        iconDiv.alt = block.title;
        iconDiv.onerror = function () {
          var placeholder = document.createElement("div");
          placeholder.className = "icon-pic card-icon-placeholder";
          placeholder.innerHTML = resolveIcon('card', '#808080', 32);
          this.replaceWith(placeholder);
        };
      } else {
        iconDiv = document.createElement("div");
        iconDiv.className = "icon-pic card-icon-placeholder";
        iconDiv.innerHTML = resolveIcon('card', '#808080', 32);
      }
      const titleDiv = document.createElement("div");
      titleDiv.className = "icon-title";
      titleDiv.textContent = preview ? block.title || '未命名卡片' : block.title;
      const typeDiv = document.createElement("div");
      typeDiv.dataset.type = block.type;
      typeDiv.textContent = block.type;
      typeDiv.style.setProperty("--cm-env-color", SiteColorPicker.cssColor(envColor(block.type)));

      left.appendChild(iconDiv);
      left.appendChild(titleDiv);
      if (block.type || !received) left.appendChild(typeDiv);

      const right = document.createElement("div");
      right.className = "list-content";

      block.itemlist.forEach((itemGroup, groupIndex) => {
        const ul = document.createElement("ul");
        ul.dataset.area = itemGroup.name;
        if (preview) ul.dataset.previewGroup = groupIndex;
        ul.classList.add("item-group");

        itemGroup.item.forEach((it, itemIndex) => {
          if (it._hidden && !it.recovery) return;
          const skipItem = typeof window.totpSkipItem === 'function' && window.totpSkipItem(it);
          if (skipItem || (preview && it.totp)) return;
          const li = document.createElement("li");
          if (preview) {
            const guide = it.guide || (it.modal === 'wsl' || it.modal === 'cicd' ? it.modal : '');
            const kind = guide ? 'guide' : it.modal ? 'modal' :
              ['link', 'user', 'key', 'db', 'ssh', 'recovery'].find(key => it[key] || (key === 'key' && Object.hasOwn(it, 'key') && hasExpirySettings(it)));
            if (kind) {
              li.dataset.previewItem = itemIndex;
              li.appendChild(createCardIcon(kind, null, guide || it.modal || (kind === 'recovery' ? 'bookLock' : kind)));
              if(kind==='key') decorateExpiry(li,it);
              ul.appendChild(li);
            }
            return;
          }


          if (it.recovery && !received) {
            li.classList.add('card-recovery-entry');
            const trigger = document.createElement('button');
            trigger.type = 'button'; trigger.title = '查看備援碼';
            trigger.setAttribute('aria-label', trigger.title);
            trigger.innerHTML = resolveIcon('bookLock');
            trigger.onclick = e => {
              e.stopPropagation();
              if (!window.SiteFlipbook) return showToast('書本元件載入失敗');
              const entries = SiteFlipbook.parse(it.recovery);
              const wasActive = AccountStorage.isActive();
              SiteFlipbook.open({title: block.title + ' · ' + itemGroup.name, entries, onChange: async next => {
                if (wasActive !== AccountStorage.isActive() || !data.includes(block) || !block.itemlist[groupIndex]?.item.includes(it)) throw Error('卡片已變更，請重新開啟');
                const before = it.recovery;
                const write = () => {
                  const stored = AccountStorage.getItem('site_data');
                  if (stored && JSON.stringify(JSON.parse(stored)) !== JSON.stringify(data)) throw Error('資料已變更，請重新開啟');
                  it.recovery = JSON.stringify(next);
                  return [['site_data', JSON.stringify(data)]];
                };
                try { if (AccountStorage.isActive()) await AccountStorage.updateEntries(write); else await AccountStorage.saveEntries(write()); }
                catch (error) { it.recovery = before; throw error; }
              }});
            };
            li.appendChild(trigger);
          }
          if (it.link) {
            const clickable = !received || /^https?:\/\//i.test(it.link.trim());
            const link = document.createElement(clickable ? "a" : "span");
            if (clickable) {
              link.href = it.link;
              link.target = "_blank";
              link.rel = "noopener noreferrer";
            } else {
              link.setAttribute("aria-label", it.link);
            }
            link.appendChild(createCardIcon("link", null));
            li.dataset.tooltip = it.link;
            li.classList.add('has-tooltip');
            li.addEventListener('mouseenter', function () {
              const rect = li.getBoundingClientRect();
              if (rect.top < 70) li.classList.add('to-bottom');
              else li.classList.remove('to-bottom');
            });
            li.appendChild(link);
          }

          if (it.user) {
            const svg = createCardIcon("user", it.user);
            li.dataset.tooltip = it.user;
            li.dataset.copyContent = it.user;
            li.classList.add('has-tooltip');
            li.addEventListener('mouseenter', function () {
              const rect = li.getBoundingClientRect();
              if (rect.top < 70) li.classList.add('to-bottom');
              else li.classList.remove('to-bottom');
            });
            li.appendChild(svg);
          }

          if (it.key || (Object.hasOwn(it, 'key') && hasExpirySettings(it))) {
            const svg = createCardIcon("key", it.key);
            if (it.key) li.dataset.copyContent = it.key;
            else { li.classList.add('card-expiry-empty'); li.setAttribute('aria-label', '尚未填寫金鑰'); }
            li.appendChild(svg);
            decorateExpiry(li,it);
          }

          if (it.db) {
            const svg = createCardIcon("db", it.db);
            li.dataset.copyContent = it.db;
            li.appendChild(svg);
          }

          if (it.ssh) {
            const svg = createCardIcon("ssh", it.ssh);
            li.dataset.tooltip = it.ssh;
            li.dataset.copyContent = it.ssh;
            li.classList.add('has-tooltip');
            li.addEventListener('mouseenter', function () {
              const rect = li.getBoundingClientRect();
              if (rect.top < 70) li.classList.add('to-bottom');
              else li.classList.remove('to-bottom');
            });
            li.appendChild(svg);
          }

          const guideId = it.guide || (it.modal === 'wsl' || it.modal === 'cicd' ? it.modal : '');
          if (guideId) {
            const trigger = document.createElement('a');
            trigger.href = '#';
            trigger.title = '開啟 Guide：' + guideId;
            trigger.setAttribute('aria-label', trigger.title);
            const icon = guideId;
            if (icon) {
              // Do not attach copyContent: Guide icons open panels, not clipboard text.
              trigger.appendChild(createCardIcon('guide', null, icon));
            } else {
              trigger.textContent = guideId;
            }
            trigger.addEventListener('click', async function(e) {
              e.preventDefault();
              try {
                if (!window.modalModules?.guide?.open) await initModules([{ itemlist: [{ item: [it] }] }]);
                if (window.modalModules?.guide?.open) window.modalModules.guide.open(guideId);
                else showToast('Guide 模組載入失敗');
              } catch (error) { showToast('Guide 模組載入失敗'); }
            });
            li.appendChild(trigger);
          } else if (it.modal) {
            const mod = window.modalModules[it.modal];
            if (mod && typeof mod.createTrigger === 'function') {
              // 相容舊版子模組：自行產生卡片觸發按鈕。
              const trigger = mod.createTrigger(it[it.modal] || it.modal, createCardIcon);
              li.appendChild(trigger);
            } else if (mod && typeof mod.open === 'function') {
              // 新版子模組：只需提供 open()，由 Card 建立共用觸發按鈕。
              const trigger = document.createElement('a');
              trigger.href = '#';
              trigger.title = '開啟 ' + it.modal;
              trigger.setAttribute('aria-label', trigger.title);
              // 沿用既有 CARD_ICONS SVG，不使用 Emoji；WSL 仍顯示原本圖示。
              const icon = it.modal;
              if (icon) {
                trigger.appendChild(createCardIcon(it.modal, it[it.modal] || it.modal, icon));
              } else {
                // 未配置圖示時提供純文字名稱，避免傳入 undefined 造成 SVG path 異常。
                trigger.textContent = it.modal;
              }
              trigger.addEventListener('click', function(e) {
                e.preventDefault();
                mod.open();
              });
              li.appendChild(trigger);
            } else if (!isModalLoadFailed(it.modal)) {
              // 尚未載入不等於缺少模組；保留正常圖示並允許等待載入。
              const trigger = document.createElement('a');
              trigger.href = '#';
              trigger.title = '開啟 ' + it.modal;
              trigger.setAttribute('aria-label', trigger.title);
              trigger.appendChild(createCardIcon(it.modal, null, it.modal));
              trigger.addEventListener('click', async function(e) {
                e.preventDefault();
                try {
                  await initModules([{ itemlist: [{ item: [it] }] }]);
                  const loaded = window.modalModules[it.modal];
                  if (typeof loaded?.open === 'function') loaded.open();
                  else if (typeof loaded?.createTrigger === 'function') {
                    loaded.createTrigger(it[it.modal] || it.modal, createCardIcon).click();
                  } else showToast('模組無法開啟：' + it.modal);
                } catch (error) { showToast('模組載入失敗：' + it.modal); }
                if (window.viewMode === 'card') renderGrid(false);
              });
              li.appendChild(trigger);
            } else {
              const lock = document.createElement('a');
              lock.href = '#';
              lock.className = 'modal-missing';
              lock.textContent = '🔒';
              lock.title = '缺少模組: ' + moduleScriptPath(it.modal);
              lock.addEventListener('click', (e) => {
                e.preventDefault();
                showToast('缺少模組: ' + moduleScriptPath(it.modal));
              });
              li.appendChild(lock);
            }
          }

          if (it.totp) {
            if (typeof window.totpRenderItem === 'function') {
              window.totpRenderItem(li, it.totp);
            }
          }

          ul.appendChild(li);
        });
        right.appendChild(ul);
      });

      main.appendChild(left);
      main.appendChild(right);
      container.appendChild(main);
      if (preview) {
        block.itemlist.forEach((group, groupIndex) => {
          group.item.forEach((item, itemIndex) => {
            if (!item.totp || item._hidden) return;
            const digits = document.createElement('div');
            digits.className = 'cm-draft-totp';
            digits.setAttribute('aria-label', 'TOTP 驗證碼已遮罩');
            digits.dataset.groupIndex = groupIndex;
            digits.dataset.itemIndex = itemIndex;
            for (let index = 0; index < 6; index++) {
              const digit = document.createElement('span');
              digit.textContent = '•';
              digits.appendChild(digit);
            }
            container.appendChild(digits);
          });
        });
      }

      return container;
    }

    this.renderPreview = card => renderCard(card, true);
    this.getShareCards = () => [...data];
    this.assignShareIds = async cards => {
      if (cards.some(card => !data.includes(card))) throw new Error('卡片已變更，請重新開啟分享面板。');
      const selected = new Set(cards);
      const used = new Set();
      const next = data.map(card => {
        if (!selected.has(card)) return card;
        const shareItemId = window.plugins['card-share'].shareItemId;
        const itemlist = (card.itemlist || []).map(group => ({
          ...group,
          item: (group.item || []).map(item => item._cardShareItemId ? item
            : { ...item, _cardShareItemId: shareItemId(item) })
        }));
        return { ...card, itemlist, _cardShareId: card._cardShareId || crypto.randomUUID() };
      });
      for (const card of next) {
        if (!card._cardShareId) continue;
        if (used.has(card._cardShareId)) throw new Error('卡片分享識別碼重複，請檢查匯入資料。');
        used.add(card._cardShareId);
      }
      const ids = cards.map(card => next[data.indexOf(card)]._cardShareId);
      if (next.some((card, index) => card !== data[index])) {
        await AccountStorage.saveEntries([['site_data', JSON.stringify(next)]], undefined, { deferDriveSync: true });
        data = next;
        window.data = data;
        renderGrid();
      }
      return ids;
    };

    let quicksandFrame;
    let guestQuicksandFrame;

    function resizeQuicksand(parentSelector, targetSelector, immediate = false) {
      const parent = document.querySelector(parentSelector);
      const target = document.querySelector(targetSelector);
      if (window.viewMode !== 'card' || !parent || !target || diff.panelAnimation || diff.closing) return;

      cancelAnimationFrame(quicksandFrame);
      cancelAnimationFrame(guestQuicksandFrame);
      const comparing = target.classList.contains('card-guest-compare');
      quicksandFrame = animateQuicksand(target, ':scope > .list-container', comparing, frame => {
        quicksandFrame = frame;
      }, immediate);
      if (comparing) {
        guestQuicksandFrame = animateQuicksand(guestGrid, ':scope > .card-guest-tile:not([hidden])', false, frame => {
          guestQuicksandFrame = frame;
        });
      }
    }

    function animateQuicksand(target, selector, fixedHeight, setFrame, immediate = false) {
      const cards = Array.from(target.querySelectorAll(selector));
      if (!cards.length) {
        if (!fixedHeight) target.style.height = '';
        return;
      }

      function readPositions() {
        const origin = target.getBoundingClientRect();
        return cards.map(card => {
          const rect = card.getBoundingClientRect();
          return {
            top: rect.top - origin.top + target.scrollTop,
            left: rect.left - origin.left + target.scrollLeft
          };
        });
      }

      const oldRects = readPositions();
      const oldHeight = target.offsetHeight;
      const scrollTop = target.scrollTop;
      target.style.position = 'relative';
      if (!fixedHeight) target.style.height = 'auto';
      for (const card of cards) {
        card.style.position = '';
        card.style.top = '';
        card.style.left = '';
      }
      const newRects = readPositions();
      const newHeight = target.scrollHeight;
      if (!fixedHeight) target.style.height = oldHeight + 'px';
      for (const card of cards) card.style.position = 'absolute';

      const duration = 600;
      const start = performance.now();
      function paint(progress) {
        const eased = progress < 0.5 ? 8 * progress ** 4 : 1 - (-2 * progress + 2) ** 4 / 2;
        if (!fixedHeight) target.style.height = oldHeight + (newHeight - oldHeight) * eased + 'px';
        cards.forEach((card, index) => {
          const from = oldRects[index];
          const to = newRects[index];
          card.style.top = from.top + (to.top - from.top) * eased + 'px';
          card.style.left = from.left + (to.left - from.left) * eased + 'px';
        });
      }

      const moved = newRects.some(({ top, left }, index) =>
        top !== oldRects[index].top || left !== oldRects[index].left);
      if (immediate || matchMedia('(prefers-reduced-motion: reduce)').matches || (!moved && (fixedHeight || oldHeight === newHeight))) {
        paint(1);
        target.scrollTop = scrollTop;
        return;
      }
      // Restore the previous positions before the first paint, including during the resize debounce.
      paint(0);
      target.scrollTop = scrollTop;
      function animate(now) {
        const progress = Math.min((now - start) / duration, 1);
        paint(progress);
        if (progress < 1) setFrame(requestAnimationFrame(animate));
      }
      return requestAnimationFrame(animate);
    }

    let resizeTimer;
    function scheduleCardResize() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => resizeQuicksand('#app-content', '#app-content'), 80);
    }
    window.addEventListener('resize', scheduleCardResize);

    // ── initModules ───────────────────────────────────────────────
    //function loadModuleScript(name) {
    //  return new Promise(function(resolve) {
    //    if (window.modalModules[name]) { resolve(); return; }
    //    var s = document.createElement('script');
    //    s.src = 'modules/' + name + '.js';
    //    s.onload = resolve;
    //    s.onerror = function() { console.warn('Module ' + name + ' load failed'); resolve(); };
    //    document.head.appendChild(s);
    //  });
    //}
	//
    //function initModules() {
    //  var needed = new Set();
    //  data.forEach(function(block) {
    //    block.itemlist.forEach(function(group) {
    //      group.item.forEach(function(it) { if (it.modal) needed.add(it.modal); });
    //    });
    //  });
    //  return Promise.all([...needed].map(function(name) { return loadModuleScript(name); })).then(function() {
    //    Object.values(window.modalModules).forEach(function(mod) {
    //      if (typeof mod.init === 'function') mod.init();
    //    });
    //  });
    //}

    // ── Expose globals for sub-plugins ────────────────────────────
    //window.STORAGE_KEY = STORAGE_KEY;
    window.data = data;
    window.currentOrder = currentOrder;
    // Shared ordering API for card-sort: update the closure used by renderGrid.
    this.applyCardOrder = function(order) {
      currentOrder = [...order];
      window.currentOrder = currentOrder;
      self.saveData(currentOrder, 'card_order');
      renderGrid();
    };
    window.loadData = self.loadData;
    window.saveData = self.saveData;
    window.loadOrder = loadOrder;
    window.resolveIconSrc = resolveIconSrc;
    window.renderGrid = renderGrid;
    window.initModules = initModules;

    // ── render method ─────────────────────────────────────────────
    this.render = function(wrapper) {
      var countdown = document.querySelector('.countdown-container');
      if (countdown) countdown.style.display = 'none';
      setModeFavicon('card');
      void window.plugins['card-share']?.refreshReceivedGrid?.();
      renderGrid();
    };

    // ── Card Manager ──────────────────────────────────────────────
    let editingIdx = null; // null = add mode, number = edit mode (0-based)

    // ── 2. Inject modal HTML ───────────────────────────────────────
    const modalWrapper = document.createElement('div');
    modalWrapper.innerHTML = `
      <dialog id="cardMgrModalBg" class="app-dialog" aria-labelledby="cardMgrTitle" aria-describedby="cardMgrSubtitle">
        <div class="card-mgr-modal app-dialog-panel-medium">
          <header class="app-modal-header">
            <span class="app-modal-header-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></span>
            <div class="app-modal-header-info">
              <h2 id="cardMgrTitle" class="app-modal-header-title">新增卡片</h2>
              <p id="cardMgrSubtitle" class="app-modal-header-subtitle">設定卡片名稱與類型，再新增群組和站台項目。</p>
  
            </div>
            <button type="button" class="app-modal-header-close" id="cardMgrCloseBtn" aria-label="關閉">✕</button>
          </header>
          <div class="app-dialog-body cm-workspace">
            <aside class="cm-sidebar">
              <div class="cm-sidebar-tools">
                <div class="cm-group-search-wrap">${resolveIcon('search',null,16)}<input type="text" id="cmGroupSearch" placeholder="搜尋群組…" aria-label="搜尋群組" autocomplete="off" spellcheck="false"><button type="button" class="cm-group-search-clear" aria-label="清除搜尋" hidden>${resolveIcon('cancel',null,16)}</button></div><button type="button" class="cm-btn cm-icon-only" id="cmSortGroups" data-tooltip="排序群組" aria-label="排序群組">${resolveIcon('sort',null,16)}</button>
                <button type="button" class="cm-btn cm-icon-only" id="cmAddGroup" data-tooltip="新增群組" aria-label="新增群組">${resolveIcon('add',null,16)}</button>
              </div>
              <nav id="cmGroupNav" aria-label="卡片資料與群組"></nav>
            </aside>
            <div class="cm-editor-panel">
            <div id="cmBasic"><div class="cm-basic-heading">${resolveIcon('card',null,18)}<span>卡片基本資料</span></div>
            <div class="cm-field" data-basic-field="icon">
              <label>${resolveIcon('img',null,16)}圖示</label>
              <div class="cm-icon-options">
                <div class="cm-icon-tile"><button type="button" class="cm-icon-clear" data-tooltip="移除自訂圖示" aria-label="移除自訂圖示" hidden>×</button>
                  <span id="cmIconFallback" class="cm-icon-fallback" aria-hidden="true" data-svgicon="card"></span>
                  <img id="cmIconPreview" class="cm-icon-preview" alt="卡片圖示">
                </div>
                <div id="cmPasteArea" class="cm-paste-area" tabindex="0" style="flex:1">Ctrl+V 貼上圖片，或點擊選擇檔案</div>
              </div>
              <input type="file" id="cmIconFile" accept="image/*" style="display:none">
            </div>
            <div class="cm-basic-fields">
              <div class="cm-field" data-basic-field="title">
                <label for="cmTitle">${resolveIcon('bookmarkTitle',null,16)}卡片名稱 <span class="cm-required">*</span></label>
                <input id="cmTitle" type="text" placeholder="卡片名稱">
              </div>
              <fieldset class="cm-environments" data-basic-field="environment">
                <legend><svg class="cm-layer-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 2 10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5"/></svg>部署環境</legend><div class="cm-env-settings-tools"><button type="button" class="cm-btn cm-icon-only cm-env-gear" data-tooltip="部署環境設定" aria-label="部署環境設定">${resolveIcon('setting',null,16)}</button></div>
                <div class="cm-environment-options"></div>
              </fieldset>
            </div>

            </div>
            <div id="cmGroups"></div>
            </div>
            <details class="cm-draft-preview" open>
              <summary aria-label="卡片預覽" title="卡片預覽"></summary>
              <div id="cmDraftCard" class="cm-draft-card"></div>
            </details>
          </div>
          <footer class="app-dialog-footer">
            <button type="button" class="btn-reset" id="cmCancelBtn">取消</button>
            <span id="cmEditStatus" role="status"></span>
            <button type="button" class="btn-confirm" id="cmSaveBtn">儲存</button>
          </footer>
        </div>
      </dialog>
    `;
    document.body.appendChild(modalWrapper.firstElementChild);

    const confirmEl = document.createElement('div');
    confirmEl.innerHTML = `
      <dialog id="cmConfirmBg" class="app-dialog" aria-labelledby="cmConfirmTitle">
        <div class="cm-confirm app-dialog-panel-medium">
          <header class="app-modal-header">

            <div class="app-modal-header-info">
              <h2 id="cmConfirmTitle" class="app-modal-header-title">確定要刪除這張卡片？</h2>
  
            </div>
            <button type="button" class="app-modal-header-close" id="cmConfirmClose" aria-label="關閉">✕</button>
          </header>
          <div class="app-dialog-body">
              <div class="cm-confirm-card" id="cmConfirmCard"></div>
          </div>
          <footer class="app-dialog-footer">
            <button class="btn-reset" id="cmConfirmCancel" autofocus>取消</button>
            <button class="btn-confirm cm-confirm-delete" id="cmConfirmDelete">刪除</button>
          </footer>
        </div>
      </dialog>
    `;
    document.body.appendChild(confirmEl.firstElementChild);

    const confirmBg = document.getElementById('cmConfirmBg');
    let pendingDeleteIdx = null;

    function showDeleteConfirm(oneBasedIdx) {
      pendingDeleteIdx = oneBasedIdx;
      var card = data[oneBasedIdx - 1];
      var cardEl = document.getElementById('cmConfirmCard');
      if (!card) { cardEl.innerHTML = ''; ModalManager.showDialog(confirmBg, closeDeleteConfirm); return; }

      var iconSrc = (typeof resolveIconSrc === 'function') ? resolveIconSrc(card.icon) : '';
      var groupTags = card.itemlist.map(function(g) {
        return '<div class="sort-icon" data-area="' + (g.name || '') + '">' + (g.name || '未命名') + '</div>';
      }).join('');
      var modals = new Set();
      card.itemlist.forEach(function(g) {
        g.item.forEach(function(it) { if (it.guide) modals.add('guide:' + it.guide); else if (it.modal) modals.add(it.modal); });
      });
      var modalTags = Array.from(modals).map(function(m) { return '<code>' + m + '</code>'; }).join('');

      cardEl.innerHTML =
        '<img src="' + iconSrc + '" onerror="this.style.display=\'none\'">' +
        '<div class="cm-confirm-card-body">' +
          '<div class="cm-confirm-card-name">' + card.title + '</div>' +
          '<div class="cm-confirm-card-mark">' +
            '<div class="sort-type" data-type="' + card.type + '">' + card.type + '</div>' +
            groupTags + modalTags +
          '</div>' +
        '</div>';

      ModalManager.showDialog(confirmBg, closeDeleteConfirm);
    }

    function closeDeleteConfirm() {
      ModalManager.closeDialog(confirmBg);
      pendingDeleteIdx = null;
    }
    document.getElementById('cmConfirmCancel').addEventListener('click', closeDeleteConfirm);
    document.getElementById('cmConfirmClose').addEventListener('click', closeDeleteConfirm);
    confirmBg.addEventListener('click', e => {
      if (e.target === confirmBg) closeDeleteConfirm();
    });
    document.getElementById('cmConfirmDelete').addEventListener('click', () => {
      ModalManager.closeDialog(confirmBg);
      if (pendingDeleteIdx === null) return;
      var oneBasedIdx = pendingDeleteIdx;
      pendingDeleteIdx = null;
      var dataIdx = oneBasedIdx - 1;
      data.splice(dataIdx, 1);
      saveData();
      currentOrder = currentOrder.filter(function (i) { return i !== oneBasedIdx; }).map(function (i) { return i > oneBasedIdx ? i - 1 : i; });
      AccountStorage.setItem('card_order', JSON.stringify(currentOrder));
      renderGrid();
      showToast('卡片已刪除');
    });

    // ── 3. References ──────────────────────────────────────────────
    const modalBg    = document.getElementById('cardMgrModalBg');
    const closeBtn   = document.getElementById('cardMgrCloseBtn');
    const titleEl    = document.getElementById('cardMgrTitle');
    const subtitleEl = document.getElementById('cardMgrSubtitle');
    const iconPreview= document.getElementById('cmIconPreview');
    const pasteArea  = document.getElementById('cmPasteArea');
    const iconFileIn = document.getElementById('cmIconFile');
    let environmentInputs = [];
    const envOptions = modalBg.querySelector('.cm-environment-options');
    modalBg.querySelector('.cm-env-gear').onclick=()=>{window.SiteTooltip?.hide?.();window.plugins['card-setting'].open('env',false);};
    function renderEnvs(selected) {
      envOptions.replaceChildren();
      modalBg.querySelector('.cm-env-settings-tools .cm-env-shortcut')?.remove();
      const add=document.createElement('button');add.type='button';add.className='cm-btn cm-icon-only cm-env-shortcut';add.dataset.tooltip='新增部署環境';add.setAttribute('aria-label','新增部署環境');add.innerHTML=resolveIcon('add',null,16);add.onclick=()=>{window.SiteTooltip?.hide?.();window.plugins['card-setting'].open('env',true);};modalBg.querySelector('.cm-env-settings-tools').prepend(add);
      for(const e of [{name:"",color:"#888888"},...envs]) {
        const label=document.createElement('label'), input=document.createElement('input'), span=document.createElement('span');
        input.type='radio'; input.name='cmEnvironment'; input.value=e.name; input.checked=e.name===selected;
        span.dataset.type=e.name; span.textContent=e.name || "未設定"; span.style.setProperty('--cm-env-color',SiteColorPicker.cssColor(e.color));
        label.append(input,span); envOptions.append(label); input.addEventListener('change',cardMark);
      }
      environmentInputs=Array.from(envOptions.querySelectorAll('input'));
      if(!environmentInputs.some(e=>e.checked)) environmentInputs[0].checked=true;
    }
    self.getDeploymentEnvs = () => { data.forEach(c=>ensureEnv(c.type)); return envs.map(e=>({...e, original:e.name, count:data.filter(c=>c.type===e.name).length})); };
    self.applyDeploymentEnvs = rows => {
      const mapping = new Map(rows.filter(e=>e.original!=null).map(e=>[e.original,e.name]));
      const selected=environmentInputs.find(e=>e.checked)?.value||'';
      data.forEach(c=>{if(c.type)c.type=mapping.get(c.type)||'';});
      envs=rows.map(({name,color})=>({name,color}));
      localStorage.setItem('card_environments',JSON.stringify(envs));
      saveData(); renderGrid(false);
      if(modalBg.open){renderEnvs(mapping.get(selected)||'');cardMark();}
    };
    self.sortDeploymentEnvs = (list, done) => openSortPopup(list,'.cm-env-row',r=>({val:r._env.name,type:''}),'排序項目',done,true);
    renderEnvs('PIC');
    const titleInput = document.getElementById('cmTitle');
    const groupsDiv  = document.getElementById('cmGroups');
    const addGroupBtn= document.getElementById('cmAddGroup');
    const saveBtn    = document.getElementById('cmSaveBtn');

    const basicPanel = document.getElementById('cmBasic');
    const groupNav = document.getElementById('cmGroupNav');
    const groupSearch = document.getElementById('cmGroupSearch');
    const editStatus = document.getElementById('cmEditStatus');
    let activeGroup = null;
    let activeBasicField = null;
    const basicPreviewSelectors = { icon: ".icon-pic", title: ".icon-title", environment: "[data-type]" };
    const draftPreview = document.getElementById('cmDraftCard');
    const draftPanel = draftPreview.closest('.cm-draft-preview');
    const editorPanel = modalBg.querySelector('.cm-editor-panel');
    if (typeof NiceScroll === 'function') new NiceScroll(editorPanel.parentElement);
    const narrowEditor = matchMedia('(max-width: 640px)');
    let editorCollapsed = false;

    function placeEditorPanel() {
      const buttons = groupNav.querySelectorAll(':scope > button');
      const activeButton = groupNav.querySelector(':scope > [aria-current="true"]');
      for (const button of buttons) {
        if (narrowEditor.matches) {
          button.setAttribute('aria-expanded', String(button === activeButton && !editorCollapsed));
        } else {
          button.removeAttribute('aria-expanded');
        }
      }
      editorPanel.hidden = narrowEditor.matches && editorCollapsed;
      if (narrowEditor.matches && activeButton) {
        if (activeButton.nextElementSibling !== editorPanel) activeButton.after(editorPanel);
      } else if (editorPanel.parentElement === groupNav) {
        draftPanel.before(editorPanel);
      }
    }

    narrowEditor.addEventListener('change', () => {
      const focused = document.activeElement;
      placeEditorPanel();
      if (editorPanel.contains(focused) && focused !== document.activeElement) {
        focused.focus({ preventScroll: true });
      }
    });

    function highlightDraftSelection(focused = document.activeElement) {
      const groups = readGroups();
      const activeItem = focused?.matches('.cm-item-row input') ? focused.closest('.cm-item-row') : null;
      const groupNameSelected = focused === activeGroup?.querySelector('.cm-group-name');
      const basicField = focused === titleInput ? 'title'
        : focused?.matches('input[name="cmEnvironment"]') ? 'environment' : activeBasicField;
      const basicCard = draftPreview.querySelector('.list-icon');
      basicCard?.classList.toggle('cm-preview-basic-selected', activeGroup === null);
      for (const [field, selector] of Object.entries(basicPreviewSelectors)) {
        basicCard?.querySelector(selector)?.classList.toggle(
          'cm-preview-basic-field-selected', activeGroup === null && basicField === field
        );
      }
      const groupIndex = [...groups.keys()].indexOf(activeGroup);
      const items = groups.get(activeGroup)?.items;
      const itemIndex = items ? [...items.keys()].indexOf(activeItem) : -1;
      draftPreview.querySelectorAll('[data-preview-group]').forEach(group => {
        const selected = Number(group.dataset.previewGroup) === groupIndex;
        group.classList.toggle('cm-preview-group-selected', selected);
        group.classList.toggle('cm-preview-group-name-selected', selected && groupNameSelected);
        group.querySelectorAll('[data-preview-item]').forEach(item => {
          item.classList.toggle('cm-preview-item-selected',
            selected && Number(item.dataset.previewItem) === itemIndex);
        });
      });
      draftPreview.querySelectorAll('.cm-draft-totp').forEach(digits => {
        digits.classList.toggle('cm-preview-item-selected',
          Number(digits.dataset.groupIndex) === groupIndex && Number(digits.dataset.itemIndex) === itemIndex);
      });
    }

    function selectBasicField(event) {
      const field = event.target.closest('[data-basic-field]');
      if (!field) return;
      activeBasicField = field.dataset.basicField === 'icon' ? 'icon' : null;
      highlightDraftSelection();
    }

    draftPreview.addEventListener('click', event => {
      const target = event.target;
      const totp = target.closest('.cm-draft-totp');
      const previewGroup = target.closest('[data-preview-group]');
      const previewItem = target.closest('[data-preview-item]');

      if (totp || previewGroup) {
        const groupIndex = Number(totp?.dataset.groupIndex ?? previewGroup.dataset.previewGroup);
        const itemIndex = Number(totp?.dataset.itemIndex ?? previewItem?.dataset.previewItem);
        const [group, snapshot] = [...readGroups().entries()][groupIndex] || [];
        if (!group) return;

        activeGroup = group;
        activeBasicField = null;
        refreshGroupNav();
        const row = [...snapshot.items.keys()][itemIndex];
        const input = row?.querySelector('input') || group.querySelector('.cm-group-name');
        input.focus();
        highlightDraftSelection();
        return;
      }

      if (!target.closest('.list-icon')) return;
      activeGroup = null;
      activeBasicField = null;
      refreshGroupNav();
      if (target.closest('.icon-pic')) {
        pasteArea.focus();
      } else if (target.closest('[data-type]')) {
        environmentInputs.find(option => option.checked)?.focus();
      } else {
        titleInput.focus();
      }
      highlightDraftSelection();
    });

    basicPanel.addEventListener('focusin', selectBasicField);
    basicPanel.addEventListener('click', selectBasicField);
    basicPanel.addEventListener('change', selectBasicField);

    groupsDiv.addEventListener('focusin', () => highlightDraftSelection());
    [basicPanel, groupsDiv].forEach(panel => {
      panel.addEventListener('focusout', event => highlightDraftSelection(event.relatedTarget));
    });

    function refreshGroupNav() {
      basicPanel.hidden = Boolean(activeGroup);
      for (const entry of Array.from(groupNav.children)) {
        if (entry !== editorPanel) entry.remove();
      }
      const query = groupSearch.value.trim().toLocaleLowerCase();
      let beforeEditor = editorPanel.parentElement === groupNav;
      let entryCount = 0;
      groupSearch.parentElement.querySelector('.cm-group-search-clear').hidden = !groupSearch.value;

      function addEntry(label, group, count) {
        const button = document.createElement('button');
        button.type = 'button';
        const glyph=document.createElement('span');glyph.className='cm-nav-glyph';glyph.innerHTML=group?'<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" aria-hidden="true"><path d="M5 3.5H14M5 8.5H14M5 13.5H14M2 3.5H3M2 8.5H3M2 13.5H3"/></svg>':resolveIcon('card',null,16);
        if(!group && iconValue){const img=document.createElement('img');img.src=iconValue.startsWith('data:')?iconValue:resolveIconSrc(iconValue);img.alt='';img.onerror=()=>{glyph.innerHTML=resolveIcon('card',null,16);};glyph.replaceChildren(img);}
        const name=document.createElement('span');name.className='cm-nav-label';name.textContent=label;
        if(group && query){const folded=label.toLocaleLowerCase();let pos=0, hit;name.replaceChildren();while((hit=folded.indexOf(query,pos))!==-1){name.append(document.createTextNode(label.slice(pos,hit)));const mark=document.createElement('mark');mark.className='cm-search-match';mark.textContent=label.slice(hit,hit+query.length);name.append(mark);pos=hit+query.length;}name.append(document.createTextNode(label.slice(pos)));}button.append(glyph,name);
        if (group?.classList.contains('cm-group-deleted')) {
          button.classList.add('cm-group-nav-deleted');
          button.setAttribute('aria-label', label + '，待刪除');
        }
        if (count !== undefined) {
          const total = document.createElement('small');
          total.textContent = count;
          button.appendChild(total);
        }
        if (group === activeGroup) button.setAttribute('aria-current', 'true');
        button.addEventListener('click', () => {
          editorCollapsed = narrowEditor.matches && group === activeGroup && !editorCollapsed;
          activeGroup = group;
          activeBasicField = null;
          refreshGroupNav();
          highlightDraftSelection();
          groupNav.querySelector('[aria-current="true"]')?.focus();
        });
        groupNav.insertBefore(button, beforeEditor ? editorPanel : null);
        if (group === activeGroup) beforeEditor = false;
        entryCount++;
      }

      addEntry(titleInput.value.trim() || '未命名卡片', null);
      Array.from(groupsDiv.children).forEach(group => {
        group.hidden = group !== activeGroup;
        const name = group.querySelector('.cm-group-name').value.trim() || '未命名群組';
        if (name.toLocaleLowerCase().includes(query)) {
          addEntry(name, group, group.querySelectorAll('.cm-item-row:not(.cm-item-deleted)').length);
        }
      });
      if (query && entryCount === 1) {
        const message = document.createElement('div');
        message.className='cm-search-empty';
        message.innerHTML='<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5M8 8l5 5m0-5-5 5"/></svg><span>找不到符合的群組</span><small>試試其他關鍵字</small>'; 
        groupNav.appendChild(message);
      }
      placeEditorPanel();
    }

    groupSearch.addEventListener('input', refreshGroupNav);
    groupSearch.parentElement.querySelector('.cm-group-search-clear').addEventListener('click', () => { groupSearch.value = ''; refreshGroupNav(); groupSearch.focus(); });

    const iconFallback = document.getElementById('cmIconFallback');
    iconPreview.addEventListener('error', () => {
      iconPreview.style.display = 'none';
      iconFallback.hidden = false;
    });

    let iconValue = '';

    function updateIconPreview() {
      iconFallback.hidden = Boolean(iconValue);
      modalBg.querySelector('.cm-icon-clear').hidden=!iconValue;
      if (!iconValue) {
        iconPreview.style.display = 'none';
        return;
      }
      iconPreview.src = iconValue.startsWith('data:') ? iconValue : resolveIconSrc(iconValue);
      iconPreview.style.display = 'block';
    }

    modalBg.querySelector('.cm-icon-clear').onclick=()=>{iconValue='';iconFileIn.value='';pasteArea.textContent='Ctrl+V 貼上圖片，或點擊選擇檔案';updateIconPreview();cardMark();refreshGroupNav();};
    function compressImage(dataUrl, cb) {
      var img = new Image();
      img.onload = function() {
        var canvas = document.createElement('canvas');
        var MAX = 96;
        var w = img.width, h = img.height;
        if (w > MAX || h > MAX) {
          if (w > h) { h = Math.round(h * MAX / w); w = MAX; }
          else { w = Math.round(w * MAX / h); h = MAX; }
        }
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        cb(canvas.toDataURL('image/png'));
      };
      img.src = dataUrl;
    }

    function handleImageFile(file) {
      if (!file || !file.type.startsWith('image/')) return;
      var reader = new FileReader();
      reader.onload = function(e) {
        compressImage(e.target.result, function(compressed) {
          iconValue = compressed;
          pasteArea.textContent = '已貼上自訂圖片';
          updateIconPreview();
          cardMark();
          refreshGroupNav();
        });
      };
      reader.readAsDataURL(file);
    }

    function handlePaste(e) {
      if (!modalBg.open) return;
      var items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (var i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          handleImageFile(items[i].getAsFile());
          e.preventDefault();
          return;
        }
      }
    }
    document.addEventListener('paste', handlePaste);

    pasteArea.addEventListener('click', function() { iconFileIn.click(); });
    iconFileIn.addEventListener('change', function() {
      if (iconFileIn.files[0]) handleImageFile(iconFileIn.files[0]);
      iconFileIn.value = '';
    });

    // ── 4. Group / Item helpers ────────────────────────────────────

    const itemTypes = new Map([
      ['link', '網址'], ['user', '帳號'], ['key', '金鑰'], ['totp', 'TOTP'],
      ['db', 'DB'], ['ssh', 'SSH'], ['modal', '模組'], ['guide', '教學'], ['recovery', '備援碼']
    ]);

    function renderTypeChange(target, original, current, emptyLabel, onRestore) {
      function badge(key) {
        const restore = onRestore && key === original && original !== current;
        const element = document.createElement(restore ? 'button' : 'span');
        element.className = 'cm-type-badge';
        element.dataset.kind = key;
        element.textContent = itemTypes.get(key) || key;
        if (restore) {
          element.type = 'button';
          element.title = '回復原始類型';
          element.setAttribute('aria-label', '回復原始類型：' + element.textContent);
          element.addEventListener('click', onRestore);
        }
        return element;
      }
      target.replaceChildren();
      if (!original || original === current) {
        if (emptyLabel) target.textContent = original ? '無異動' : '新增項目';
        else target.appendChild(badge(current));
        return;
      }
      const arrow = document.createElement('span');
      arrow.className = 'cm-type-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15m-6-6 6 6-6 6"/></svg>';
      target.append(badge(original), arrow, badge(current));
    }

    function openTypePicker(trigger, original, current, onSelect) {
      const rect = trigger.getBoundingClientRect();
      const dialog = document.createElement('dialog');
      dialog.className = 'app-dialog cm-type-picker';
      dialog.setAttribute('aria-labelledby', 'cmTypePickerTitle');
      dialog.innerHTML = `
        <div class="cm-type-picker-panel">
          <header>
            <strong id="cmTypePickerTitle">變更類型</strong>
            <span class="cm-type-change"></span>
            <button type="button" class="cm-btn cm-type-restore" aria-label="回復原始類型" title="回復原始類型" hidden>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4v6h6M3 10a9 9 0 1 1 2 8"/></svg>
            </button>
            <button type="button" class="cm-btn cm-type-close" aria-label="取消變更類型">×</button>
          </header>
          <div class="cm-type-options"></div>
        </div>`;
      const canRestore = Boolean(original && original !== current);
      const restoreButton = dialog.querySelector('.cm-type-restore');
      restoreButton.hidden = !canRestore;
      restoreButton.addEventListener('click', restore);
      renderTypeChange(dialog.querySelector('.cm-type-change'), original, current, true, canRestore ? restore : null);
      const options = dialog.querySelector('.cm-type-options');

      function close() {
        ModalManager.closeDialog(dialog);
        dialog.remove();
        trigger.focus({ preventScroll: true });
      }
      function restore() {
        onSelect(original);
        close();
      }
      dialog.querySelector('.cm-type-close').addEventListener('click', close);
      dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
      let selected;
      itemTypes.forEach((label, key) => {
        const option = document.createElement('button');
        option.type = 'button';
        option.dataset.kind = key;
        option.innerHTML = resolveIcon(({totp:'crypto',modal:'mainmenu',guide:'book',recovery:'bookLock'})[key] || key);
        option.append(document.createTextNode(label));
        option.setAttribute('aria-pressed', String(key === current));
        if (key === current) selected = option;
        option.addEventListener('click', () => {
          onSelect(key);
          close();
        });
        options.appendChild(option);
      });
      document.body.appendChild(dialog);
      ModalManager.showDialog(dialog, close);
      const width = dialog.offsetWidth;
      const height = dialog.offsetHeight;
      const left = narrowEditor.matches
        ? (innerWidth - width) / 2
        : Math.min(rect.left, innerWidth - width - 8);
      dialog.style.left = Math.max(8, left) + 'px';
      dialog.style.top = Math.max(8, Math.min(innerHeight - height - 8,
        rect.bottom + 5 + height <= innerHeight - 8 ? rect.bottom + 5 : rect.top - height - 5)) + 'px';
      (selected || options.firstElementChild).focus({ preventScroll: true });
    }

    function createItemRow(key, value, hidden, shareItemId, metadata = {}) {
      var row = document.createElement('div');
      row.className = 'cm-item-row';
      if (hidden || key === 'key' || key === 'totp' || key === 'recovery') row.classList.add('cm-item-hidden');
      const removeIcon = `<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg>`;
      row.innerHTML = `
        <button type="button" class="cm-btn cm-item-kind" aria-haspopup="dialog"></button>
        <input type="text" placeholder="值" aria-label="項目值">
        <button type="button" class="cm-btn cm-eye-btn"></button>
        <button type="button" class="cm-btn cm-copy-item" aria-label="複製項目值" title="複製項目值">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>
        </button>
        <button type="button" class="cm-btn cm-btn-danger" aria-label="刪除項目" title="刪除項目">${removeIcon}</button>`;

      function setTip(button,label){button.removeAttribute('title');button.dataset.tooltip=label;button.setAttribute('aria-label',label);}
      const kindButton = row.querySelector('.cm-item-kind');
      row.dataset.kind = key || 'link';
      row.dataset.cardHidden = String(Boolean(hidden));
      if (shareItemId) {
        row.dataset.shareItemId = shareItemId;
        row.dataset.shareItemKind = row.dataset.kind;
      }
      const input = row.querySelector('input');
      const eye = row.querySelector('.cm-eye-btn');
      const recoverySummary = document.createElement('div');
      recoverySummary.className = 'cm-recovery-summary';
      recoverySummary.hidden = true;
      recoverySummary.innerHTML = resolveIcon('bookLock') + '<span class="cm-recovery-count"></span>';
      input.after(recoverySummary);
      const originalRecovery = key === 'recovery' ? SiteFlipbook.parse(value) : [];
      if (value) input.value = key === 'recovery' ? originalRecovery.map(x => x.code).join('\n') : value;
      row.readRecovery = () => {
        const available = originalRecovery.slice();
        return input.value.split(/\r?\n/).map(x => x.trim()).filter(Boolean).map(code => {
          const i = available.findIndex(x => x.code === code);
          return i >= 0 ? available.splice(i, 1)[0] : {id: crypto.randomUUID(), code, used:false, usedAt:null};
        });
      };
      // Stable IDs for unsaved codes across draft preview / change detection.
      const draftIds = new Map();
      const readRecovery = row.readRecovery;
      row.readRecovery = () => readRecovery().map((entry,i) => {
        if (originalRecovery.includes(entry)) return entry;
        const k = i + ':' + entry.code;
        if (!draftIds.has(k)) draftIds.set(k, entry.id);
        return {...entry,id:draftIds.get(k)};
      });
      const editor = document.createElement('div');
      editor.className = 'cm-recovery-editor';
      editor.hidden = true;
      editor.innerHTML = `<div class="cm-recovery-toolbar"><span class="cm-recovery-total"></span><div class="cm-recovery-switch" data-mode-current="list"><span aria-hidden="true"></span><button type="button" data-mode="list">逐筆編輯</button><button type="button" data-mode="bulk">批次編輯</button></div></div><div class="cm-recovery-list"></div><textarea rows="9" placeholder="每行一筆備援碼" aria-label="批次編輯備援碼"></textarea><button type="button" class="cm-recovery-add" aria-label="新增一筆" data-tooltip="新增一筆">＋</button><small class="cm-recovery-hint"></small>`;
      row.append(editor);
      const list = editor.querySelector('.cm-recovery-list'), bulk = editor.querySelector('textarea'), add = editor.querySelector('.cm-recovery-add'), hint = editor.querySelector('small');
      let mode = 'list', lines = input.value.split('\n');
      let recoveryVisible = [];
      function updateRecoveryCount(){const codes=lines.map(x=>x.trim()).filter(Boolean);editor.querySelector('.cm-recovery-total').textContent=codes.length;hint.textContent=new Set(codes).size!==codes.length?'有重複備援碼':'';hint.hidden=!hint.textContent;}
      const copyIcon = row.querySelector('.cm-copy-item').innerHTML;
      async function copyRecovery(text) {
        if (!text) return;
        try { await navigator.clipboard.writeText(text); showToast('已複製備援碼'); }
        catch (_) { showToast('無法複製備援碼'); }
      }
      const recoverySwitch = editor.querySelector('.cm-recovery-switch');
      function syncRecovery() {
        // Keep the canonical multiline draft separate from the single-code input.
        const nonempty = lines.map(x=>x.trim()).filter(Boolean);
        refreshRecoverySummary();
        updateRecoveryCount();
        cardMark();
      }
      const oldReadRecovery = row.readRecovery;
      row.readRecovery = () => {
        const available = originalRecovery.slice();
        return lines.map(x=>x.trim()).filter(Boolean).map((code,i)=>{
          const j=available.findIndex(x=>x.code===code);
          if(j>=0)return available.splice(j,1)[0];
          const k=i+':'+code;
          if(!draftIds.has(k))draftIds.set(k,crypto.randomUUID());
          return {id:draftIds.get(k),code,used:false,usedAt:null};
        });
      };
      if(key==='recovery') lines=originalRecovery.map(x=>x.code);
      function drawRecovery() {
        list.hidden=mode!=='list'; bulk.hidden=mode!=='bulk'; add.hidden=mode!=='list';
        recoverySwitch.dataset.modeCurrent=mode;
        editor.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.mode===mode)));
        bulk.value=lines.join('\n'); list.replaceChildren();
        recoveryVisible=lines.map((_,i)=>recoveryVisible[i] ?? !row.classList.contains('cm-item-hidden'));
        lines.forEach((code,i)=>{
          const line=document.createElement('div'); line.className='cm-recovery-line';
          const number=document.createElement('span'); number.textContent=i+1;
          const field=document.createElement('input'); field.type=(recoveryVisible[i] ?? !row.classList.contains('cm-item-hidden'))?'text':'password'; field.value=code; field.placeholder='輸入備援碼';
          field.oninput=()=>{lines[i]=field.value;syncRecovery();};
          const reveal=document.createElement('button'); reveal.type='button'; reveal.className='cm-btn cm-eye-btn';
          function drawReveal(){const masked=field.type==='password'; reveal.innerHTML=`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>${masked?'<path d="m3 3 18 18"/>':''}</svg>`; setTip(reveal,masked?'顯示備援碼':'隱藏備援碼');}
          reveal.onclick=()=>{field.type=field.type==='password'?'text':'password';recoveryVisible[i]=field.type==='text'; const any=[...list.querySelectorAll('input')].some(f=>f.type==='text');row.classList.toggle('cm-item-hidden',!any);updateEye(false);drawReveal();}; drawReveal();
          const cp=document.createElement('button'); cp.type='button'; cp.className='cm-btn cm-copy-item'; cp.innerHTML=copyIcon; setTip(cp,'複製備援碼'); cp.onclick=()=>copyRecovery(field.value);
          const del=document.createElement('button');del.type='button';del.className='cm-btn cm-btn-danger';del.innerHTML=removeIcon;setTip(del,'刪除備援碼');del.onclick=()=>{lines.splice(i,1);recoveryVisible.splice(i,1);drawRecovery();if(mode==='list'&&lines.length>1){row.classList.toggle('cm-item-hidden',![...list.querySelectorAll('input')].some(f=>f.type==='text'));updateEye(false);}syncRecovery();};
          line.append(number,field,reveal,cp,del);list.append(line);
        });
        bulk.style.webkitTextSecurity=row.classList.contains('cm-item-hidden')?'disc':'none';
        const nonempty=lines.map(x=>x.trim()).filter(Boolean);updateRecoveryCount();
      }
      editor.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{
        const next=b.dataset.mode;
        if(next===mode)return;
        // Commit the current indicator position before changing its target.
        const indicator=recoverySwitch.firstElementChild;
        indicator.getBoundingClientRect();
        mode=next;
        if(mode==='bulk') recoveryVisible=lines.map(()=>!row.classList.contains('cm-item-hidden'));
        recoverySwitch.dataset.modeCurrent=mode;
        // Keep the switch mounted; only refresh the editor content.
        drawRecovery();
      });
      bulk.oninput=()=>{lines=bulk.value.split(/\r?\n/);syncRecovery();};
      add.onclick=()=>{lines.push('');drawRecovery();list.lastElementChild?.querySelector('input').focus();syncRecovery();};
      const expiry = document.createElement('div');
      expiry.className='cm-expiry-editor';
      const calIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 10h18"/></svg>';
      const numIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M8 6h8M8 11h2m4 0h2m-8 4h2m4 0h2m-8 4h2m4 0h2"/></svg>';
      const tile=(name,kind)=>`<div class="cm-expiry-tile" data-tile="${kind}"><span>${name}</span><div class="cm-calendar"><div class="cm-calendar-head">—</div><div class="cm-calendar-window"><div class="cm-calendar-day">—</div></div><div class="cm-calendar-foot">—</div></div><div class="cm-calendar-tools"></div></div>`;
      expiry.innerHTML='<div class="cm-expiry-heading"><strong>效期設定</strong><input type="checkbox" class="site-toggle" aria-label="啟用效期"></div>'+tile('設定日期','start')+tile('有效天數','days')+tile('到期日期','end')+`<div class="cm-expiry-band"><div class="cm-expiry-band-track">${['red','orange','yellow','green'].map(x=>`<span data-level="${x}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="m5 12 4 4L19 6"/></svg></span>`).join('')}</div><div class="cm-expiry-band-labels"><span>3 天以下</span><span>4～7 天</span><span>8～14 天</span><span>15 天以上</span></div></div>`;
      row.append(expiry);
      const startTile=expiry.querySelector('[data-tile=start]'), dayTile=expiry.querySelector('[data-tile=days]'), endTile=expiry.querySelector('[data-tile=end]');
      startTile.querySelector('.cm-calendar-tools').innerHTML=`<button type="button" class="cm-calendar-pick" data-tooltip="設定日期" aria-label="設定日期">${calIcon}</button><input type="hidden">`;
      dayTile.querySelector('.cm-calendar-tools').innerHTML=`<button type="button" class="cm-btn cm-calendar-key" data-tooltip="設定有效天數" aria-label="設定有效天數">${numIcon}</button><input type="hidden">`;
      endTile.querySelector('.cm-calendar-tools').innerHTML='<output></output>';
      const dateField=startTile.querySelector('input'),daysField=dayTile.querySelector('input');
      dateField.value=metadata._passwordChangedAt||'';daysField.value=metadata._passwordValidityDays||'';
      const enable=expiry.querySelector('.site-toggle');enable.checked=metadata._passwordExpiryEnabled!==false&&Boolean(dateField.value||daysField.value);row.readExpiry=()=>({date:dateField.value,days:daysField.value,enabled:enable.checked});
      const DAY=86400000;let shown=null, timer=0;
      function paint(tile,head,day,foot){tile.querySelector('.cm-calendar-head').textContent=head;tile.querySelector('.cm-calendar-day').textContent=day;tile.querySelector('.cm-calendar-foot').textContent=foot;}
      function paintDate(tile,ms){if(ms===null){paint(tile,'—','—','—');return;}const d=new Date(ms);paint(tile,d.toISOString().slice(0,7).replace('-',' / '),String(d.getUTCDate()).padStart(2,'0'),'星期'+'日一二三四五六'[d.getUTCDay()]);}
      function paintEnd(ms,dir=0){shown=ms;paintDate(endTile,ms);const now=new Date(),today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());const r=ms===null?null:(ms-today)/DAY;const level=r===null?'':r<=3?'red':r<=7?'orange':r<=14?'yellow':'green';expiry.dataset.state=level;endTile.querySelector('output').textContent=r===null?'—':r<0?'已過期 '+(-r)+' 天':r===0?'今日到期':'剩餘 '+r+' 天';expiry.querySelectorAll('.cm-expiry-band-track span').forEach(el=>el.classList.toggle('active',el.dataset.level===level));}
      let rollToken=0;
      function drawExpiry(animate=false){const token=++rollToken;clearTimeout(timer);const win=endTile.querySelector('.cm-calendar-window');win.querySelectorAll('.cm-roll-next').forEach(e=>e.remove());win.querySelector('.cm-calendar-day').getAnimations?.().forEach(a=>a.cancel());paintDate(startTile,dateField.value?Date.parse(dateField.value+'T00:00:00Z'):null);paint(dayTile,'DAYS',daysField.value||'—','天');const info=enable.checked?expiryInfo(dateField.value,daysField.value):null;const target=info?Date.parse(info.end+'T00:00:00Z'):null;expiry.dataset.enabled=String(enable.checked);expiry.querySelectorAll('.cm-calendar-tools button').forEach(b=>b.disabled=!enable.checked);if(!animate||shown===null||target===null||shown===target||matchMedia('(prefers-reduced-motion: reduce)').matches){paintEnd(target);return;}const dir=Math.sign(target-shown);if(Math.abs(target-shown)>30*DAY)paintEnd(target-dir*30*DAY);function step(){if(token!==rollToken||!expiry.isConnected)return;const next=shown+dir*DAY,old=win.querySelector('.cm-calendar-day'),incoming=old.cloneNode();incoming.classList.add('cm-roll-next');incoming.textContent=String(new Date(next).getUTCDate()).padStart(2,'0');win.append(incoming);const left=Math.abs(target-shown)/DAY,duration=left<=3?70+(3-left)*35:38;const opts={duration,easing:left<=3?'ease-out':'linear',fill:'both'};old.animate([{transform:'translateY(0)'},{transform:`translateY(${-dir*100}%)`}],opts);const anim=incoming.animate([{transform:`translateY(${dir*100}%)`},{transform:'translateY(0)'}],opts);anim.onfinish=()=>{if(token!==rollToken)return;old.getAnimations().forEach(a=>a.cancel());incoming.remove();paintEnd(next);if(shown!==target)requestAnimationFrame(step);};}requestAnimationFrame(step);}
      const onExpiryDate=()=>{if(dateField.value&&!daysField.value)daysField.value='90';drawExpiry(true);cardMark();};
      dateField.addEventListener('change',onExpiryDate);
      enable.onchange=()=>{drawExpiry();cardMark();};
      expiry.addEventListener('expirydaychange',()=>drawExpiry());
      startTile.querySelector('button').onclick=()=>SiteCalendar.open(startTile.querySelector('button'),{value:dateField.value,onConfirm:v=>{dateField.value=v;onExpiryDate();}});
      dayTile.querySelector('button').onclick=()=>SiteCalculator.open(dayTile.querySelector('button'),{value:daysField.value||90,min:1,max:999,onConfirm:v=>{daysField.value=String(v);if(!dateField.value){const d=new Date();dateField.value=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}drawExpiry(true);cardMark();}});
      drawExpiry();
      const motion = document.createElement('div');
      motion.className = 'cm-totp-motion';
      motion.innerHTML = `<div class="cm-totp-option"><span>動畫效果</span><div class="site-switch" role="group" aria-label="動畫效果"><button type="button" data-value="slide"><span>滑動</span></button><button type="button" data-value="flip"><span>翻牌</span></button></div></div><div class="cm-totp-option cm-totp-direction"><span>翻牌方向</span><div class="site-switch" role="group" aria-label="翻牌方向"><button type="button" data-value="up"><span>↑ 向上</span></button><button type="button" data-value="down"><span>↓ 向下</span></button></div></div>`;
      row.append(motion);
      let effect = metadata._totpEffect === 'flip' ? 'flip' : 'slide';
      let direction = metadata._totpDirection === 'up' ? 'up' : 'down';
      let speed = metadata._totpSpeed == null ? 480 : Number(metadata._totpSpeed)>=50 ? Math.min(1500,Number(metadata._totpSpeed)) : Math.round(1300*Math.pow(.72,(Number(metadata._totpSpeed)||5)-1)/10)*10;
      let stagger=Math.max(0,Math.min(1500,Number(metadata._totpStagger??150)||0));
      let extra=metadata._totpExtra===true;
      const curves={single:window.SiteTotpCurve?.normalize(metadata._totpCurves?.single)||[69,10,100,22,75],extra:window.SiteTotpCurve?.normalize(metadata._totpCurves?.extra,true)||[18,9,100,10,85]};
      let settingsOpen = false; let advancedOpen=false;
      const gear = document.createElement('button'); gear.type='button'; gear.className='cm-btn cm-totp-gear'; gear.title='更多設定'; gear.setAttribute('aria-label',gear.title); gear.innerHTML='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/></svg>'; eye.before(gear);
      motion.insertAdjacentHTML('beforeend', '<div class="cm-totp-option cm-totp-speed"><span>基準翻牌時間</span><span>快</span><input type="range" min="50" max="1500" step="10" aria-label="基準翻牌時間"><span>慢</span><output></output></div><div class="cm-totp-demo" hidden><div class="cm-totp-demo-board"></div><button type="button" class="cm-btn cm-totp-replay" data-tooltip="重播動畫" aria-label="重播動畫"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5l12 7-12 7z"/></svg></button></div>');
      motion.querySelector('.cm-totp-direction').insertAdjacentHTML('afterend','<div class="cm-totp-option cm-totp-extra"><span>額外翻轉一輪</span><div class="site-switch" role="group" aria-label="額外翻轉一輪"><button type="button" data-value="off"><span>關閉</span></button><button type="button" data-value="on"><span>開啟</span></button></div></div>');
      const range=motion.querySelector('input'); range.value=speed;
      const speedRow=motion.querySelector('.cm-totp-speed');motion.append(speedRow);
      motion.insertAdjacentHTML('beforeend','<div class="cm-totp-option cm-totp-speed cm-totp-stagger"><span>翻牌錯開時間</span><input type="range" min="0" max="1500" step="5" aria-label="翻牌錯開時間"><output></output></div>');
      const staggerRow=motion.querySelector('.cm-totp-stagger'), staggerRange=staggerRow.querySelector('input');staggerRange.value=stagger;staggerRange.oninput=()=>{stagger=Number(staggerRange.value);staggerRow.querySelector('output').textContent=stagger+' ms';cardMark();};staggerRange.onchange=()=>playDemo();
      const demo=motion.querySelector('.cm-totp-demo');
      const playDemo=()=>window.totpPreviewMotion?.(demo.querySelector(".cm-totp-demo-board"),direction,speed,effect,stagger,extra,curves);
      range.oninput=()=>{speed=Number(range.value);motion.querySelector('output').textContent=speed+' ms';cardMark();};
      const resetIcon='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 1 3 6.7M3 4v8h8"/></svg>';
      function addTimeReset(container, field, value, label){
        const btn=document.createElement('button');btn.type='button';btn.className='cm-btn cm-totp-time-reset';btn.dataset.tooltip=label;btn.setAttribute('aria-label',label);btn.innerHTML=resetIcon;container.append(btn);
        const sync=()=>{btn.disabled=Number(field.value)===value;};
        field.addEventListener('input',sync);btn.onclick=()=>{field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));};sync();
      }
      addTimeReset(speedRow,range,480,'恢復預設基準翻牌時間 480 ms');
      addTimeReset(staggerRow,staggerRange,150,'恢復預設翻牌錯開時間 150 ms');
      const loopIcon=n=>`<svg width="24" height="24" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M25 11 A10 10 0 1 0 26 19 M25 4 V11 H18"/><path d="${n===0?'M13 12h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2Z':'M13 14l3-2v8m-3 0h6'}"/></svg>`;
      const curveGear=gear.cloneNode(true);curveGear.removeAttribute('title');curveGear.className='cm-btn cm-totp-time-reset';curveGear.dataset.tooltip='翻牌速度曲線';curveGear.setAttribute('aria-label','翻牌速度曲線');speedRow.append(curveGear);
      curveGear.onclick=()=>{
        if(curveGear.getAttribute('aria-pressed')==='true'){document.querySelector('.site-picker-dialog')?.close();return;}
        const api=window.SiteTotpCurve;if(!api||!window.SitePicker)return;
        window.SitePicker.panel(curveGear,'翻牌速度曲線','<svg viewBox="0 0 24 24"><path d="M2 3v18h20M4 5l5 12h7l5-12"/></svg>',(body,panel)=>{
          panel.classList.add('cm-curve-picker');let mode=extra?'extra':'single';let count=extra?19:9;
          const draft={single:[...curves.single],extra:[...curves.extra]};
          body.innerHTML=`<div class="site-switch cm-curve-mode" role="group"><button type="button" data-value="single" data-tooltip="單趟" aria-label="單趟"><span>${loopIcon(0)}</span></button><button type="button" data-value="extra" data-tooltip="額外翻轉一輪" aria-label="額外翻轉一輪"><span>${loopIcon(1)}</span></button></div><svg class="cm-curve-graph" viewBox="0 0 340 150" aria-label="翻牌相對速度設定（0% 為基準速度）"></svg><div class="cm-curve-controls"></div><div class="cm-curve-bars"></div><div class="cm-curve-summary"><label>測試張數 <select></select></label><output></output><button type="button" data-play aria-label="播放" data-tooltip="播放">▶</button><button type="button" data-reset aria-label="重設曲線" data-tooltip="重設曲線">${resetIcon}</button></div><div class="cm-totp-demo-board cm-curve-preview"></div>`;
          const graph=body.querySelector('.cm-curve-graph'), controls=body.querySelector('.cm-curve-controls'), select=body.querySelector('select');
          const labels=['起始速度','最高速度','結束速度','加速完成位置','開始減速位置'];
          controls.innerHTML=labels.map((l,i)=>`<label>${l}<input type="range" min="5" max="100" step="1" data-i="${i}"><output></output></label>`).join('');
          function options(){select.innerHTML=Array.from({length:mode==='extra'?10:9},(_,i)=>`<option>${i+(mode==='extra'?10:1)}</option>`).join('');select.value=count;}
          const toSpeed=t=>100- t; const toTime=v=>100-v;
          function draw(){const p=draft[mode],vals=api.durations(speed,count,mode==='extra',draft);controls.querySelectorAll('input').forEach((el,i)=>{el.min=i<3?0:i===4?p[3]+5:5;el.max=i<3?95:i===3?p[4]-5:95;el.value=i<3?toSpeed(p[i]):p[i];el.nextElementSibling.textContent=el.value+'%';});
            graph.innerHTML=[0,25,50,75,100].map(y=>`<path d="M32 ${125-y}H325" stroke="currentColor" opacity=".15" stroke-dasharray="3 4"/><text x="27" y="${129-y}" text-anchor="end">${y}%</text>`).join('')+`<polyline fill="none" stroke="var(--accent)" stroke-width="2.5" points="${Array.from({length:101},(_,i)=>`${32+i*2.93},${125-toSpeed(api.ratio(i,p))}`).join(' ')}"/>`+[[0,p[0]],[p[3],p[1]],[p[4],p[1]],[100,p[2]]].map(([x,y],i)=>`<circle data-point="${i}" cx="${32+x*2.93}" cy="${125-toSpeed(y)}" r="6" fill="var(--accent)"/><text x="${32+x*2.93}" y="${114-toSpeed(y)}" text-anchor="middle">${'ABCD'[i]}</text>`).join('');
            body.querySelector('.cm-curve-bars').innerHTML=vals.map(v=>`<div title="${v} ms"><i style="height:${Math.max(2,v/speed*48)}px"></i><small>${v}</small></div>`).join('');body.querySelector('.cm-curve-summary output').textContent=vals.reduce((a,b)=>a+b,0)+' ms';body.querySelector('[data-reset]').disabled=JSON.stringify(p)===JSON.stringify(api.normalize(null,mode==='extra'));}
          controls.oninput=e=>{const i=Number(e.target.dataset.i);if(!Number.isInteger(i))return;draft[mode][i]=i<3?toTime(Number(e.target.value)):Number(e.target.value);draw();};
          let point=null;graph.onpointerdown=e=>{if(!e.target.hasAttribute('data-point'))return;point=Number(e.target.dataset.point);graph.setPointerCapture(e.pointerId);e.preventDefault();};graph.onpointermove=e=>{if(point===null)return;const r=graph.getBoundingClientRect(),x=Math.round(((e.clientX-r.left)*340/r.width-32)/2.93),y=toTime(Math.max(0,Math.min(95,Math.round(125-(e.clientY-r.top)*150/r.height))));const p=draft[mode];if(point===0)p[0]=y;if(point===3)p[2]=y;if(point===1){p[1]=y;p[3]=Math.max(5,Math.min(p[4]-5,x));}if(point===2){p[1]=y;p[4]=Math.max(p[3]+5,Math.min(95,x));}draw();};graph.onpointerup=graph.onpointercancel=()=>point=null;
          SiteSwitch.bind(body.querySelector('.site-switch'),mode,v=>{mode=v;count=v==='extra'?19:9;options();draw();});select.onchange=()=>{count=Number(select.value);draw();};body.querySelector('[data-reset]').onclick=()=>{draft[mode]=api.normalize(null,mode==='extra');draw();};body.querySelector('[data-play]').onclick=()=>window.totpPreviewMotion?.(body.querySelector('.cm-curve-preview'),direction,speed,'flip',stagger,mode==='extra',draft);
          options();draw();return ()=>{curves.single=[...draft.single];curves.extra=[...draft.extra];cardMark();panel.close();};
        });
      };
      range.onchange=playDemo; demo.querySelector('button').onclick=playDemo;
      function alignSettings(){
        const panel=[editor,expiry,motion].find(p=>!p.hidden);
        if(!panel||!row.isConnected)return;
        const g=gear.getBoundingClientRect(),p=panel.getBoundingClientRect();
        panel.style.setProperty('--cm-pointer-x',`${g.left+g.width/2-p.left}px`);
      }
      for(const panel of [editor,expiry,motion])panel.classList.add('cm-settings-panel');
      const resizeSettings=new ResizeObserver(alignSettings);resizeSettings.observe(row);
      gear.onclick=()=>{window.SiteTooltip?.hide?.();if(row.dataset.kind==='totp'){settingsOpen=!settingsOpen;drawMotion();if(settingsOpen)playDemo();alignSettings();return;}advancedOpen=!advancedOpen;if(!advancedOpen&&row.dataset.kind==='recovery'&&lines.filter(x=>x.trim()).length>1){row.classList.add('cm-item-hidden');updateEye();}updateAdvanced();alignSettings();};
      const [effectSwitch, directionSwitch, extraSwitch] = motion.querySelectorAll('.site-switch');
      function drawMotion() {
        effectControl.setValue(effect);
        directionControl.setValue(direction);
        extraControl.setValue(extra?'on':'off'); motion.querySelector('.cm-totp-extra').hidden=effect!=='flip';
        motion.querySelector('.cm-totp-direction').hidden = effect !== 'flip';
        motion.querySelector('.cm-totp-speed').hidden = effect !== 'flip'; staggerRow.hidden=effect!=='flip';staggerRow.querySelector('output').textContent=stagger+' ms'; demo.hidden=false; motion.querySelector('output').textContent=speed+' ms';
        motion.hidden = row.dataset.kind !== 'totp' || !settingsOpen; gear.setAttribute('aria-expanded',String(settingsOpen));
      }
      const effectControl = SiteSwitch.bind(effectSwitch, effect, value => {
        effect = value; drawMotion(); playDemo(); cardMark();
      });
      const directionControl = SiteSwitch.bind(directionSwitch, direction, value => {
        direction = value; drawMotion(); playDemo(); cardMark();
      });
      const extraControl=SiteSwitch.bind(extraSwitch,extra?'on':'off',value=>{extra=value==='on';drawMotion();playDemo();cardMark();});
      row.readTotpMotion = () => ({effect,direction,speed,stagger,extra,curves});
      drawMotion();
      const copy = row.querySelector('.cm-copy-item');
      copy.disabled = !input.value;
      input.addEventListener('input', () => { if(row.dataset.kind==='recovery'&&!input.hidden){lines=[input.value];if(advancedOpen)drawRecovery();syncRecovery();}copy.disabled = row.dataset.kind==='recovery'?!lines.some(x=>x.trim()):!input.value; });
      copy.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(row.dataset.kind==='recovery'?lines.filter(Boolean).join('\n'):input.value);
          showToast('已複製項目值');
        } catch (_) {
          showToast('無法複製項目值');
        }
      });
      function refreshRecoverySummary(){
        if(row.dataset.kind!=='recovery')return;
        const codes=lines.map(x=>x.trim()).filter(Boolean),multi=codes.length>1;
        input.hidden=multi;eye.hidden=false;recoverySummary.hidden=!multi;
        recoverySummary.querySelector('.cm-recovery-count').textContent=`共 ${codes.length} 組備援碼`;
        if(document.activeElement!==input)input.value=multi?'':codes[0]||'';copy.disabled=!codes.length;setTip(copy,multi?'整批複製備援碼':'複製備援碼');
        alignSettings();
      }
      function updateAdvanced(){
        const k=row.dataset.kind, recovery=k==='recovery';
        expiry.hidden=k!=='key'||!advancedOpen;
        editor.hidden=!recovery||!advancedOpen;
        
        gear.setAttribute('aria-expanded',String(k==='totp'?settingsOpen:advancedOpen));
        recoverySummary.hidden=true;
        if(recovery){
          const codes=lines.map(x=>x.trim()).filter(Boolean);
          const multi=codes.length>1;
          input.hidden=multi;
          eye.hidden=false;
          copy.hidden=false;
          recoverySummary.hidden=!multi;
          recoverySummary.querySelector('.cm-recovery-count').textContent=`共 ${codes.length} 組備援碼`;
          if(!multi)input.value=codes[0]||'';
          else input.value='';
          if(advancedOpen)drawRecovery();
          copy.disabled=!codes.length;
          setTip(copy,multi?'整批複製備援碼':'複製備援碼');
        }
      }
      function updateKind() {
        const current = row.dataset.kind;
        renderTypeChange(kindButton, key, current, false);
        input.placeholder = current === 'recovery' ? '輸入備援碼' : '值';
        setTip(copy,'複製項目值');
        copy.hidden = false;
        eye.hidden = false;
        row.querySelector(':scope > .cm-btn-danger').innerHTML = current === 'recovery' ? '×' : removeIcon;
        input.hidden = false;
        editor.hidden = current !== 'recovery';
        expiry.hidden = current !== 'key';
        gear.hidden = !['totp','key','recovery'].includes(current); settingsOpen=false; advancedOpen=false; drawMotion(); gear.removeAttribute('title');gear.dataset.tooltip=current==='key'?'金鑰效期設定':current==='recovery'?'備援碼設定':'更多設定';updateAdvanced();
        row.classList.toggle('cm-totp-row', current === 'totp');
        row.classList.toggle('cm-expiry-row',current==='key');
        row.classList.toggle('cm-recovery-row',current === 'recovery');
        if(current === 'recovery') drawRecovery();
        const label = itemTypes.get(current) || current;
        const original = key && key !== current ? (itemTypes.get(key) || key) + ' → ' : '';
        kindButton.setAttribute('aria-label', '變更類型：' + original + label);
      }
      updateKind();
      kindButton.addEventListener('click', () => {
        openTypePicker(kindButton, key, row.dataset.kind, next => {
          if(next === 'recovery' && row.dataset.kind !== 'recovery') lines = input.value ? [input.value] : [];
          row.dataset.kind = next;
          if(next==='key'||next==='totp') row.classList.add('cm-item-hidden');
          updateKind(); updateEye();
          cardMark();
        });
      });

      function updateEye(redraw=true) {
        const masked = row.classList.contains('cm-item-hidden');
        input.type = masked ? 'password' : 'text';
        if(row.dataset.kind === 'recovery' && redraw){recoveryVisible=lines.map(()=>!masked);drawRecovery();}
        eye.innerHTML = `
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>
            ${masked ? '<path d="m3 3 18 18"/>' : ''}
          </svg>`;
        const label = '隱藏項目值';
        setTip(eye,masked ? '顯示項目值' : label);
        eye.setAttribute('aria-pressed', String(masked));
      }
      updateEye();
      eye.addEventListener('click', () => {
        const masked = row.classList.toggle('cm-item-hidden');
        if (!masked && row.dataset.kind === 'recovery' && lines.filter(x=>x.trim()).length > 1 && !advancedOpen) {
          advancedOpen = true;
          updateAdvanced();
        }
        updateEye();
        alignSettings();
        cardMark();
      });

      const remove = row.querySelector(':scope > .cm-btn-danger');
      setTip(remove,'刪除項目');
      remove.addEventListener('click', () => {
        const group = row.closest('.cm-group');
        if (!originalGroups.get(group)?.items.has(row)) {
          row.remove();
          cardMark();
          refreshGroupNav();
          group.querySelector('.cm-add-item').focus();
          return;
        }
        const deleted = row.classList.toggle('cm-item-deleted');
        kindButton.disabled = input.disabled = eye.disabled = deleted;
        editor.inert = expiry.inert = motion.inert = deleted; gear.disabled=deleted;
        copy.disabled = deleted || (row.dataset.kind==='recovery'?!lines.some(x=>x.trim()):!input.value);
        if (deleted) remove.textContent = '復原';
        else remove.innerHTML = row.dataset.kind === 'recovery' ? '×' : removeIcon;
        setTip(remove,deleted ? '復原刪除' : '刪除項目');
        cardMark();
        refreshGroupNav();
      });

      return row;
    }

    function createGroup(groupData) {
      var group = document.createElement('div');
      group.className = 'cm-group';
      group.innerHTML = `
        <div class="cm-group-header">
          <div class="cm-group-heading">
            <label>${resolveIcon('bookmarkViewList',null,18)}<span>項目：</span><input type="text" placeholder="未命名群組" aria-label="群組名稱" class="cm-group-name"></label>
            <button type="button" class="cm-btn cm-rename-group" aria-label="編輯群組名稱" title="編輯群組名稱">${resolveIcon('edit')}</button>
          </div>
          <div class="cm-group-actions">
            <button class="cm-btn cm-sort-group cm-icon-only" data-tooltip="排序項目" aria-label="排序項目">${resolveIcon('sort',null,16)}</button>
            <button class="cm-btn cm-btn-danger cm-remove-group">刪除群組</button>
          </div>
        </div>
        <div class="cm-items"></div>
        <button type="button" class="cm-btn cm-add-item cm-icon-only" data-tooltip="新增項目" aria-label="新增項目" style="margin-top:4px"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button>`;

      var nameInput = group.querySelector('.cm-group-name');
      group.querySelector('.cm-rename-group').addEventListener('click', () => {
        nameInput.focus();
        nameInput.select();
      });
      var itemsContainer = group.querySelector('.cm-items');
      var addItemBtn = group.querySelector('.cm-add-item');
      var removeGroupBtn = group.querySelector('.cm-remove-group');

      if (groupData && groupData.name) {
        nameInput.value = groupData.name;
      }

      if (groupData && groupData.item && groupData.item.length > 0) {
        groupData.item.forEach(function (it) {
          var isHidden = !!it._hidden;
          if (it.guide) {
            itemsContainer.appendChild(createItemRow('guide', it.guide, isHidden));
          } else if (it.modal === 'wsl' || it.modal === 'cicd') {
            itemsContainer.appendChild(createItemRow('guide', it.modal, isHidden));
          } else if (it.modal) {
            itemsContainer.appendChild(createItemRow('modal', it.modal, isHidden));
          } else {
            var keys = Object.keys(it).filter(function(k) { return !k.startsWith('_'); });
            keys.forEach(function (k) {
              itemsContainer.appendChild(createItemRow(k, it[k], isHidden, it._cardShareItemId, it));
            });
          }
        });
      }

      addItemBtn.addEventListener('click', function () {
        const row = createItemRow();
        itemsContainer.appendChild(row);
        row.querySelector('input').focus();
        cardMark();
        refreshGroupNav();
      });

      removeGroupBtn.addEventListener('click', function () {
        if (!originalGroups.has(group)) {
          group.remove();
          activeGroup = null;
          activeBasicField = null;
          cardMark();
          refreshGroupNav();
          groupNav.querySelector('[aria-current="true"]')?.focus();
          return;
        }
        const deleted = group.classList.toggle('cm-group-deleted');
        group.querySelectorAll('.cm-group-heading, .cm-sort-group, .cm-items, .cm-add-item').forEach(element => {
          element.inert = deleted;
        });
        removeGroupBtn.textContent = deleted ? '復原群組' : '刪除群組';
        cardMark();
        refreshGroupNav();
      });

      group.querySelector('.cm-sort-group').addEventListener('click', function () {
        openSortPopup(itemsContainer, '.cm-item-row:not(.cm-item-deleted)', function(row) {
          var inp = row.querySelector('input');
          var type = itemTypes.get(row.dataset.kind) || row.dataset.kind;
          var val = row.dataset.kind === 'recovery' ? '備援碼' : row.classList.contains('cm-item-hidden') ? '已隱藏' : (inp ? inp.value : '');
          if (val.length > 30) val = val.substring(0, 30) + '…';
          return { type: type, val: val };
        }, '排序項目');
      });

      return group;
    }

    function openSortPopup(container, childSelector, getLabelFn, title, onApply, settingsOnly=false) {
      var rows = Array.from(container.querySelectorAll(':scope > ' + childSelector));
      if (rows.length < 2) { showToast('項目不足，無需排序'); return; }

      var order = rows.map(function(_, i) { return i; });
      var pending = [];
      var dragSrcIdx = null;

      var bg = document.createElement('dialog');
      bg.className = 'app-dialog';
      bg.setAttribute('aria-labelledby', 'cmSortTitle');
      var popup = document.createElement('div');
      popup.className = 'cm-sort-popup app-dialog-panel-medium';
      popup.innerHTML = `
        <header class="app-modal-header">
            <span class="app-modal-header-icon" aria-hidden="true">${resolveIcon('sort',null,22)}</span>
            <div class="app-modal-header-info">
              <h2 id="cmSortTitle" class="app-modal-header-title">${AppUtils.escHtml(title || '排序')}</h2>
  
            </div>
            <button type="button" class="app-modal-header-close" aria-label="關閉"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
          </header>
        <div class="app-dialog-body"><div class="cm-sort-list"></div></div>
        <footer class="app-dialog-footer">
          <button type="button" class="btn-reset" id="cmSortReset">重置</button>
          <button type="button" class="btn-confirm" id="cmSortApply">套用</button>
        </footer>`;
      bg.appendChild(popup);
      document.body.appendChild(bg);

      var listEl = popup.querySelector('.cm-sort-list');

      function render() {
        listEl.innerHTML = '';
        order.forEach(function(origIdx, pos) {
          var info = getLabelFn(rows[origIdx]);
          var selected = pending.indexOf(origIdx) !== -1;
          var el = document.createElement('div');
          el.className = 'cm-sort-row' + (selected ? ' selected' : '');
          el.draggable = true;
          el.dataset.idx = origIdx;
          var num = selected ? (pending.indexOf(origIdx) + 1) : (pos + 1);
          el.innerHTML = '<div class="cm-sort-num">' + num + '</div><div class="cm-sort-label">' + AppUtils.escHtml(info.val || '(空)') + '</div><div class="cm-sort-type">' + info.type + '</div>';

          el.addEventListener('click', function() {
            var p = pending.indexOf(origIdx);
            if (p === -1) pending.push(origIdx);
            else pending.splice(p, 1);
            render();
          });

          el.addEventListener('dragstart', function(e) {
            dragSrcIdx = order.indexOf(origIdx);
            e.dataTransfer.effectAllowed = 'move';
          });
          el.addEventListener('dragover', function(e) {
            e.preventDefault();
            listEl.querySelectorAll('.cm-sort-row').forEach(function(r) { r.classList.remove('drag-over'); });
            el.classList.add('drag-over');
          });
          el.addEventListener('drop', function(e) {
            e.preventDefault();
            el.classList.remove('drag-over');
            var dropIdx = order.indexOf(origIdx);
            if (dragSrcIdx !== null && dragSrcIdx !== dropIdx) {
              var moved = order.splice(dragSrcIdx, 1)[0];
              order.splice(dropIdx, 0, moved);
              pending = [];
              render();
            }
            dragSrcIdx = null;
          });
          el.addEventListener('dragend', function() {
            listEl.querySelectorAll('.cm-sort-row').forEach(function(r) { r.classList.remove('drag-over'); });
            dragSrcIdx = null;
          });

          listEl.appendChild(el);
        });
      }

      render();

      function closeSortPopup() {
        ModalManager.closeDialog(bg);
        bg.remove();
      }

      popup.querySelector('.app-modal-header-close').addEventListener('click', closeSortPopup);
      bg.addEventListener('click', function(e) { if (e.target === bg) closeSortPopup(); });
      ModalManager.showDialog(bg, closeSortPopup);

      popup.querySelector('#cmSortReset').addEventListener('click', function() {
        order = rows.map(function(_, i) { return i; });
        pending = [];
        render();
      });

      popup.querySelector('#cmSortApply').addEventListener('click', function() {
        var finalOrder = pending.length > 0 ? pending : order;
        const chosen = new Set(finalOrder);
        const sorted = finalOrder.map(index => rows[index]).concat(rows.filter((_, index) => !chosen.has(index)));
        const sortable = new Set(rows);
        const children = Array.from(container.children);
        let next = 0;
        container.replaceChildren(...children.map(child => sortable.has(child) ? sorted[next++] : child));
        if(onApply) onApply();
        if(!settingsOnly){cardMark(); refreshGroupNav();}
        closeSortPopup();
      });
    }

    // ── 5. Reset form ──────────────────────────────────────────────
    function setEnvironment(value) {
      ensureEnv(value);
      renderEnvs(value);

    }

    function resetForm() {
      iconValue = '';
      updateIconPreview();
      pasteArea.textContent = 'Ctrl+V 貼上圖片，或點擊選擇檔案';
      setEnvironment(envs[0]?.name || '');
      titleInput.value = '';
      groupsDiv.innerHTML = '';
    }

    // ── 6. Populate form from card data ────────────────────────────
    function populateForm(card) {
      iconValue = card.icon || '';
      if (iconValue) {
        pasteArea.textContent = '已貼上自訂圖片';
      } else {
        pasteArea.textContent = 'Ctrl+V 貼上圖片，或點擊選擇檔案';
      }
      updateIconPreview();
      setEnvironment(card.type);
      titleInput.value = card.title || '';
      groupsDiv.innerHTML = '';

      if (card.itemlist && card.itemlist.length > 0) {
        card.itemlist.forEach(function (g) {
          groupsDiv.appendChild(createGroup(g));
        });
      }
    }

    // ── 7. Build card object from form ─────────────────────────────
    function buildCardFromForm() {
      var card = {
        icon: iconValue,
        title: titleInput.value.trim(),
        type: environmentInputs.find(option => option.checked).value,
        itemlist: []
      };

      for (const snapshot of readGroups().values()) {
        card.itemlist.push({ name: snapshot.name, item: Array.from(snapshot.items.values()) });
      }

      return card;
    }

    function readGroups() {
      const groups = new Map();
      groupsDiv.querySelectorAll('.cm-group:not(.cm-group-deleted)').forEach(group => {
        const name = group.querySelector('.cm-group-name').value.trim() || '未命名';
        const items = new Map();
        group.querySelectorAll('.cm-item-row:not(.cm-item-deleted)').forEach(row => {
          const key = row.dataset.kind;
          const value = row.querySelector(':scope > input').value.trim();
          const expiry = key === 'key' ? row.readExpiry() : null;
          if (!value && key !== 'recovery' && !(expiry && (expiry.date || expiry.days))) return;
          const item = key === 'modal' ? { [value]: value, modal: value } : { [key]: key === 'recovery' ? JSON.stringify(row.readRecovery()) : value };
          if (key === 'recovery' && !row.readRecovery().length) return;
          if (['key','totp','recovery'].includes(key) ? row.dataset.cardHidden === 'true' : row.classList.contains('cm-item-hidden')) item._hidden = true;
          if (row.dataset.shareItemId && row.dataset.shareItemKind === key) item._cardShareItemId = row.dataset.shareItemId;
          if(expiry) {const e=expiry; if(!e.enabled)item._passwordExpiryEnabled=false; if(e.date)item._passwordChangedAt=e.date; if(Number.isInteger(Number(e.days))&&Number(e.days)>0&&Number(e.days)<=36500)item._passwordValidityDays=Number(e.days);}
          if (key === 'totp') {
            const m = row.readTotpMotion();
            item._totpEffect = m.effect; item._totpCurves={single:[...m.curves.single],extra:[...m.curves.extra]};
            item._totpDirection = m.direction;
            item._totpSpeed = m.speed; item._totpStagger=m.stagger; if(m.extra)item._totpExtra=true;
          }
          items.set(row, item);
        });
        groups.set(group, { name, items });
      });
      return groups;
    }

    function describeChanges(card) {
      const sections = { 新增: [], 修改: [], 刪除: [], 排序: [] };
      const current = readGroups();
      const original = JSON.parse(originalCard);
      const itemKind = item => item.modal ? 'modal' : Object.keys(item).find(key => !key.startsWith('_'));
      const typeLabel = key => itemTypes.get(key) || key;
      const itemPath = (name, item) => '群組「' + name + '」 / ' + typeLabel(itemKind(item));
      const formatValue = (kind, value) => {
        if (!value) return '（空白）';
        if (kind !== 'link') return value;
        try {
          const url = new URL(value);
          url.username = '';
          url.password = '';
          if (url.search) url.search = '?…';
          if (url.hash) url.hash = '#…';
          return url.href;
        } catch {
          return '（相對或無效網址）';
        }
      };
      const listItems = (section, name, items) => {
        items.forEach(item => sections[section].push(itemPath(name, item)));
      };
      function reordered(before, after) {
        const retained = [...before.keys()].filter(key => after.has(key));
        return [...after.keys()].filter(key => before.has(key)).some((key, index) => key !== retained[index]);
      }

      if (editingIdx === null) sections.新增.push('卡片「' + card.title + '」');
      else {
        if (original.title !== card.title) sections.修改.push('卡片名稱：' + original.title + ' → ' + card.title);
        if (original.type !== card.type) sections.修改.push('環境：' + original.type + ' → ' + card.type);
        if (original.icon !== card.icon) sections.修改.push('卡片圖示');
      }
      if (reordered(originalGroups, current)) sections.排序.push('群組順序：' + [...originalGroups.values()].map(group => group.name).join('、') + ' → ' + [...current.values()].map(group => group.name).join('、'));

      current.forEach(({ name, items }, group) => {
        const before = originalGroups.get(group);
        if (!before) {
          sections.新增.push('群組「' + name + '」');
          listItems('新增', name, items);
          return;
        }
        if (before.name !== name) sections.修改.push('群組名稱：' + before.name + ' → ' + name);
        if (reordered(before.items, items)) sections.排序.push('群組「' + name + '」 / 項目順序已調整');
        items.forEach((item, row) => {
          const old = before.items.get(row);
          const path = itemPath(name, item);
          if (!old) {
            sections.新增.push(path + '：新增項目');
            return;
          }
          const oldKind = itemKind(old);
          const kind = itemKind(item);
          if (oldKind !== kind) {
            sections.修改.push({ path, detail: '類型：' + typeLabel(oldKind) + ' → ' + typeLabel(kind) });
          } else if (old[kind] !== item[kind]) {
            const detail = ['link', 'modal', 'guide'].includes(kind)
              ? '內容：' + formatValue(kind, old[kind]) + ' → ' + formatValue(kind, item[kind])
              : '內容已變更';
            sections.修改.push({ path, detail });
          }
          if(old._totpEffect!==item._totpEffect||old._totpDirection!==item._totpDirection||old._totpSpeed!==item._totpSpeed||old._totpStagger!==item._totpStagger||Boolean(old._totpExtra)!==Boolean(item._totpExtra)) sections.修改.push({path,detail:'TOTP 動畫設定已變更'});
          if (kind === 'totp' && oldKind === 'totp') {
            for (const mode of ['single','extra']) {
              const beforeCurve = old._totpCurves?.[mode];
              const afterCurve = item._totpCurves?.[mode];
              if (JSON.stringify(beforeCurve) === JSON.stringify(afterCurve)) continue;
              const labels = ['起始速度','最高速度','結束速度','加速完成位置','開始減速位置'];
              const details = labels.flatMap((label,i) => {
                const a=beforeCurve?.[i], b=afterCurve?.[i];
                if(a===b)return [];
                const fmt=v=>v==null?'未設定':(i<3?100-v:v)+'%';
                return [label+'：'+fmt(a)+' → '+fmt(b)];
              });
              sections.修改.push({path,detail:'TOTP－翻牌速度曲線（'+(mode==='single'?'單趟':'額外一輪')+'）：'+details.join('、')});
            }
          }
          if(old._passwordExpiryEnabled!==item._passwordExpiryEnabled||old._passwordChangedAt!==item._passwordChangedAt||old._passwordValidityDays!==item._passwordValidityDays) sections.修改.push({path,detail:'密碼效期已變更'});
          if (Boolean(old._hidden) !== Boolean(item._hidden)) {
            sections.修改.push({ path, detail: '顯示狀態：' + (old._hidden ? '隱藏 → 顯示' : '顯示 → 隱藏') });
          }
        });
        before.items.forEach((item, row) => {
          if (!items.has(row)) sections.刪除.push(itemPath(name, item));
        });
      });
      originalGroups.forEach(({ name, items }, group) => {
        if (current.has(group)) return;
        sections.刪除.push('群組「' + name + '」');
        listItems('刪除', name, items);
      });
      return Object.entries(sections).filter(([, entries]) => entries.length);
    }

    // ── 8. Edit guard ────────────────────────────────────────────
    var cardEdited = false;
    let originalCard = '';
    let originalGroups = new Map();

    function updateDraftPreview(card) {
      if (draftPanel.hidden) return;
      const cardNode = renderCard(card, true);
      draftPreview.replaceChildren(cardNode);
      highlightDraftSelection();
    }

    function cardMark() {
      const card = buildCardFromForm();
      updateDraftPreview(card);
      const changed = JSON.stringify(card) !== originalCard;
      if (changed === cardEdited) return;
      cardEdited = changed;
      saveBtn.disabled = !changed;
      if (changed) markEdited(titleEl);
      else clearEdited(titleEl);
      editStatus.textContent = changed ? '尚未儲存' : '';
    }

    function resetCardEdited() {
      const settings = window.plugins['card-setting'];
      draftPanel.hidden = settings?.showPreview() === false;
      draftPanel.open = settings?.openPreviewByDefault?.() !== false;
      activeBasicField = null;
      const card = buildCardFromForm();
      originalCard = JSON.stringify(card);
      updateDraftPreview(card);
      originalGroups = readGroups();
      for (const group of originalGroups.values()) {
        for (const [row,item] of group.items) group.items.set(row, JSON.parse(JSON.stringify(item)));
      }
      saveBtn.disabled = true;
      cardEdited = false;
      clearEdited(titleEl);
      editStatus.textContent = '';
    }

    titleInput.addEventListener('input', ()=>{cardMark();refreshGroupNav();});


    function closeModal() {
      confirmLeave(cardEdited, function() {
        cardEdited = false;
        clearEdited(titleEl);
        ModalManager.closeDialog(modalBg);
      });
    }
    modalBg.addEventListener('click', function(e) { if (e.target === modalBg) closeModal(); });
    document.getElementById('cardMgrCloseBtn').addEventListener('click', closeModal);
    document.getElementById('cmCancelBtn').addEventListener('click', closeModal);

    // ── 9. Open modal (add mode) ───────────────────────────────────
    function openAddModal() {
      editorCollapsed = false;
      editingIdx = null;
      resetForm();
      activeGroup = null;
      groupSearch.value = '';
      refreshGroupNav();
      resetCardEdited();
      titleEl.textContent = '新增卡片';
      subtitleEl.textContent = '設定卡片名稱與類型，再新增群組和站台項目。';
      modalBg.querySelector('.app-modal-header-icon').innerHTML = resolveIcon('add');
      clearEdited(titleEl);
      ModalManager.showDialog(modalBg, closeModal);
    }

    // ── 10. Open modal (edit mode) ──────────────────────────────────
    function openEditModal(oneBasedIdx) {
      var dataIdx = oneBasedIdx - 1;
      if (dataIdx < 0 || dataIdx >= data.length) return;
      editorCollapsed = narrowEditor.matches;
      editingIdx = dataIdx;
      populateForm(data[dataIdx]);
      activeGroup = groupsDiv.firstElementChild;
      groupSearch.value = '';
      refreshGroupNav();
      resetCardEdited();
      titleEl.textContent = '編輯卡片';
      subtitleEl.textContent = '修改卡片資料，或調整群組和站台項目。';
      modalBg.querySelector('.app-modal-header-icon').innerHTML = resolveIcon('edit');
      clearEdited(titleEl);
      ModalManager.showDialog(modalBg, closeModal);
    }

    // ── 11. Add group / sort groups buttons ──────────────────────────
    groupsDiv.addEventListener('input', event => {
      cardMark();
      if (event.target.matches('.cm-group-name')) refreshGroupNav();
    });
    groupsDiv.addEventListener('change', cardMark);
    addGroupBtn.addEventListener('click', function () {
      editorCollapsed = false;
      activeGroup = createGroup();
      groupsDiv.appendChild(activeGroup);
      groupSearch.value = '';
      cardMark();
      refreshGroupNav();
      activeGroup.querySelector('.cm-group-name').focus();
    });

    document.getElementById('cmSortGroups').addEventListener('click', function () {
      openSortPopup(groupsDiv, '.cm-group:not(.cm-group-deleted)', function(groupEl) {
        var name = groupEl.querySelector('.cm-group-name').value || '未命名';
        var count = groupEl.querySelectorAll('.cm-item-row').length;
        return { type: count + ' 項', val: name };
      }, '排序群組');
    });

    function confirmCardSave(changes, onConfirm) {
      const dialog = document.createElement('dialog');
      dialog.className = 'app-dialog';
      dialog.setAttribute('aria-labelledby', 'cmSaveReviewTitle');
      dialog.innerHTML = `
        <div class="app-dialog-panel-medium cm-save-review">
          <header class="app-modal-header">
            <span class="app-modal-header-icon" aria-hidden="true">${resolveIcon('edit')}</span>
            <div class="app-modal-header-info">
              <h2 class="app-modal-header-title" id="cmSaveReviewTitle">確認卡片異動</h2>
            </div>
            <button type="button" class="app-modal-header-close" aria-label="返回編輯">×</button>
          </header>
          <div class="app-dialog-body"></div>
          <footer class="app-dialog-footer">
            <button type="button" class="btn-reset" autofocus>返回編輯</button>
            <button type="button" class="btn-confirm">確認儲存</button>
          </footer>
        </div>`;
      const body = dialog.querySelector('.app-dialog-body');
      changes.forEach(([label, entries]) => {
        const section = document.createElement('section');
        section.className = 'cm-review-section';
        const heading = document.createElement('h3');
        heading.dataset.change = label;
        heading.textContent = label + ' · ' + entries.length;
        const list = document.createElement('ul');
        entries.forEach(entry => {
          const row = document.createElement('li');
          if (typeof entry === 'string') {
            row.textContent = entry;
          } else {
            const path = document.createElement('strong');
            path.textContent = entry.path;
            const detail = document.createElement('div');
            detail.textContent = entry.detail;
            row.append(path, detail);
          }
          list.appendChild(row);
        });
        section.append(heading, list);
        body.appendChild(section);
      });
      function closeReview() {
        ModalManager.closeDialog(dialog);
        dialog.remove();
      }
      dialog.querySelector('.app-modal-header-close').addEventListener('click', closeReview);
      dialog.querySelector('.btn-reset').addEventListener('click', closeReview);
      dialog.addEventListener('click', event => { if (event.target === dialog) closeReview(); });
      dialog.querySelector('.btn-confirm').addEventListener('click', () => {
        closeReview();
        onConfirm();
      });
      document.body.appendChild(dialog);
      ModalManager.showDialog(dialog, closeReview);
    }

    // ── 12. Save button ────────────────────────────────────────────
    saveBtn.addEventListener('click', function () {
      // Read the current form rather than relying on a prior dirty-state event.
      cardMark();
      var card = buildCardFromForm();
      if (!card.title) {
        editorCollapsed = false;
        activeGroup = null;
        refreshGroupNav();
        titleInput.focus();
        showToast('請輸入卡片名稱');
        return;
      }

      if (!cardEdited) return;
      confirmCardSave(describeChanges(card), async () => {
        const creating = editingIdx === null;
        const nextData = [...data];
        if (creating) nextData.push(card);
        else {
          const shareId = data[editingIdx]._cardShareId;
          if (shareId) card._cardShareId = shareId;
          nextData[editingIdx] = card;
        }
        const nextOrder = creating ? [...currentOrder, nextData.length] : currentOrder;
        saveBtn.disabled = true;
        try {
          await AccountStorage.saveEntries([
            ['site_data', JSON.stringify(nextData)],
            ['card_order', JSON.stringify(nextOrder)]
          ]);
        } catch (error) {
          saveBtn.disabled = false;
          showToast('卡片未儲存：' + error.message);
          return;
        }

        data = nextData;
        currentOrder = nextOrder;
        window.data = data;
        window.currentOrder = currentOrder;
        if (typeof initModules === 'function') {
          try { await initModules(data); }
          catch (error) { console.warn('卡片模組載入失敗', error); }
        }
        renderToolbar();
        renderGrid();
        showToast(creating ? '卡片已新增' : '卡片已更新');
        if (card._cardShareId) window.plugins['card-share']?.cardSaved(card._cardShareId);
        cardEdited = false;
        clearEdited(titleEl);
        ModalManager.closeDialog(modalBg);
      });
    });

    // ── 13. Context menu ───────────────────────────────────────────
    var activeMenu = null;

    function removeContextMenu() {
      if (activeMenu) {
        activeMenu.remove();
        activeMenu = null;
      }
    }

    document.addEventListener('click', function () {
      removeContextMenu();
    });

    window.showCardContextMenu = function (x, y, oneBasedIdx) {
      removeContextMenu();

      var menu = document.createElement('div');
      menu.className = 'card-ctx-menu';

      var editBtn = document.createElement('button');
      editBtn.textContent = '編輯';
      editBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        removeContextMenu();
        openEditModal(oneBasedIdx);
      });

      var copyBtn = document.createElement('button');
      copyBtn.textContent = '複製';
      copyBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        removeContextMenu();
        var src = data[oneBasedIdx - 1];
        if (!src) return;
        var clone = JSON.parse(JSON.stringify(src));
        delete clone._cardShareId;
        clone.itemlist?.forEach(group => group.item?.forEach(item => { delete item._cardShareItemId; }));
        var base = clone.title.replace(/-copy\(\d+\)$/, '');
        var n = 1;
        while (data.some(function (c) { return c.title === base + '-copy(' + n + ')'; })) n++;
        clone.title = base + '-copy(' + n + ')';
        data.push(clone);
        saveData();
        currentOrder.push(data.length);
        AccountStorage.setItem('card_order', JSON.stringify(currentOrder));
        renderGrid();
        showToast('卡片已複製');
      });

      var deleteBtn = document.createElement('button');
      deleteBtn.textContent = '刪除';
      deleteBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        removeContextMenu();
        showDeleteConfirm(oneBasedIdx);
      });

      menu.appendChild(editBtn);
      const sharing = window.plugins['card-share'];
      if (sharing) {
        const shareBtn = document.createElement('button');
        shareBtn.textContent = '管理分享';
        shareBtn.onclick = event => {
          event.stopPropagation();
          removeContextMenu();
          sharing.openCard(data[oneBasedIdx - 1]);
        };
        menu.appendChild(shareBtn);
      }
      menu.appendChild(copyBtn);
      menu.appendChild(deleteBtn);

      // Prevent the document click listener from immediately removing the menu
      menu.addEventListener('click', function (e) {
        e.stopPropagation();
      });

      mountCardContextMenu(menu, x, y);
    };

    function showReceivedContextMenu(x, y, actions) {
      removeContextMenu();
      const menu = document.createElement('div');
      menu.className = 'card-ctx-menu';
      for (const [label, action] of actions) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.onclick = event => {
          event.stopPropagation();
          removeContextMenu();
          action();
        };
        menu.appendChild(button);
      }
      mountCardContextMenu(menu, x, y);
    }

    async function saveReceivedCopy(card, client) {
      let nextData;
      let nextOrder;
      await AccountStorage.updateEntries(() => {
        client.assertAccount();
        const base = (card.title || '未命名卡片').replace(/-copy\(\d+\)$/, '');
        let suffix = 1;
        while (data.some(item => item.title === base + '-copy(' + suffix + ')')) suffix++;
        nextData = [...data, { ...card, title: base + '-copy(' + suffix + ')' }];
        nextOrder = [...currentOrder, nextData.length];
        return [
          ['site_data', JSON.stringify(nextData)],
          ['card_order', JSON.stringify(nextOrder)]
        ];
      });
      client.assertAccount();
      data = window.data = nextData;
      currentOrder = window.currentOrder = nextOrder;
      renderToolbar();
      renderGrid();
      showToast('已另存為自己的卡片。');
    }

    function mountCardContextMenu(menu, x, y) {
      document.body.appendChild(menu);
      activeMenu = menu;
      const { width, height } = menu.getBoundingClientRect();
      menu.style.left = Math.max(0, Math.min(x, window.innerWidth - width - 8)) + 'px';
      menu.style.top = Math.max(0, Math.min(y, window.innerHeight - height - 8)) + 'px';
    }

    // ── 14. Expose globals ─────────────────────────────────────────
    window.openEditCardModal = openEditModal;
    this.open = openAddModal;
  }
});

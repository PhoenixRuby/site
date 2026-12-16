function createPrioritySortDialog(options) {
var sortWrapper = document.createElement('div');
  sortWrapper.innerHTML = (
    '<dialog id="sortDialogModalBg" class="app-dialog priority-sort-dialog" aria-labelledby="sortDialogTitle"><div class="priority-sort-popup app-dialog-panel-medium">' +
      '<header class="app-modal-header">' +
        '<span class="app-modal-header-icon" aria-hidden="true">' +
          '<span data-svgicon="sort"></span>' +
        '</span>' +
        '<div class="app-modal-header-info">' +
          '<h2 id="sortDialogTitle" class="app-modal-header-title">' + options.title + '</h2>' +
          '<p class="app-modal-header-subtitle">左側選取或拖入右側；右側拖曳調整順序，未選取項目保留原相對順序</p>' +
        '</div>' +
        '<button type="button" class="app-modal-header-close" id="sortDialogCloseBtn" aria-label="關閉排序">✕</button>' +
      '</header>' +
      '<div class="app-dialog-body">' +
      '<div class="priority-sort-panels">' +
        '<section class="priority-sort-panel"><div class="priority-sort-panel-head"><strong>' + options.availableLabel + ' <span id="sortDialogAvailableCount"></span></strong><input id="sortDialogSearch" type="search" placeholder="' + options.searchLabel + '…" aria-label="搜尋' + options.availableLabel + '"></div><div class="priority-sort-items" id="sortDialogAvailable"></div><div class="priority-sort-panel-tools"><button type="button" class="btn-quick" id="sortDialogSelectAll"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 5 7 7-7 7m7-14 7 7-7 7"/></svg></button></div></section>' +
        '<section class="priority-sort-panel priority-sort-priority-panel"><div class="priority-sort-panel-head"><strong>優先排序 <span id="sortDialogSelectedCount"></span></strong><span class="priority-sort-head-note" id="sortDialogMode" aria-live="polite">自訂排序</span></div><div class="priority-sort-items priority-sort-priority" id="sortDialogPriority"></div><div class="priority-sort-panel-tools priority-sort-panel-tools-priority"><button type="button" class="btn-quick site-export-quick" id="sortDialogCustom" data-tooltip="自訂排序" aria-label="自訂排序"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5h12M9 12h12M9 19h12M3 4h2v4M3 11h2l-2 4h2M3 18h2v4H3"/></svg></button><div class="site-switch priority-sort-switch" id="sortDialogDirection"><button type="button" data-value="asc" data-tooltip="升冪排序" aria-label="升冪排序"><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3v18m-3-3 3 3 3-3 M12 10l4-7 4 7m-6-3h4m-6 7h8l-8 7h8"/></svg></span></button><button type="button" data-value="desc" data-tooltip="降冪排序" aria-label="降冪排序"><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V3M2 6l3-3 3 3 M12 10l4-7 4 7m-6-3h4m-6 7h8l-8 7h8"/></svg></span></button></div><div class="site-switch priority-sort-switch" id="sortDialogField"><button type="button" data-value="title" data-tooltip="依標題排序" aria-label="依標題排序"><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 5h14M12 5v14"/></svg></span></button><button type="button" data-value="secondary" data-tooltip="依第二欄排序" aria-label="依第二欄排序"><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13l4-4m-6 7-2 2a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0m2 10a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2"/></svg></span></button></div><button type="button" class="btn-quick" id="sortDialogRemoveAll"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 5-7 7 7 7m-7-14-7 7 7 7"/></svg></button></div></section>' +
      '</div>' +
      '</div>' +
      '<footer class="app-dialog-footer">' +
        '<button class="btn-reset" id="sortDialogReset">重置</button>' +
        '<button class="btn-confirm" id="sortDialogApply">確定套用</button>' +
      '</footer>' +
    '</div></dialog>').replaceAll('sortDialog', options.id);
  var sortDialogModalBg = sortWrapper.firstElementChild;
  document.body.appendChild(sortDialogModalBg);
  function find(suffix) { return sortDialogModalBg.querySelector('#' + options.id + suffix); }
  var sortTitle = find('Title');
  var availableEl = find('Available');
  var priorityEl = find('Priority');
  var searchEl = find('Search');
  var items = [];
  var order = [];        // 原始/快捷排序基準，未選取項目維持此順序
  var pendingOrder = []; // 右側優先排序
  var edited = false;
  var sortMode = 'custom';
  var modeEl = find('Mode');
  var direction = 'asc', field = 'title';
  const dirSwitch = SiteSwitch.bind(find('Direction'), direction, v => { direction=v; sortByField(field); });
  if(options.formatLabel){
    const b=document.createElement('button');b.type='button';b.dataset.value='format';b.dataset.tooltip='依'+options.formatLabel+'排序';b.setAttribute('aria-label',b.dataset.tooltip);
    const span=document.createElement('span');span.innerHTML=resolveIcon('ext-file');b.append(span);find('Field').append(b);find('Field').classList.add('priority-sort-three');
  }
  if(options.ribbonLabel){const b=document.createElement('button');b.type='button';b.dataset.value='ribbon';b.dataset.tooltip='依緞帶排序';b.setAttribute('aria-label',b.dataset.tooltip);const span=document.createElement('span');span.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';b.append(span);find('Field').append(b);find('Field').classList.add('priority-sort-four');}
  const fieldSwitch = SiteSwitch.bind(find('Field'), field, v => { field=v; sortByField(field); });
  const secondaryButton=find('Field').querySelector('[data-value="secondary"]');
  secondaryButton.dataset.tooltip='依'+options.secondaryLabel+'排序'; secondaryButton.setAttribute('aria-label',secondaryButton.dataset.tooltip);
  if(options.secondaryIcon) secondaryButton.firstElementChild.innerHTML=resolveIcon(options.secondaryIcon);
  for(const [id,label] of [['SelectAll','全部加入'],['RemoveAll','全部移出']]) {const b=find(id);b.classList.add('site-export-quick');b.dataset.tooltip=label;b.setAttribute('aria-label',label);}
  function setSortMode(mode) {
    sortMode=mode;
    find('Custom').setAttribute('aria-pressed',String(mode==='custom'));
    dirSwitch.setValue(mode==='custom'?null:direction);
    fieldSwitch.setValue(mode==='custom'?null:field);
    modeEl.textContent=mode==='custom'?'自訂排序':(direction==='asc'?'升冪 ':'降冪 ')+(mode==='title'?options.titleLabel:mode==='format'?options.formatLabel:mode==='ribbon'?options.ribbonLabel:options.secondaryLabel)+'排序';
  }
  var dragItem = null;
  var dragBefore = true;

  function mark() { if (!edited) { edited = true; markEdited(sortTitle); } }
  function clearDropIndicator() {
    priorityEl.querySelectorAll('.priority-sort-drop-before,.priority-sort-drop-after,.priority-sort-dragging').forEach(function(el) {
      el.classList.remove('priority-sort-drop-before','priority-sort-drop-after','priority-sort-dragging');
    });
    priorityEl.classList.remove('priority-sort-drop-empty');
  }
  function finishDrag() {
    dragItem = null; clearDropIndicator();
    availableEl.querySelectorAll('.priority-sort-dragging').forEach(function(el) { el.classList.remove('priority-sort-dragging'); });
  }
  function insertDraggedItem(insertion) {
    if (dragItem === null) return;
    var from = pendingOrder.indexOf(dragItem);
    if (from !== -1) {
      pendingOrder.splice(from, 1);
      if (from < insertion) insertion--;
    }
    insertion = Math.max(0, Math.min(insertion, pendingOrder.length));
    pendingOrder.splice(insertion, 0, dragItem);
    if (from !== insertion) mark();
    finishDrag(); setSortMode('custom'); renderSortList();
  }
  function moveItem(from, to) {
    if (from === to || from < 0 || to < 0 || from >= pendingOrder.length || to >= pendingOrder.length) return;
    var moved = pendingOrder.splice(from, 1)[0];
    pendingOrder.splice(to, 0, moved);
    mark(); setSortMode('custom'); renderSortList();
  }
  function addItem(idx) {
    if (pendingOrder.indexOf(idx) !== -1) return;
    pendingOrder.push(idx); mark(); setSortMode('custom'); renderSortList();
  }
  function removeItem(idx) {
    var p = pendingOrder.indexOf(idx);
    if (p < 0) return;
    pendingOrder.splice(p, 1); mark(); setSortMode('custom'); renderSortList();
  }
  // Highlight search matches without inserting untrusted HTML.
  function highlightMatch(value, query) {
    var source = String(value || '');
    if (!query) return AppUtils.escHtml(source);
    var lowered = source.toLocaleLowerCase();
    var needle = query.toLocaleLowerCase();
    var result = '', cursor = 0, at;
    while ((at = lowered.indexOf(needle, cursor)) !== -1) {
      result += AppUtils.escHtml(source.slice(cursor, at));
      result += '<mark class="priority-sort-match">' + AppUtils.escHtml(source.slice(at, at + needle.length)) + '</mark>';
      cursor = at + needle.length;
    }
    return result + AppUtils.escHtml(source.slice(cursor));
  }
  function makeRow(idx, pos, selected, query) {
    var item = items[idx];
    var el = document.createElement('div');
    el.className = 'priority-sort-row' + (selected ? ' selected priority-sort-mode-' + (sortMode === 'secondary' ? 'url' : sortMode) : '');
    el.dataset.idx = idx;
    if (selected) {
      el.draggable = true;
      el.innerHTML = '<span class="priority-sort-grip" title="拖曳調整" aria-hidden="true">⠿</span>' +
        '<span class="priority-sort-badge">' + (pos + 1) + '</span>' +
        '<span class="priority-sort-info"><span class="priority-sort-label"><span class="priority-sort-field-indicator priority-sort-title-indicator" aria-hidden="true">▶</span>' + AppUtils.escHtml(item.title || '') + '</span><span class="priority-sort-url"><span class="priority-sort-field-indicator priority-sort-url-indicator" aria-hidden="true">▶</span>' + (item.secondary ? AppUtils.escHtml(item.secondary) : '<span class="priority-sort-no-url">' + options.emptySecondary + '</span>') + '</span></span>' +
        '<span class="priority-sort-actions"><button type="button" class="priority-sort-move-up" title="上移" aria-label="上移" ' + (pos === 0 ? 'disabled' : '') + '>↑</button><button type="button" class="priority-sort-move-down" title="下移" aria-label="下移" ' + (pos === pendingOrder.length - 1 ? 'disabled' : '') + '>↓</button><button type="button" class="priority-sort-remove" title="移回左側" aria-label="移回左側">×</button></span>';
      el.querySelector('.priority-sort-move-up').addEventListener('click', function() { moveItem(pos, pos - 1); });
      el.querySelector('.priority-sort-move-down').addEventListener('click', function() { moveItem(pos, pos + 1); });
      el.querySelector('.priority-sort-remove').addEventListener('click', function() { removeItem(idx); });
      el.addEventListener('dragstart', function(e) {
        if (e.target.closest && e.target.closest('button')) { e.preventDefault(); return; }
        dragItem = idx;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', 'priority-sort:' + idx);
        requestAnimationFrame(function() { el.classList.add('priority-sort-dragging'); });
      });
      el.addEventListener('dragend', finishDrag);
      el.addEventListener('dragover', function(e) {
        if (dragItem === null) return;
        e.preventDefault(); e.stopPropagation();
        e.dataTransfer.dropEffect = 'move';
        clearDropIndicator();
        dragBefore = e.clientY < el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2;
        el.classList.add(dragBefore ? 'priority-sort-drop-before' : 'priority-sort-drop-after');
      });
      el.addEventListener('drop', function(e) {
        if (dragItem === null) return;
        e.preventDefault(); e.stopPropagation();
        var target = pendingOrder.indexOf(idx);
        if (target !== -1) insertDraggedItem(target + (dragBefore ? 0 : 1));
      });
    } else {
      el.classList.add('priority-sort-available-row');
      el.draggable = true;
      el.setAttribute('role', 'button'); el.tabIndex = 0;
      el.innerHTML = '<span class="priority-sort-add-icon">＋</span><span class="priority-sort-info"><span class="priority-sort-label">' + highlightMatch(item.title || '', query) + '</span><span class="priority-sort-url">' + highlightMatch(item.secondary || '', query) + '</span></span>';
      el.addEventListener('click', function() { addItem(idx); });
      el.addEventListener('dragstart', function(e) {
        dragItem = idx;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', 'priority-sort:' + idx);
        requestAnimationFrame(function() { if (el.isConnected) el.classList.add('priority-sort-dragging'); });
      });
      el.addEventListener('dragend', finishDrag);
      el.addEventListener('keydown', function(e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); addItem(idx); } });
    }
    if (Object.prototype.hasOwnProperty.call(item,'cardIcon')) {
      const info = el.querySelector('.priority-sort-info');
      const placeholder = () => { const node = document.createElement('span'); node.className = 'icon-pic priority-sort-card-icon card-icon-placeholder'; node.innerHTML = resolveIcon('card', '#808080', 28); return node; };
      const src = resolveIconSrc(item.cardIcon);
      if (src) { const img = document.createElement('img'); img.className='icon-pic priority-sort-card-icon'; img.alt=''; img.onerror=()=>img.replaceWith(placeholder()); img.src=src; info.before(img); }
      else info.before(placeholder());
      const marks = info.querySelector('.priority-sort-url'); marks.classList.add('export-item-mark'); marks.replaceChildren();
      const addMark=(value,cls,attr)=>{if(!value)return;const tag=document.createElement('span');tag.className=cls;tag.dataset[attr]=value;tag.textContent=value;marks.append(tag);};
      addMark(item.cardType,'sort-type','type');
      item.groups.forEach(value=>addMark(value,'sort-icon','area'));
      item.modules.forEach(value=>addMark(value,'sort-icon','area'));
    }
    if(item.thumbnail || item.typeIcon) {
      const info=el.querySelector('.priority-sort-info');
      const icon=document.createElement(item.thumbnail?'img':'span');icon.className='priority-sort-preview';
      if(item.thumbnail){icon.src=item.thumbnail;icon.alt='';icon.onerror=()=>icon.hidden=true;}else{icon.innerHTML=resolveIcon(item.typeIcon);icon.style.color=item.typeColor||'';}
      info.before(icon);
      if(item.tags){const line=info.querySelector('.priority-sort-url');line.replaceChildren();line.classList.add('priority-sort-tags');for(const tag of item.tags){const t=document.createElement('span');t.textContent=tag;line.append(t);}if(item.tags.length)line.dataset.tooltip=item.tags.join(' · ');}
    }
    if(item.ribbon){const colors={yellow:"#d6a522",red:"#d95b65",blue:"#439bd8",green:"#48ae80",purple:"#9a75d0",orange:"#e38e46",gray:"#929aa5"};const mark=document.createElement("span");mark.className="priority-sort-ribbon";const fabric=document.createElement("span");fabric.className="site-ribbon-fabric";fabric.dataset.ribbonColor=item.ribbonColor;fabric.style.setProperty("--ribbon-color",colors[item.ribbonColor]||colors.yellow);mark.append(fabric);el.querySelector(".priority-sort-info").append(mark);}
    return el;
  }
  function renderSortList() {
    var query = searchEl.value.trim().toLocaleLowerCase();
    availableEl.innerHTML = '';
    priorityEl.innerHTML = '';
    var remaining = order.filter(function(idx) { return pendingOrder.indexOf(idx) === -1; });
    remaining.filter(function(idx) {
      var item = items[idx];
      return !query || ((item.title || '') + ' ' + (item.secondary || '') + ' ' + [item.typeLabel,...(item.tags||[]),item.cardType,...(item.groups||[]),...(item.modules||[])].filter(Boolean).join(' ')).toLocaleLowerCase().includes(query);
    }).forEach(function(idx) { availableEl.appendChild(makeRow(idx, -1, false, query)); });
    pendingOrder.forEach(function(idx, pos) { priorityEl.appendChild(makeRow(idx, pos, true)); });
    if (!availableEl.children.length) availableEl.innerHTML = '<div class="priority-sort-empty">' + (remaining.length ? '沒有符合的項目' : '已全部加入右側') + '</div>';
    if (!pendingOrder.length) priorityEl.innerHTML = '<div class="priority-sort-empty">點選左側項目加入此處</div>';
    find('SelectAll').disabled=!remaining.length;find('RemoveAll').disabled=!pendingOrder.length;
    find('AvailableCount').textContent = '(' + remaining.length + ')';
    find('SelectedCount').textContent = '(' + pendingOrder.length + ')';
  }
  // 拖到右側空白區域，移至清單最後；也支援清單末尾的拖曳
  priorityEl.addEventListener('dragover', function(e) {
    if (dragItem === null || e.target.closest('.priority-sort-row')) return;
    e.preventDefault(); e.stopPropagation(); clearDropIndicator();
    priorityEl.classList.add('priority-sort-drop-empty');
  });
  priorityEl.addEventListener('drop', function(e) {
    if (dragItem === null || e.target.closest('.priority-sort-row')) return;
    e.preventDefault(); e.stopPropagation();
    insertDraggedItem(pendingOrder.length);
  });
  // 排序視窗內的拖放不傳到其他插件
  sortDialogModalBg.addEventListener('drop', function(e) {
    if (dragItem !== null) { e.preventDefault(); e.stopPropagation(); finishDrag(); }
  });
  searchEl.addEventListener('input', renderSortList);

  function selectAll() {
    if (pendingOrder.length === order.length) return;
    order.forEach(function(idx) { if (pendingOrder.indexOf(idx) === -1) pendingOrder.push(idx); });
    mark(); setSortMode('custom'); renderSortList();
  }
  function removeAll() {
    if (!pendingOrder.length) return;
    pendingOrder = [];
    mark(); setSortMode('custom'); renderSortList();
  }
  function sortByField(field) {
    if (pendingOrder.length < 2) { setSortMode(field); renderSortList(); return; }
    var sorted = pendingOrder.slice().sort(function(a, b) {
      if (field === 'secondary' && 'iconSortKey' in items[a] && 'iconSortKey' in items[b]) {
        const ak = items[a].iconSortKey, bk = items[b].iconSortKey;
        if (ak !== bk) return (ak < bk ? -1 : 1) * (direction === 'asc' ? 1 : -1);
        return String(items[a].title || '').localeCompare(String(items[b].title || ''), undefined, {numeric:true,sensitivity:'base'});
      }
      if(field==='ribbon'){const diff=Number(!!items[b].ribbon)-Number(!!items[a].ribbon);return diff*(direction==='asc'?1:-1)||String(items[a].title||'').localeCompare(String(items[b].title||''),undefined,{numeric:true,sensitivity:'base'});}
      var av = String(items[a][field] || '');
      var bv = String(items[b][field] || '');
      // Empty values (e.g. notes without a URL) always sort after populated values.
      if (!av && bv) return 1;
      if (av && !bv) return -1;
      var compared = av.localeCompare(bv, undefined, { numeric: true, sensitivity: 'base' });
      if (compared !== 0) return compared * (direction==='asc'?1:-1);
      // Deterministic secondary key when URLs are equal or both empty.
      if (field === 'secondary' || field === 'format') return String(items[a].title || '').localeCompare(String(items[b].title || ''), undefined, { numeric: true, sensitivity: 'base' });
      return 0;
    });
    var changed = !sorted.every(function(idx, i) { return idx === pendingOrder[i]; });
    pendingOrder = sorted;
    setSortMode(field);
    if (changed) mark();
    renderSortList(); // Refresh field indicators even when the order is unchanged.
  }
  function resetOrder() {
    order = items.map(function(_, i) { return i; });
    pendingOrder = [];
    edited = false; clearEdited(sortTitle); setSortMode('custom'); renderSortList();
  }

  function applyOrder() {
    var selected = new Set(pendingOrder);
    var finalOrder = pendingOrder.concat(order.filter(function(idx) { return !selected.has(idx); }));
    options.apply(finalOrder.map(function(idx) { return items[idx].id; }));
    edited = false;
    clearEdited(sortTitle);
    ModalManager.closeDialog(sortDialogModalBg);
    showToast('排序已套用');
  }

  function closeSort() {
    confirmLeave(edited, function() {
      edited = false;
      clearEdited(sortTitle);
      ModalManager.closeDialog(sortDialogModalBg);
    });
  }

  // ── Open ──────────────────────────────────────────────────────
  function openSort() {
    if (sortDialogModalBg.open) return;
    if(options.getTitle) sortTitle.textContent=options.getTitle();
    items = options.getItems();
    if (items.length < 2) { showToast(options.insufficient); return; }

    // 每次開啟時重設狀態
    order = items.map(function(_, i) { return i; });
    pendingOrder = [];
    finishDrag();
    direction='asc';field='title';
    setSortMode('custom');
    searchEl.value = '';
    edited = false;
    clearEdited(sortTitle);

    renderSortList();
    ModalManager.showDialog(sortDialogModalBg, closeSort);
  }

  // ── Event listeners ───────────────────────────────────────────
  sortDialogModalBg.addEventListener('click', function(e) { if (e.target === sortDialogModalBg) closeSort(); });
  find('CloseBtn').addEventListener('click', closeSort);
  find('SelectAll').addEventListener('click', selectAll);
  find('RemoveAll').addEventListener('click', removeAll);
  find('Custom').addEventListener('click',()=>{setSortMode('custom');renderSortList();});
  find('Reset').addEventListener('click', resetOrder);
  find('Apply').addEventListener('click', applyOrder);

  sortDialogModalBg.addEventListener('close',()=>window.SiteTooltip?.hide());
  return openSort;
}

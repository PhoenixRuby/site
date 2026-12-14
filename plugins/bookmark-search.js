// Bookmark search history (account-local, shared across search entry points).
window.bmSearchHistory=(()=>{const key='bookmark_search_history';function read(){try{return JSON.parse(AccountStorage.getItem(key)||'[]').filter(x=>Array.isArray(x.tags)&&x.tags.length);}catch(e){return [];}}function write(items){try{AccountStorage.setItem(key,JSON.stringify(items.slice(0,100)));}catch(e){console.warn(e);}}function save(item){if(!item.tags.length)return;const v={tags:item.tags.slice(),logic:item.logic,scopes:item.scopes.slice().sort(),matchCase:!!item.matchCase};const sig=JSON.stringify(v);write([v,...read().filter(x=>JSON.stringify(x)!==sig)]);}function attach(bar,ref,restore){const b=document.createElement('button');b.type='button';b.className='bm-history-toggle';b.dataset.tooltip='最近搜尋';b.setAttribute('aria-label','最近搜尋');b.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 12a9 9 0 1 1 3 6M3 5v7h7M12 7v5l4 2"/></svg>';bar.insertBefore(b,ref);b.onclick=()=>{const old=document.querySelector('.bm-history-panel');if(old){old.remove();return;}const panel=document.createElement('div');panel.className='bm-history-panel';document.body.append(panel);const r=bar.getBoundingClientRect();panel.style.left=r.left+'px';panel.style.top=r.bottom+'px';panel.style.width=r.width+'px';function render(){panel.replaceChildren();const items=read(),head=document.createElement('div');head.className='bm-history-head';head.textContent='最近搜尋 ('+items.length+'/100)';const clear=document.createElement('button');clear.textContent='清除全部';clear.onclick=()=>{if(confirm('清除全部搜尋紀錄？')){write([]);render();}};head.append(clear);panel.append(head);items.forEach((item,i)=>{const row=document.createElement('div');row.className='bm-history-row';const use=document.createElement('button');use.className='bm-history-use';item.tags.forEach((t,j)=>{const chip=document.createElement('span');chip.className='bmsc-stag bmsc-stag-c'+(j<10?j:'x');chip.textContent=t;use.append(chip);});const meta=document.createElement('small');meta.textContent=item.logic+' · '+item.scopes.map(s=>({title:'標題',content:'內文',url:'網址',theme:'主題'}[s]||s)).join('/')+(item.matchCase?' · Aa':'');use.append(meta);use.onclick=()=>{panel.remove();save(item);restore(item);};const del=document.createElement('button');del.textContent='×';del.onclick=()=>{write(read().filter((_,j)=>i!==j));render();};row.append(use,del);panel.append(row);});}render();const dismiss=e=>{if(!panel.isConnected){document.removeEventListener('pointerdown',dismiss,true);return;}if(!panel.contains(e.target)&&!b.contains(e.target)){panel.remove();document.removeEventListener('pointerdown',dismiss,true);}};document.addEventListener('pointerdown',dismiss,true);};}return {save,attach};})();
// Shared search workspace: reserve the actual toolbar rectangle in every orientation.
window.bmSearchWorkspace = (function() {
  let active = null, toolbar = null, resize = null, mutations = null;
  function layout() {
    if (!active) return;
    const next = document.getElementById('toolbar');
    if (next !== toolbar) { resize?.disconnect(); toolbar = next; if (toolbar) resize?.observe(toolbar); }
    const r = toolbar?.getBoundingClientRect();
    const side = ['left','right','top','bottom'].find(s => toolbar?.classList.contains('tb-' + s));
    const offsets = {top:0,right:0,bottom:0,left:0};
    if (r && side && r.width && r.height) offsets[side] = Math.ceil(side === 'left' || side === 'right' ? r.width : r.height);
    Object.entries(offsets).forEach(([key,value]) => active.el.style.setProperty(key,value+'px'));
  }
  function close(el) {
    if (active?.el !== el) return;
    active = null; resize?.disconnect(); mutations?.disconnect(); toolbar = null;
    window.removeEventListener('resize', layout);
  }
  function open(el, onClose) {
    if (active && active.el !== el) active.onClose();
    close(el); active = {el,onClose};
    resize = new ResizeObserver(layout);
    mutations = new MutationObserver(() => {
      if (window.viewMode !== 'bookmark') { active?.onClose(); return; }
      layout();
    });
    mutations.observe(document.body,{childList:true,attributes:true,attributeFilter:['class','data-view-mode']});
    window.addEventListener('resize',layout); layout();
  }
  return {open,close};
})();

registerPlugin('bookmark-search', {
  icon: 'seachbookmark',
  label: '書籤搜尋',
  order: 5, 
  mode: 'bookmark',
  hideToolbar: true,

  load: function() {
	this.init();
  },
  open(options) {
    if (typeof this.openSearchPanel === 'function') this.openSearchPanel(options);
  },
  init(){
    // ── DOM ──────────────────────────────────────────────────────────
    var el = document.createElement('div');
    el.innerHTML = '<div class="bm-search-bg" id="bmSearchBg"><div class="bm-search-box">' +
      '<header class="app-modal-header"><span class="app-modal-header-icon" aria-hidden="true">' + resolveIcon('search') + '</span><div class="app-modal-header-info"><h2 class="app-modal-header-title">搜尋主題／標題</h2><p class="app-modal-header-subtitle">搜尋所有分類的書籤</p></div><button type="button" class="app-modal-header-close" id="bmSearchClose" aria-label="關閉">×</button></header>' +
      '<div class="bm-search-header">' +
        '<div class="bm-tag-input-wrap" id="bmTagInputWrap">' +
          '<input class="bm-search-input" id="bmSearchInput" placeholder="搜尋書籤...">' +
        '</div>' +
        '<button class="bm-search-selall" id="bmSearchSelAll" style="display:none">全選</button>' +
      '</div>' +
      '<div class="bm-search-fields">' +
        '<button type="button" class="bm-search-logic bmsc-logic bm-quick-logic" id="bmSearchLogic"><span class="bm-logic-words"><span>and</span><span>or</span></span></button>' +
        '<label><input type="checkbox" id="bsFieldTitle" checked>標題</label>' +
        '<label><input type="checkbox" id="bsFieldTheme" checked>主題</label>' +
        '<label><input type="checkbox" id="bsFieldUrl" checked>URL</label>' +
        '<label><input type="checkbox" id="bsFieldNote" checked>備註</label>' +
      '</div>' +
      '<div class="bm-search-selected-bar" id="bmSearchSelBar" style="display:none"></div>' +
      '<div class="bm-search-results" id="bmSearchResults"></div>' +
      '<div class="bm-search-footer">' +
        '<span class="bm-search-count" id="bmSearchCount"></span>' +
        '<button class="bm-search-action-btn" id="bmSearchAddExisting" disabled>加入已有主題</button>' +
        '<button class="bm-search-action-btn" id="bmSearchNewTheme" disabled>存為新頁籤</button>' +
      '</div>' +
      '</div></div>';
    document.body.appendChild(el.firstElementChild);

    var bmSearchBg      = document.getElementById('bmSearchBg');
    var bmTagInputWrap  = document.getElementById('bmTagInputWrap');
    var bmSearchInput   = document.getElementById('bmSearchInput');
    var bmSearchResults = document.getElementById('bmSearchResults');
    var bmSearchCount   = document.getElementById('bmSearchCount');
    var bmSearchSelAll  = document.getElementById('bmSearchSelAll');
    var bmSearchSelBar  = document.getElementById('bmSearchSelBar');
    var bmSearchNewTheme    = document.getElementById('bmSearchNewTheme');
    var bmSearchAddExisting = document.getElementById('bmSearchAddExisting');

    var selectedFavIds = new Set();
    var currentSearchMatches = [];
    var searchTags = [];   // committed tag strings

    // ── Tag management ────────────────────────────────────────────────
    function renderTags() {
      // Remove existing tag chips, keep the input
      bmTagInputWrap.querySelectorAll('.bm-stag').forEach(function(t) { t.remove(); });
      searchTags.forEach(function(tag, idx) {
        var chip = document.createElement('span');
        chip.className = 'bm-stag bmsc-stag-c' + (idx <= 9 ? idx : 'x');
        chip.innerHTML = escHtml(tag) + '<span class="bm-stag-x" data-idx="' + idx + '">&times;</span>';
        bmTagInputWrap.insertBefore(chip, bmSearchInput);
      });
      bmTagInputWrap.querySelectorAll('.bm-stag-x').forEach(function(x) {
        x.addEventListener('mousedown', function(e) {
          e.preventDefault();
          searchTags.splice(parseInt(x.dataset.idx), 1);
          renderTags();
          doSearch();
        });
      });
      // Update placeholder
      bmSearchInput.placeholder = searchTags.length > 0 ? '' : '搜尋書籤...';
    }

    function commitInputAsTag() {
      var val = bmSearchInput.value.trim();
      if (!val) return;
      if (searchTags.indexOf(val) === -1) searchTags.push(val);
      bmSearchInput.value = '';
      renderTags();
      window.bmSearchHistory.save({tags:searchTags,logic,scopes:[...[["Title","title"],["Theme","theme"],["Url","url"],["Note","content"]]].filter(([id])=>document.getElementById("bsField"+id).checked).map(x=>x[1]),matchCase:false});
      doSearch();
    }

    bmTagInputWrap.addEventListener('click', function(e) {
      if (e.target !== bmSearchInput) bmSearchInput.focus();
    });

    bmSearchInput.addEventListener('keydown', function(e) {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        commitInputAsTag();
      } else if (e.key === 'Backspace' && bmSearchInput.value === '' && searchTags.length > 0) {
        searchTags.pop();
        renderTags();
        doSearch();
      }
    });

    bmSearchInput.dataset.tooltip = '按 Enter 新增搜尋關鍵字，逗號及空格可作為搜尋內容';
    bmSearchInput.addEventListener('input', function(e) {
      if (!e.isComposing) doSearch();
    });
    bmSearchInput.addEventListener('compositionend', function() { doSearch(); });

    // ── Close / open ─────────────────────────────────────────────────
    function closeSearch() {
      document.querySelector('.bm-history-panel')?.remove();
      bmSearchBg.classList.remove('open');
      window.bmSearchWorkspace.close(bmSearchBg);
      resultScroll?.destroy(); resultScroll=null;
      searchTags = [];
      bmSearchInput.value = '';
      renderTags();
      bmSearchResults.innerHTML = '';
      bmSearchCount.textContent = '';
      selectedFavIds = new Set();
      currentSearchMatches = [];
      hideActionRows();
      updateSelectionUI();
    }

    bindPopup(bmSearchBg, closeSearch);
    document.getElementById('bmSearchClose').addEventListener('click', closeSearch);

    let quickOptions=null, logic='OR';
    window.bmSearchHistory.attach(bmTagInputWrap.parentElement,null,item=>{searchTags=item.tags.slice();bmSearchInput.value='';logic=item.logic;syncLogic();for(const [id,key] of [['Title','title'],['Theme','theme'],['Url','url'],['Note','content']])document.getElementById('bsField'+id).checked=item.scopes.includes(key);renderTags();doSearch();});
    const logicBtn=document.getElementById('bmSearchLogic');
    function syncLogic(){logicBtn.dataset.logic=logic.toLowerCase();logicBtn.dataset.tooltip='切換 AND／OR 搜尋條件';}
    logicBtn.onclick=()=>{logic=logic==='AND'?'OR':'AND';syncLogic();doSearch();};
    function openSearch(options) {
      quickOptions=options||null; logic=options?.logic==='AND'?'AND':'OR';syncLogic();
      searchTags = [];
      selectedFavIds = new Set();
      currentSearchMatches = [];
      bmSearchInput.value = '';
      renderTags();
      bmSearchResults.innerHTML = '<div class="bm-search-empty">輸入關鍵字搜尋書籤</div>';
      bmSearchCount.textContent = '';
      hideActionRows();
      updateSelectionUI();
      window.bmSearchWorkspace.open(bmSearchBg, closeSearch);
      bmSearchBg.classList.add('open');
      if(options?.tags?.length){searchTags=options.tags.slice();renderTags();doSearch();}
      setTimeout(function() { bmSearchInput.focus(); }, 100);
    }

    this.openSearchPanel = openSearch;

    function hideActionRows() {
      bmSearchBg.querySelectorAll('.bm-search-save-row').forEach(function(r) { r.remove(); });
    }

    // ── Selection UI ─────────────────────────────────────────────────
    function updateSelectionUI() {
      var count = selectedFavIds.size;
      bmSearchNewTheme.disabled = count === 0;
      bmSearchAddExisting.disabled = count === 0;

      if (count === 0) {
        bmSearchSelBar.style.display = 'none';
        bmSearchSelBar.innerHTML = '';
        return;
      }

      bmSearchSelBar.style.display = 'flex';
      bmSearchSelBar.innerHTML = '';
      var bmData = window.bmGetData();
      var label = document.createElement('span');
      label.textContent = '已選 ' + count + ' 筆：';
      label.style.flexShrink = '0';
      bmSearchSelBar.appendChild(label);

      var MAX_CHIPS = 5;
      var shown = 0;
      selectedFavIds.forEach(function(favId) {
        if (shown >= MAX_CHIPS) return;
        var fav = bmData.favorites.find(function(f) { return f.id === favId; });
        if (!fav) return;
        var chip = document.createElement('span');
        chip.className = 'bm-sel-chip';
        chip.innerHTML = escHtml(fav.title) + '<span class="bm-sel-x" data-fav-id="' + escHtml(favId) + '">&times;</span>';
        bmSearchSelBar.appendChild(chip);
        shown++;
      });
      if (count > MAX_CHIPS) {
        var more = document.createElement('span');
        more.className = 'bm-sel-more';
        more.textContent = '...還有 ' + (count - MAX_CHIPS) + ' 筆';
        bmSearchSelBar.appendChild(more);
      }

      bmSearchSelBar.querySelectorAll('.bm-sel-x').forEach(function(x) {
        x.addEventListener('click', function(e) {
          e.stopPropagation();
          selectedFavIds.delete(x.dataset.favId);
          updateSelectionUI();
          syncCheckboxes();
        });
      });
    }

    function syncCheckboxes() {
      bmSearchResults.querySelectorAll('.bm-search-item').forEach(function(item) {
        var cb = item.querySelector('input[type=checkbox]');
        if (!cb) return;
        var checked = selectedFavIds.has(cb.dataset.favId);
        cb.checked = checked;
        item.classList.toggle('selected', checked);
      });
      updateSelectAllBtn();
    }

    function updateSelectAllBtn() {
      if (currentSearchMatches.length === 0) { bmSearchSelAll.style.display = 'none'; return; }
      bmSearchSelAll.style.display = '';
      var allSelected = currentSearchMatches.every(function(m) { return selectedFavIds.has(m.fav.id); });
      bmSearchSelAll.textContent = allSelected ? '取消全選' : '全選';
    }

    // ── Helpers ───────────────────────────────────────────────────────
    function escHtml(s) {
      return window.bmEscHtml ? window.bmEscHtml(s) : String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    // highlight all tag occurrences in text (merged ranges)
    function highlightMulti(text, tags) {
      const lower = text.toLowerCase(), ranges = [];
      tags.forEach((tag, idx) => { if (!tag) return; let i = lower.indexOf(tag.toLowerCase()); while(i !== -1) { ranges.push({s:i,e:i+tag.length,idx}); i=lower.indexOf(tag.toLowerCase(),i+1); } });
      ranges.sort((a,b)=>a.s-b.s || a.idx-b.idx);
      let out='', pos=0;
      for (const r of ranges) { if(r.s<pos) continue; out+=escHtml(text.slice(pos,r.s))+'<span class="bmsc-hl-'+(r.idx<=9?r.idx:'x')+'">'+escHtml(text.slice(r.s,r.e))+'</span>'; pos=r.e; }
      return out+escHtml(text.slice(pos));
    }

    // ── Search logic ─────────────────────────────────────────────────
    let resultScroll=null;
    function doSearch() {
      resultScroll?.destroy(); resultScroll=null;
      try { runSearch(); } finally { if(typeof NiceScroll==='function' && bmSearchBg.classList.contains('open')) resultScroll=new NiceScroll(bmSearchResults); }
    }
    function runSearch() {
      var bmData = window.bmGetData();
      var getThemeName = window.bmGetThemeName;
      hideActionRows();

      // all active tags + partial input text
      var allTags = searchTags.slice();
      var partial = bmSearchInput.value.trim();
      if (partial) allTags.push(partial);

      if (allTags.length === 0) {
        bmSearchResults.innerHTML = '<div class="bm-search-empty">輸入關鍵字搜尋書籤</div>';
        bmSearchCount.textContent = '';
        currentSearchMatches = [];
        bmSearchSelAll.style.display = 'none';
        return;
      }

      var fTitle = document.getElementById('bsFieldTitle').checked;
      var fTheme = document.getElementById('bsFieldTheme').checked;
      var fUrl   = document.getElementById('bsFieldUrl').checked;
      var fNote  = document.getElementById('bsFieldNote').checked;

      currentSearchMatches = [];
      bmData.favorites.forEach(function(f) {
        if(quickOptions?.ids&&!quickOptions.ids.includes(f.id))return;
        var mTitle = false, mUrl = false, mNote = false, mThemeIds = [];

        allTags.forEach(function(tag) {
          var q = tag.toLowerCase();
          if (fTitle && f.title   && f.title.toLowerCase().indexOf(q)   !== -1) mTitle = true;
          if (fUrl   && f.url     && f.url.toLowerCase().indexOf(q)     !== -1) mUrl   = true;
          if (fNote  && f.content && f.content.toLowerCase().indexOf(q) !== -1) mNote  = true;
          if (fTheme && getThemeName) {
            (f.themeIds || []).forEach(function(tid) {
              var name = getThemeName(tid);
              if (name && name.toLowerCase().indexOf(q) !== -1 && mThemeIds.indexOf(tid) === -1) mThemeIds.push(tid);
            });
          }
        });

        const matchesTag = tag => {const q=tag.toLowerCase();return (fTitle && (f.title||'').toLowerCase().includes(q)) || (fUrl && (f.url||'').toLowerCase().includes(q)) || (fNote && (f.content||'').toLowerCase().includes(q)) || (fTheme && getThemeName && (f.themeIds||[]).some(tid=>(getThemeName(tid)||'').toLowerCase().includes(q)));};
        if (allTags[logic==='AND'?'every':'some'](matchesTag)) {
          currentSearchMatches.push({ fav: f, mTitle: mTitle, mUrl: mUrl, mNote: mNote, mThemeIds: mThemeIds });
        }
      });

      bmSearchResults.innerHTML = '';
      if (currentSearchMatches.length === 0) {
        bmSearchResults.innerHTML = '<div class="bm-search-empty">找不到符合的書籤</div>';
        bmSearchCount.textContent = '0 筆結果';
        bmSearchSelAll.style.display = 'none';
        return;
      }

      bmSearchCount.textContent = currentSearchMatches.length + ' 筆結果';

      currentSearchMatches.forEach(function(match) {
        var fav = match.fav;
        var item = document.createElement('div');
        item.className = 'bm-search-item';
        if (selectedFavIds.has(fav.id)) item.classList.add('selected');

        var cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.dataset.favId = fav.id;
        cb.checked = selectedFavIds.has(fav.id);

        var body = document.createElement('div');
        body.className = 'bm-search-item-body';

        // 標題
        var titleDiv = document.createElement('div');
        titleDiv.className = 'bm-search-item-title';
        titleDiv.innerHTML = match.mTitle ? highlightMulti(fav.title, allTags) : escHtml(fav.title);
        body.appendChild(titleDiv);

        // 主題標籤列
        if ((fav.themeIds || []).length > 0 && getThemeName) {
          var themesDiv = document.createElement('div');
          themesDiv.className = 'bm-search-item-themes';
          fav.themeIds.forEach(function(tid) {
            var name = getThemeName(tid);
            if (!name) return;
            var tag = document.createElement('span');
            tag.className = 'bm-search-theme-tag';
            tag.innerHTML = match.mThemeIds.indexOf(tid) !== -1 ? highlightMulti(name, allTags) : escHtml(name);
            themesDiv.appendChild(tag);
          });
          body.appendChild(themesDiv);
        }

        item.appendChild(cb);
        item.appendChild(body);

        // URL / 備註 badges
        var hasBadge = (fav.url && fav.url.trim()) || fav.content;
        if (hasBadge) {
          var badgesDiv = document.createElement('div');
          badgesDiv.className = 'bm-search-item-badges';
          if (fav.url && fav.url.trim()) {
            var urlBadge = document.createElement('span');
            urlBadge.className = 'bm-search-badge' + (match.mUrl ? ' lit' : '');
            urlBadge.textContent = 'URL';
            badgesDiv.appendChild(urlBadge);
          }
          if (fav.content) {
            var noteBadge = document.createElement('span');
            noteBadge.className = 'bm-search-badge' + (match.mNote ? ' lit' : '');
            noteBadge.textContent = '備註';
            badgesDiv.appendChild(noteBadge);
          }
          item.appendChild(badgesDiv);
        }

        cb.addEventListener('change', function(e) {
          e.stopPropagation();
          if (cb.checked) selectedFavIds.add(fav.id);
          else selectedFavIds.delete(fav.id);
          item.classList.toggle('selected', cb.checked);
          updateSelectionUI();
          updateSelectAllBtn();
        });

        item.addEventListener('click', function(e) {
          if (e.target.tagName === 'INPUT') return;
          if (e.target.classList.contains('bm-stag-x')) return;
          cb.checked = !cb.checked;
          cb.dispatchEvent(new Event('change'));
        });

        bmSearchResults.appendChild(item);
      });

      updateSelectAllBtn();
      updateSelectionUI();
    }

    ['bsFieldTitle','bsFieldTheme','bsFieldUrl','bsFieldNote'].forEach(function(id) {
      document.getElementById(id).addEventListener('change', doSearch);
    });

    bmSearchSelAll.addEventListener('click', function() {
      var allSelected = currentSearchMatches.every(function(m) { return selectedFavIds.has(m.fav.id); });
      currentSearchMatches.forEach(function(m) {
        if (allSelected) selectedFavIds.delete(m.fav.id);
        else selectedFavIds.add(m.fav.id);
      });
      syncCheckboxes();
      updateSelectionUI();
    });

    // ── Save as new theme ────────────────────────────────────────────
    bmSearchNewTheme.addEventListener('click', function() {
      if (selectedFavIds.size === 0) return;
      hideActionRows();
      var footer = bmSearchNewTheme.parentElement;
      var row = document.createElement('div');
      row.className = 'bm-search-save-row';
      var nameInput = document.createElement('input');
      nameInput.className = 'bm-search-save-input';
      nameInput.placeholder = '輸入新頁籤名稱...';
      var confirmBtn = document.createElement('button');
      confirmBtn.className = 'bm-search-action-btn primary';
      confirmBtn.textContent = '確定';
      row.appendChild(nameInput);
      row.appendChild(confirmBtn);
      footer.appendChild(row);
      nameInput.focus();

      function doSave() {
        var name = nameInput.value.trim();
        if (!name) { showToast('請輸入頁籤名稱'); return; }
        var bmData = window.bmGetData();
        var newThemeId = 'theme_' + Date.now();
        bmData.themes.push({ id: newThemeId, name: name, icon: '🔍' });
        selectedFavIds.forEach(function(favId) {
          var fav = bmData.favorites.find(function(f) { return f.id === favId; });
          if (!fav) return;
          if (!fav.themeIds) fav.themeIds = [];
          if (fav.themeIds.indexOf(newThemeId) === -1) fav.themeIds.push(newThemeId);
        });
        window.bmSaveData();
        closeSearch();
        window.bmSetCurrentThemeId(newThemeId);
        window.renderBookmarks();
        showToast('已建立新頁籤「' + name + '」（' + selectedFavIds.size + ' 筆）');
      }

      confirmBtn.addEventListener('click', doSave);
      nameInput.addEventListener('keydown', function(e) { if (e.key === 'Enter') doSave(); });
    });

    // ── Add to existing theme ────────────────────────────────────────
    bmSearchAddExisting.addEventListener('click', function() {
      if (selectedFavIds.size === 0) return;
      hideActionRows();
      var bmData = window.bmGetData();
      var footer = bmSearchAddExisting.parentElement;
      var row = document.createElement('div');
      row.className = 'bm-search-save-row';
      var sel = document.createElement('select');
      sel.className = 'bm-search-theme-select';
      bmData.themes.forEach(function(t) {
        if (t.id === 'all') return;
        var opt = document.createElement('option');
        opt.value = t.id;
        opt.textContent = (t.icon && !t.icon.startsWith('data:') ? t.icon + ' ' : '') + t.name;
        sel.appendChild(opt);
      });
      if (sel.options.length === 0) { showToast('尚無可用主題，請先新增'); return; }
      var confirmBtn = document.createElement('button');
      confirmBtn.className = 'bm-search-action-btn primary';
      confirmBtn.textContent = '加入';
      row.appendChild(sel);
      row.appendChild(confirmBtn);
      footer.appendChild(row);
      sel.focus();

      confirmBtn.addEventListener('click', function() {
        var themeId = sel.value;
        if (!themeId) return;
        var added = 0;
        selectedFavIds.forEach(function(favId) {
          var fav = bmData.favorites.find(function(f) { return f.id === favId; });
          if (!fav) return;
          if (!fav.themeIds) fav.themeIds = [];
          if (fav.themeIds.indexOf(themeId) === -1) { fav.themeIds.push(themeId); added++; }
        });
        window.bmSaveData();
        closeSearch();
        window.renderBookmarks();
        var themeName = window.bmGetThemeName(themeId);
        showToast('已加入「' + themeName + '」（' + added + ' 筆新增）');
      });
    });

    // ── Search launcher (Ctrl+F) ──────────────────────────────────────
    var launcherStyle = document.createElement('style');
    launcherStyle.textContent = '\
      .bm-launcher-bg{position:fixed;inset:0;z-index:360;display:flex;align-items:flex-start;justify-content:center;padding-top:120px;opacity:0;pointer-events:none;transition:opacity .15s;backdrop-filter:blur(2px)}\
      .bm-launcher-bg.open{opacity:1;pointer-events:all}\
      .bm-launcher-box{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:20px;display:flex;gap:14px;box-shadow:0 8px 32px rgba(0,0,0,.4);transform:translateY(-8px) scale(.97);transition:transform .2s cubic-bezier(.22,1,.36,1)}\
      .bm-launcher-bg.open .bm-launcher-box{transform:translateY(0) scale(1)}\
      .bm-launcher-btn{display:flex;flex-direction:column;align-items:center;gap:10px;padding:18px 28px;border-radius:10px;border:1px solid var(--border);background:var(--surface2);color:var(--text);cursor:pointer;font-family:inherit;transition:border-color .15s,background .15s;min-width:120px}\
      .bm-launcher-btn:hover{border-color:var(--accent);background:rgba(81,203,238,.08)}\
      .bm-launcher-btn-icon{font-size:26px;line-height:1}\
      .bm-launcher-btn-label{font-size:13px;color:var(--text-dim);white-space:nowrap}\
    ';
    document.head.appendChild(launcherStyle);

    var launcherEl = document.createElement('div');
    launcherEl.innerHTML = '<div class="bm-launcher-bg" id="bmLauncherBg">' +
      '<div class="bm-launcher-box">' +
        '<button class="bm-launcher-btn" id="bmLaunchTagSearch">' +
          '<span class="bm-launcher-btn-icon">🏷️</span>' +
          '<span class="bm-launcher-btn-label">搜尋主題 / 標題</span>' +
        '</button>' +
        '<button class="bm-launcher-btn" id="bmLaunchContentSearch">' +
          '<span class="bm-launcher-btn-icon">📄</span>' +
          '<span class="bm-launcher-btn-label">搜尋備註內文</span>' +
        '</button>' +
      '</div>' +
    '</div>';
    document.body.appendChild(launcherEl.firstElementChild);

    var bmLauncherBg = document.getElementById('bmLauncherBg');

    function openLauncher() {
      bmLauncherBg.classList.add('open');
    }
    function closeLauncher() {
      bmLauncherBg.classList.remove('open');
    }

    bindPopup(bmLauncherBg, closeLauncher);

    document.getElementById('bmLaunchTagSearch').addEventListener('click', function() {
      closeLauncher();
      openSearch();
    });

    document.getElementById('bmLaunchContentSearch').addEventListener('click', function() {
      closeLauncher();
      if (typeof window.bmOpenSearchContent === 'function') window.bmOpenSearchContent();
    });

    document.addEventListener('keydown', function(e) {
      if (e.ctrlKey && e.key === 'f' && viewMode === 'bookmark' && !document.querySelector('.bm-reader-bg')) {
        e.preventDefault();
        if (bmLauncherBg.classList.contains('open')) { closeLauncher(); return; }
        if (bmSearchBg.classList.contains('open')) { bmSearchInput.focus(); return; }
        if (document.getElementById('bmscBg')?.classList.contains('open')) { document.getElementById('bmscInput')?.focus(); return; }
        closeLauncher();
        openLauncher();
      }
    });
  }
});

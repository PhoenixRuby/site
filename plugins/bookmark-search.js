// Bookmark search history (account-local, shared across search entry points).
window.bmSearchHistory=(()=>{const key='bookmark_search_history';function read(){try{return JSON.parse(AccountStorage.getItem(key)||'[]').filter(x=>Array.isArray(x.tags)&&x.tags.length);}catch(e){return [];}}function write(items){try{AccountStorage.setItem(key,JSON.stringify(items.slice(0,100)));}catch(e){console.warn(e);}}function save(item){if(!item.tags.length)return;const v={tags:item.tags.slice(),logic:item.logic,scopes:item.scopes.slice().sort(),matchCase:!!item.matchCase};const sig=JSON.stringify(v);write([v,...read().filter(x=>JSON.stringify(x)!==sig)]);}function attach(bar,ref,restore){const b=document.createElement('button');b.type='button';b.className='bm-history-toggle';b.dataset.tooltip='最近搜尋';b.setAttribute('aria-label','最近搜尋');b.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 12a9 9 0 1 1 3 6M3 5v7h7M12 7v5l4 2"/></svg>';bar.insertBefore(b,ref);b.onclick=()=>{const old=document.querySelector('.bm-history-panel');if(old){old.remove();return;}const panel=document.createElement('div');panel.className='bm-history-panel';document.body.append(panel);const r=bar.getBoundingClientRect();panel.style.left=r.left+'px';panel.style.top=r.bottom+'px';panel.style.width=r.width+'px';function render(){panel._nice?.destroy();panel.replaceChildren();const items=read(),head=document.createElement('div');head.className='bm-history-head';head.textContent='最近搜尋 ('+items.length+'/100)';const clear=document.createElement('button');clear.textContent='清除全部';clear.onclick=()=>{if(confirm('清除全部搜尋紀錄？')){write([]);render();}};head.append(clear);panel.append(head);items.forEach((item,i)=>{const row=document.createElement('div');row.className='bm-history-row';const use=document.createElement('button');use.className='bm-history-use';item.tags.forEach((t,j)=>{const chip=document.createElement('span');chip.className='bmsc-stag bmsc-stag-c'+(j<10?j:'x');chip.textContent=t;use.append(chip);});const meta=document.createElement('small');meta.textContent=item.logic+' · '+item.scopes.map(s=>({title:'標題',content:'內文',url:'網址',theme:'主題'}[s]||s)).join('/')+(item.matchCase?' · Aa':'');use.append(meta);use.onclick=()=>{panel.remove();save(item);restore(item);};const del=document.createElement('button');del.textContent='×';del.onclick=()=>{write(read().filter((_,j)=>i!==j));render();};row.append(use,del);panel.append(row);});if(typeof NiceScroll==='function')panel._nice=new NiceScroll(panel);}render();const dismiss=e=>{if(!panel.isConnected){document.removeEventListener('pointerdown',dismiss,true);return;}if(!panel.contains(e.target)&&!b.contains(e.target)){panel.remove();document.removeEventListener('pointerdown',dismiss,true);}};document.addEventListener('pointerdown',dismiss,true);};}return {save,attach};})();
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
        '<button class="bm-search-selall" id="bmSearchSelAll" disabled>全選</button>' +
      '</div>' +
      '<div class="bm-search-fields">' +
        '<button type="button" class="bm-search-logic bmsc-logic bm-quick-logic" id="bmSearchLogic"><span class="bm-logic-words"><span>and</span><span>or</span></span></button>' +
        '<div class="bm-title-search-scopes">' +
        '<label data-tooltip="搜尋標題"><input type="checkbox" id="bsFieldTitle" aria-label="搜尋標題" checked><span aria-hidden="true">' + resolveIcon('bookmarkTitle') + '</span></label>' +
        '<label data-tooltip="搜尋主題"><input type="checkbox" id="bsFieldTheme" aria-label="搜尋主題" checked><span aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3h8l10 10-8 8L3 11z"/><circle cx="7.5" cy="7.5" r="1"/></svg></span></label>' +
        '<label data-tooltip="搜尋網址"><input type="checkbox" id="bsFieldUrl" aria-label="搜尋網址" checked><span aria-hidden="true">' + resolveIcon('link') + '</span></label>' +
        '<label data-tooltip="搜尋備註"><input type="checkbox" id="bsFieldNote" aria-label="搜尋備註" checked><span aria-hidden="true">' + resolveIcon('bookmarkContent') + '</span></label></div>' +
      '</div>' +
      '<div class="bm-search-selected-bar" id="bmSearchSelBar" ></div>' +
      '<div class="bm-search-results" id="bmSearchResults"></div>' +
      '<div class="bm-search-footer">' +
        '<span class="bm-search-count" id="bmSearchCount"></span>' +
        '<button class="bm-search-action-btn" id="bmSearchAddExisting" disabled>加入已有主題</button>' +
        '<button class="bm-search-action-btn" id="bmSearchNewTheme" disabled>存為新主題</button>' +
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
      window.bmSearchHistory.save({tags:searchTags,logic,scopes:[...[["Title","title"],["Theme","theme"],["Url","url"],["Note","content"]]].filter(([id])=>document.getElementById("bsField"+id).checked).map(x=>x[1]),matchCase});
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
      window.SiteTooltip?.hide();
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

    let quickOptions=null, logic='OR', matchCase=false;
    const header=bmTagInputWrap.parentElement, fields=bmSearchBg.querySelector('.bm-search-fields');
    const scopes=fields.querySelector('.bm-title-search-scopes');
    header.prepend(scopes);
    const aa=document.createElement('button');aa.type='button';aa.className='bm-title-aa';aa.textContent='Aa';aa.dataset.tooltip='區分大小寫';aa.setAttribute('aria-pressed','false');header.insertBefore(aa,bmTagInputWrap);
    aa.onclick=()=>{matchCase=!matchCase;aa.setAttribute('aria-pressed',String(matchCase));doSearch();};
    const fold=v=>matchCase?String(v):String(v).toLowerCase();
    const clear=document.createElement('button');clear.type='button';clear.className='bm-title-clear';clear.dataset.tooltip='清除搜尋';clear.setAttribute('aria-label','清除搜尋');clear.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/></svg>';bmTagInputWrap.append(clear);clear.onclick=()=>{searchTags=[];bmSearchInput.value='';renderTags();doSearch();};
    bmTagInputWrap.append(fields.querySelector('#bmSearchLogic'));fields.remove();
    window.bmSearchHistory.attach(bmTagInputWrap.parentElement,null,item=>{searchTags=item.tags.slice();bmSearchInput.value='';logic=item.logic;matchCase=!!item.matchCase;aa.setAttribute('aria-pressed',String(matchCase));syncLogic();for(const [id,key] of [['Title','title'],['Theme','theme'],['Url','url'],['Note','content']])document.getElementById('bsField'+id).checked=item.scopes.includes(key);renderTags();doSearch();});
    const logicBtn=document.getElementById('bmSearchLogic');
    function syncLogic(){logicBtn.dataset.logic=logic.toLowerCase();logicBtn.dataset.tooltip='切換 AND／OR 搜尋條件';}
    logicBtn.onclick=()=>{logic=logic==='AND'?'OR':'AND';syncLogic();doSearch();};
    function openSearch(options) {
      quickOptions=options||null; matchCase=!!options?.matchCase;aa.setAttribute('aria-pressed',String(matchCase)); logic=options?.logic==='AND'?'AND':'OR';syncLogic();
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

    var actionPanel = null;
    function hideActionRows() {
      if (actionPanel) { actionPanel.close(); actionPanel = null; }
      bmSearchBg.querySelectorAll('.bm-search-save-row').forEach(function(r) { r.remove(); });
    }

    // ── Selection UI ─────────────────────────────────────────────────
    function updateSelectionUI() {
      var count = selectedFavIds.size;
      bmSearchNewTheme.disabled = count === 0;
      bmSearchAddExisting.disabled = count === 0;
      if (!count) hideActionRows();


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
      if (currentSearchMatches.length === 0) { bmSearchSelAll.disabled = true; return; }
      bmSearchSelAll.style.display = ''; bmSearchSelAll.disabled=false;
      var allSelected = currentSearchMatches.every(function(m) { return selectedFavIds.has(m.fav.id); });
      bmSearchSelAll.textContent = allSelected ? '取消全選' : '全選';
    }

    // ── Helpers ───────────────────────────────────────────────────────
    function escHtml(s) {
      return window.bmEscHtml ? window.bmEscHtml(s) : String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    // highlight all tag occurrences in text (merged ranges)
    function highlightMulti(text, tags) {
      const lower = fold(text), ranges = [];
      tags.forEach((tag, idx) => { if (!tag) return; let i = lower.indexOf(fold(tag)); while(i !== -1) { ranges.push({s:i,e:i+tag.length,idx}); i=lower.indexOf(fold(tag),i+1); } });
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
        bmSearchSelAll.disabled=true;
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
          var q = fold(tag);
          if (fTitle && f.title   && fold(f.title).indexOf(q)   !== -1) mTitle = true;
          if (fUrl   && f.url     && fold(f.url).indexOf(q)     !== -1) mUrl   = true;
          if (fNote  && f.content && fold(f.content).indexOf(q) !== -1) mNote  = true;
          if (fTheme && getThemeName) {
            (f.themeIds || []).forEach(function(tid) {
              var name = getThemeName(tid);
              if (name && fold(name).indexOf(q) !== -1 && mThemeIds.indexOf(tid) === -1) mThemeIds.push(tid);
            });
          }
        });

        const matchesTag = tag => {const q=fold(tag);return (fTitle && fold(f.title||'').includes(q)) || (fUrl && fold(f.url||'').includes(q)) || (fNote && fold(f.content||'').includes(q)) || (fTheme && getThemeName && (f.themeIds||[]).some(tid=>fold(getThemeName(tid)||'').includes(q)));};
        if (allTags[logic==='AND'?'every':'some'](matchesTag)) {
          currentSearchMatches.push({ fav: f, mTitle: mTitle, mUrl: mUrl, mNote: mNote, mThemeIds: mThemeIds });
        }
      });

      bmSearchResults.innerHTML = '';
      if (currentSearchMatches.length === 0) {
        bmSearchResults.innerHTML = '<div class="bm-search-empty">找不到符合的書籤</div>';
        bmSearchCount.textContent = '0 筆結果';
        bmSearchSelAll.disabled=true;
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
        cb.className = 'site-toggle';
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

    // Topic actions share the existing floating picker.
    function openTopicPicker(anchor, title, build) {
      if (!selectedFavIds.size) return;
      if (actionPanel?.isConnected && anchor.getAttribute('aria-pressed') === 'true') { hideActionRows(); return; }
      hideActionRows();
      if (!window.SitePicker?.panel) { showToast('浮動面板尚未載入'); return; }
      actionPanel = window.SitePicker.panel(anchor, title, '<svg viewBox="0 0 24 24"><path d="M3 3h8l10 10-8 8L3 11z"/><circle cx="7.5" cy="7.5" r="1"/></svg>', function(body, panel) {
        panel.classList.add('bm-topic-picker');
        panel.addEventListener('pickerclose', () => { if(actionPanel === panel) actionPanel = null; });
        return build(body, panel);
      });
    }
    function assignTopic(data, id) {
      let added = 0;
      selectedFavIds.forEach(favId => {
        const fav = data.favorites.find(f => f.id === favId);
        if (!fav) return;
        if (!Array.isArray(fav.themeIds)) fav.themeIds = [];
        if (!fav.themeIds.includes(id)) { fav.themeIds.push(id); added++; }
      });
      return added;
    }
    bmSearchNewTheme.addEventListener('click', function() {
      openTopicPicker(this, '存為新主題', (body, panel) => {
        const input = document.createElement('input');
        input.className = 'bm-search-save-input'; input.placeholder = '輸入新主題名稱…';
        const hint = document.createElement('small'); hint.textContent = '將已選取的 ' + selectedFavIds.size + ' 筆書籤加入新主題';
        const error = document.createElement('small'); error.className = 'bm-topic-error'; error.setAttribute('aria-live','polite');
        body.append(input,hint,error);
        const ok = panel.querySelector('[data-ok]'); ok.textContent = '建立';
        function validate() {
          const name = input.value.trim();
          const duplicate = window.bmGetData().themes.some(t => String(t.name).trim().toLowerCase() === name.toLowerCase());
          error.textContent = name && duplicate ? '主題名稱已存在' : '';
          ok.disabled = !name || duplicate; return !ok.disabled;
        }
        input.addEventListener('input',validate); validate(); queueMicrotask(()=>input.focus());
        return () => {
          if (!validate() || !selectedFavIds.size) return;
          const data = window.bmGetData(), name = input.value.trim(), id = 'theme_' + Date.now();
          data.themes.push({id,name,icon:'🔍'}); const added = assignTopic(data,id);
          window.bmSaveData(); closeSearch(); window.bmSetCurrentThemeId(id); window.renderBookmarks();
          showToast('已建立新主題「'+name+'」（'+added+' 筆）');
        };
      });
    });
    bmSearchAddExisting.addEventListener('click', function() {
      openTopicPicker(this, '加入已有主題', (body,panel) => {
        const themes = window.bmGetData().themes.filter(t=>!['all','__recent','__favorite'].includes(t.id));
        panel.classList.add('bm-topic-multi');
        const chosen = new Set();
        const input = document.createElement('input'); input.className='bm-search-save-input'; input.placeholder='搜尋主題…';
        const tools = document.createElement('div'); tools.className='bm-topic-tools';
        const count = document.createElement('small'); count.setAttribute('aria-live','polite');
        function tool(label, selected) {
          const b=document.createElement('button'); b.type='button'; b.className='btn-quick';
          window.SiteExportUI.quick(b, selected, label);
          return b;
        }
        const all=tool('全選',true), none=tool('取消全選',false); tools.append(count,all,none);
        const list = document.createElement('div'); list.className='bm-topic-list';
        const items=document.createElement('div'); items.className='bm-topic-items'; list.append(items);
        body.append(input,tools,list); const ok=panel.querySelector('[data-ok]');
        const visible=()=>themes.filter(t=>String(t.name).toLowerCase().includes(input.value.trim().toLowerCase()));
        let nice;
        function sync(){
          count.textContent='已選 '+chosen.size+' 個主題'; ok.textContent='加入主題 ('+chosen.size+')'; ok.disabled=!chosen.size;
          const v=visible(); all.disabled=!v.length; none.disabled=!themes.length;
          all.setAttribute('aria-pressed',String(themes.length>0&&themes.every(t=>chosen.has(t.id))));
          none.removeAttribute('aria-pressed');
          items.querySelectorAll('button').forEach(btn=>{const on=chosen.has(btn._topicId);btn.setAttribute('aria-pressed',String(on));btn.lastElementChild.textContent=on?'✓':'';});
          nice?.updateScrollbar();
        }
        function render(){
          items.replaceChildren();
          visible().forEach(t=>{
            const btn=document.createElement('button'); btn.type='button'; btn.className='bm-topic-option'; btn._topicId=t.id;
            const ico=document.createElement('span'); if(window.BmIcons?.html) ico.innerHTML=window.BmIcons.html(t.icon||'📌'); else ico.textContent='📌';
            const name=document.createElement('span'); name.textContent=t.name;
            const check=document.createElement('span'); btn.append(ico,name,check);
            btn.onclick=()=>{if(chosen.has(t.id))chosen.delete(t.id);else chosen.add(t.id);sync();}; items.append(btn);
          });
          if(!items.children.length) items.textContent='沒有符合的主題';
          list.scrollTop=0; sync();
        }
        all.onclick=()=>{visible().forEach(t=>chosen.add(t.id));sync();};
        none.onclick=()=>{chosen.clear();sync();};
        input.oninput=render; render();
        if(typeof NiceScroll==='function') nice=new NiceScroll(list);
        panel.addEventListener('pickerclose',()=>nice?.destroy?.(),{once:true});
        queueMicrotask(()=>{input.focus({preventScroll:true});nice?.updateScrollbar();});
        return ()=>{
          const data=window.bmGetData(); const ids=[...chosen].filter(id=>data.themes.some(t=>t.id===id));
          if(!ids.length||!selectedFavIds.size)return;
          const added=ids.reduce((n,id)=>n+assignTopic(data,id),0);
          window.bmSaveData(); closeSearch(); window.renderBookmarks(); showToast('已加入 '+ids.length+' 個主題（'+added+' 筆新增）');
        };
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

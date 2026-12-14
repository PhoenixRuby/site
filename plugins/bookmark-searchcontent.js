registerPlugin('bookmark-searchcontent', {
  icon: 'searchcontent',
  label: '內文搜尋',
  order: 6, 
  mode: 'bookmark',
  hideToolbar: true,

  load: function() {
	this.init();
  },
  open(options) {
    if (typeof window.bmOpenSearchContent === 'function') window.bmOpenSearchContent(options);
  },
  init(){

    // ── DOM ──────────────────────────────────────────────────────────
    var el = document.createElement('div');
    el.innerHTML =
      `<div class="bmsc-bg" id="bmscBg">
        <header class="app-modal-header"><span class="app-modal-header-icon" aria-hidden="true">${resolveIcon('searchcontent')}</span><div class="app-modal-header-info"><h2 class="app-modal-header-title">搜尋備註內文</h2><p class="app-modal-header-subtitle">搜尋所有分類的書籤與筆記</p></div><button type="button" class="app-modal-header-close" id="bmscCollapse82" data-tooltip="收合搜尋結果" aria-label="收合搜尋結果">‹</button><button type="button" class="app-modal-header-close" id="bmscClose" aria-label="關閉">×</button></header>
        <div class="bmsc-topbar bm-full-searchbar">
          <div class="bmsc-tag-wrap" id="bmscTagWrap">
            <input class="bmsc-input" id="bmscInput" placeholder="搜尋備註內文...">
          </div>
          <button type="button" class="bmsc-logic bm-quick-logic" id="bmscLogic"><span class="bm-logic-words"><span>and</span><span>or</span></span></button>
          <span class="bmsc-count" id="bmscCount"></span>
        </div>
        <div class="bmsc-body" id="bmscBody">
          <div class="bmsc-list-wrap"><div class="bmsc-list" id="bmscList"></div><footer class="bmsc-status" id="bmscListStatus"></footer></div>
          <div class="bmsc-splitter" id="bmscListSplitter"></div>
          <div class="bmsc-doc-wrap"><div class="bmsc-preview" id="bmscPreview">
            <div class="bmsc-preview-placeholder">← 點擊左側結果預覽內文</div>
          </div>
          <footer class="bmsc-status bmsc-doc-status" id="bmscDocStatus"></footer></div>
        </div>
      </div>`;
    document.body.appendChild(el.firstElementChild);

    var bmscBg          = document.getElementById('bmscBg');
    var bmscTagWrap     = document.getElementById('bmscTagWrap');
    var bmscInput       = document.getElementById('bmscInput');
    var bmscCount       = document.getElementById('bmscCount');
    var bmscBody        = document.getElementById('bmscBody');
    const collapse82=document.getElementById('bmscCollapse82');collapse82.onclick=()=>{const closed=bmscBody.classList.toggle('bmsc-collapsed82');collapse82.textContent=closed?'›':'‹';collapse82.dataset.tooltip=closed?'展開搜尋結果':'收合搜尋結果';collapse82.setAttribute('aria-expanded',String(!closed));};
    var bmscList        = document.getElementById('bmscList');
    const listStatus=document.getElementById('bmscListStatus'),docStatus=document.getElementById('bmscDocStatus');
    function updateDocStatus(fav,hit){docStatus.textContent=fav?`${hit?.lineNum?'第 '+hit.lineNum+' 行':hit?.label||''} ｜ 共 ${String(fav.content||'').split('\n').length} 行 ｜ ${String(fav.content||'').length.toLocaleString()} 字元 ｜ ${window.bmBookmarkType?.(fav)?.label||''}`:'尚未選取文件';}
    var bmscListSplitter= document.getElementById('bmscListSplitter');
    var bmscPreview     = document.getElementById('bmscPreview');

    document.getElementById('bmscClose').addEventListener('click', closePanel);
    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape' && bmscBg.classList.contains('open')) closePanel();
    });

    // ── Tag input ─────────────────────────────────────────────────────
    var searchTags = [];

    function renderTags() {
      bmscTagWrap.querySelectorAll('.bmsc-stag').forEach(function(t) { t.remove(); });
      searchTags.forEach(function(tag, idx) {
        var chip = document.createElement('span');
        chip.className = 'bmsc-stag bmsc-stag-c' + (idx <= 9 ? idx : 'x');
        chip.innerHTML = AppUtils.escHtml(tag) + '<span class="bmsc-stag-x" data-idx="' + idx + '">&times;</span>';
        bmscTagWrap.insertBefore(chip, bmscInput);
      });
      bmscTagWrap.querySelectorAll('.bmsc-stag-x').forEach(function(x) {
        x.addEventListener('mousedown', function(e) {
          e.preventDefault();
          searchTags.splice(parseInt(x.dataset.idx), 1);
          renderTags();
          doSearch();
        });
      });
      bmscInput.placeholder = searchTags.length > 0 ? '' : '搜尋備註內文...';
    }

    function commitInputAsTag() {
      var val = bmscInput.value.trim();
      if (!val) return;
      if (searchTags.indexOf(val) === -1) searchTags.push(val);
      bmscInput.value = '';
      renderTags();
      saveHistory();
      doSearch();
    }

    bmscTagWrap.addEventListener('click', function(e) {
      if (e.target !== bmscInput) bmscInput.focus();
    });

    bmscInput.addEventListener('keydown', function(e) {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        commitInputAsTag();
      } else if (e.key === 'Backspace' && bmscInput.value === '' && searchTags.length > 0) {
        searchTags.pop();
        renderTags();
        doSearch();
      }
    });

    bmscInput.dataset.tooltip = '按 Enter 新增搜尋關鍵字，逗號及空格可作為搜尋內容';
    bmscInput.addEventListener('input', function(e) {
      if (!e.isComposing) doSearch();
    });
    bmscInput.addEventListener('compositionend', function() { doSearch(); });

    // ── List splitter drag ────────────────────────────────────────────
    bmscListSplitter.addEventListener('mousedown', function(e) {
      e.preventDefault();
      bmscListSplitter.classList.add('dragging');
      var startX = e.clientX;
      var startW = bmscList.parentElement.getBoundingClientRect().width;
      var bodyW  = bmscBody.getBoundingClientRect().width;

      function onMove(e) {
        var newW = Math.max(120, Math.min(bodyW * 0.6, startW + (e.clientX - startX)));
        bmscList.parentElement.style.width = newW + 'px';listScroll?.updateScrollbar();previewScrolls.forEach(s=>s.updateScrollbar());
      }
      function onUp() {
        bmscListSplitter.classList.remove('dragging');
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
      }
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });

    // ── Helpers ───────────────────────────────────────────────────────

    function highlightText(text, tags, clsPrefix) {
      if (!tags || tags.length === 0) return AppUtils.escHtml(text);
      var lower = norm(text);
      var ranges = [];
      tags.forEach(function(tag, idx) {
        var q = norm(tag), i = lower.indexOf(q);
        while (i !== -1) {
          ranges.push({ s: i, e: i + tag.length, idx: idx });
          i = lower.indexOf(q, i + 1);
        }
      });
      if (ranges.length === 0) return AppUtils.escHtml(text);
      ranges.sort(function(a, b) { return a.s - b.s; });
      var out = '', p = 0;
      for (var i = 0; i < ranges.length; i++) {
        var r = ranges[i];
        if (r.s < p) continue; // skip overlap, first tag wins
        var cls = clsPrefix + '-' + (r.idx <= 9 ? r.idx : 'x');
        out += AppUtils.escHtml(text.substring(p, r.s)) +
               '<span class="' + cls + '">' + AppUtils.escHtml(text.substring(r.s, r.e)) + '</span>';
        p = r.e;
      }
      return out + AppUtils.escHtml(text.substring(p));
    }

    // ── State ─────────────────────────────────────────────────────────
    var activeHitEl    = null;
    var renderVisible  = false;   // 渲染預覽預設隱藏
    var curFav         = null;
    var curTargetLine  = 1;
    var curRawBody     = null;
    var curRenderBody  = null;
    var curPvSplitter  = null;
    var curRenderPane  = null;

    let quickOptions=null, logic='AND', matchCase=false, scopes=['title','content','url'];
    const norm=v=>matchCase?String(v||''):String(v||'').toLowerCase();
    const bar=bmscTagWrap.parentElement;
    const scopeBox=document.createElement('div');scopeBox.className='bm-full-scopes';
    for(const [key,label,ico] of [['title','標題','bookmarkTitle'],['content','內文','bookmarkContent'],['url','網址','link']]){const b=document.createElement('button');b.type='button';b.dataset.scope=key;b.dataset.tooltip=label;b.innerHTML=resolveIcon(ico);b.onclick=()=>{if(scopes.includes(key)){if(scopes.length===1)return;scopes=scopes.filter(x=>x!==key);}else scopes.push(key);syncScopes();doSearch();};scopeBox.append(b);}
    const caseBtn=document.createElement('button');caseBtn.textContent='Aa';caseBtn.className='bm-full-case';caseBtn.onclick=()=>{matchCase=!matchCase;syncScopes();doSearch();};
    function syncScopes(){scopeBox.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(scopes.includes(b.dataset.scope))));caseBtn.setAttribute('aria-pressed',String(matchCase));caseBtn.dataset.tooltip=matchCase?'區分大小寫':'忽略大小寫';}
    const sep=()=>Object.assign(document.createElement("i"),{className:"bm-case-separator"});bar.prepend(scopeBox,sep(),caseBtn,sep());syncScopes();
    function addBtn(ico,label,fn,ref){const b=document.createElement('button');b.type='button';b.className='bm-full-action';b.innerHTML=resolveIcon(ico);b.dataset.tooltip=label;b.onclick=fn;bar.insertBefore(b,ref);return b;}
    addBtn('cancel','清除全部搜尋條件',()=>{searchTags=[];bmscInput.value='';renderTags();doSearch();bmscInput.focus();},document.getElementById('bmscLogic'));
    function navigate(d){const hits=[...(activeHitEl?.closest('.bmsc-group')||bmscList).querySelectorAll('.bmsc-hit')];if(!hits.length)return;const i=hits.indexOf(activeHitEl);const h=hits[(i<0?(d>0?0:hits.length-1):(i+d+hits.length)%hits.length)];h.click();h.scrollIntoView({block:'nearest'});}
    const closeBtn=document.getElementById('bmscClose');closeBtn.dataset.tooltip='關閉';
    addBtn('search','搜尋',()=>{commitInputAsTag();saveHistory();doSearch();navigate(1);},null).classList.add('bm-full-go');
    function saveHistory(){window.bmSearchHistory?.save({tags:[...new Set([...searchTags,bmscInput.value.trim()].filter(Boolean))],logic,scopes,matchCase});}
    window.bmSearchHistory?.attach(bar,null,item=>{searchTags=item.tags.slice();bmscInput.value='';logic=item.logic;scopes=item.scopes.filter(x=>['title','content','url'].includes(x));if(!scopes.length)scopes=['title','content','url'];matchCase=item.matchCase;syncScopes();syncLogic();renderTags();doSearch();});
    const logicBtn=document.getElementById('bmscLogic');
    function syncLogic(){logicBtn.dataset.logic=logic.toLowerCase();logicBtn.dataset.tooltip=logic==='AND'?'全部符合':'任一符合';logicBtn.dataset.tooltipSlide='1';}
    logicBtn.onclick=()=>{logic=logic==='AND'?'OR':'AND';syncLogic();doSearch();};
    function open(options) {
      listScroll?.destroy();listScroll=null;clearPreviewScrolls();
      quickOptions=options||null;matchCase=!!options?.matchCase;scopes=options?.scopes?.length?options.scopes.slice():['title','content','url'];syncScopes();logic=options?.logic==='OR'?'OR':'AND';syncLogic();
      searchTags = [];
      bmscInput.value = '';
      renderTags();
      bmscCount.textContent = '';
      bmscList.innerHTML = '';listStatus.textContent='0 份文件 ｜ 0 筆匹配';updateDocStatus(null);
      bmscPreview.innerHTML = '<div class="bmsc-preview-placeholder">← 點擊左側結果預覽內文</div>';
      activeHitEl = null;
      renderVisible = false;
      curFav = null;
      window.bmSearchWorkspace.open(bmscBg,closePanel);
      bmscBg.classList.add('open');
      if(options?.tags?.length){searchTags=options.tags.slice();renderTags();doSearch();}
      setTimeout(function() { bmscInput.focus(); }, 80);
    }

    function closePanel() {
      document.querySelector('.bm-history-panel')?.remove();
      bmscBg.classList.remove('open');
      window.bmSearchWorkspace.close(bmscBg);
      listScroll?.destroy();listScroll=null;clearPreviewScrolls();
    }

    // ── Search ────────────────────────────────────────────────────────
    let listScroll=null, previewScrolls=[];
    function clearPreviewScrolls(){previewScrolls.forEach(s=>s.destroy());previewScrolls=[];}
    function doSearch() {
      listScroll?.destroy();listScroll=null;clearPreviewScrolls();
      try { runSearch(); } finally { if(typeof NiceScroll==='function' && bmscBg.classList.contains('open')) listScroll=new NiceScroll(bmscList); }
    }
    function runSearch() {
      var allTags = searchTags.slice();
      var partial = bmscInput.value.trim();
      if (partial) allTags.push(partial);

      bmscList.innerHTML = '';listStatus.textContent='0 份文件 ｜ 0 筆匹配';updateDocStatus(null);
      bmscPreview.innerHTML = '<div class="bmsc-preview-placeholder">← 點擊左側結果預覽內文</div>';
      activeHitEl = null;
      curFav = null;

      if (allTags.length === 0) { bmscCount.textContent = ''; return; }

      var bmData = window.bmGetData();
      var totalHits = 0, totalDocs=0;

      bmData.favorites.forEach(function(fav) {
        if(quickOptions?.ids&&!quickOptions.ids.includes(fav.id))return;
        var lines = (fav.content||'').split('\n');
        var hits = [];
        if(scopes.includes('content')) lines.forEach(function(line, i) {
          var matched = allTags[logic==='OR'?'some':'every'](function(tag) {
            return norm(line).indexOf(norm(tag)) !== -1;
          });
          if (matched) hits.push({ lineNum: i + 1, lineText: line });
        });
        for(const [key,label] of [['url','網址'],['title','標題']]) if(scopes.includes(key)&&allTags[logic==='OR'?'some':'every'](tag=>norm(fav[key]).includes(norm(tag)))) hits.unshift({lineNum:0,lineText:fav[key],kind:key,label});
        if (hits.length === 0) return;
        totalHits += hits.length;totalDocs++;

        var group = document.createElement('div');
        group.className = 'bmsc-group';

        var groupTitle = document.createElement('div');
        groupTitle.className = 'bmsc-group-title';
        const type=window.bmBookmarkType?.(fav)||{shape:'ext-md',label:'MD',color:'#69b5a7'};
        groupTitle.innerHTML=resolveIcon(type.shape,type.color)+' <strong class="bmsc-group-name">'+AppUtils.escHtml(fav.title||'（無標題）')+'</strong>';
        const badge=document.createElement('span');badge.className='bm-type-badge';badge.textContent=type.label;badge.style.setProperty('--bm-type-color',type.color);groupTitle.append(badge);
        const stats=document.createElement('span');stats.className='bm-result-count bm-result-counts';
        for(const [kind,icon,label] of [['title','bookmarkTitle','標題'],['content','bookmarkContent','內文'],['url','link','網址']]){const n=hits.filter(h=>(h.kind||'content')===kind).length;if(!n)continue;const stat=document.createElement('span');stat.className='bm-result-stat';stat.dataset.tooltip=label+' '+n;stat.innerHTML=resolveIcon(icon)+'<span class="bm-result-stat-number">'+n+'</span>';stats.append(stat);}groupTitle.append(stats);
        group.appendChild(groupTitle);

        hits.forEach(function(hit) {
          var hitEl = document.createElement('div');
          hitEl.className = 'bmsc-hit';
          hitEl.innerHTML = '<span class="bmsc-hit-line">' + (hit.label||hit.lineNum) + '</span>' +
            highlightText(hit.lineText, allTags, 'bmsc-hl');

          hitEl.addEventListener('click', function() {
            if (activeHitEl) activeHitEl.classList.remove('active');
            hitEl.classList.add('active');
            activeHitEl = hitEl;
            bmscList.querySelectorAll('.bmsc-group-title').forEach(x=>x.classList.toggle('active',x===groupTitle));
            
            showPreview(fav, allTags, hit.lineNum);updateDocStatus(fav,hit);
            const count=bmscPreview.querySelector(".bmsc-pv-count");if(count)count.textContent=([...group.querySelectorAll(".bmsc-hit")].indexOf(hitEl)+1)+"/"+hits.length;
          });
          group.appendChild(hitEl);
        });

        groupTitle.addEventListener('click', function() {
          var firstHit = group.querySelector('.bmsc-hit');
          if (firstHit) firstHit.click();
        });

        bmscList.appendChild(group);
      });

      listStatus.textContent=`${totalDocs} 份文件 ｜ ${totalHits} 筆匹配`;
      bmscCount.textContent = totalHits > 0 ? totalHits + ' 筆結果' : '找不到符合內容';
      if (totalHits === 0) {
        bmscList.innerHTML = '<div class="bmsc-empty">找不到符合的備註內容</div>';
      }
    }

    // ── Preview ───────────────────────────────────────────────────────
    function showPreview(fav, tags, targetLineNum) {
      // Same note: just shift the target highlight and scroll from current position
      if (curFav && curFav.id === fav.id && curRawBody) {
        var lineEls = curRawBody.querySelectorAll('.bmsc-raw-line');
        lineEls.forEach(function(el, i) {
          var lineNum = i + 1;
          if (lineNum === curTargetLine) {
            el.classList.remove('bmsc-raw-target');
            if (el.dataset.matched === '1') el.classList.add('bmsc-raw-matched');
          }
          if (lineNum === targetLineNum) {
            el.classList.remove('bmsc-raw-matched');
            el.classList.add('bmsc-raw-target');
            el.scrollIntoView({ block: 'center', behavior: 'smooth' });
          }
        });
        curTargetLine = targetLineNum;
        return;
      }

      clearPreviewScrolls();
      // 保留 renderVisible 狀態（不因點擊新結果而重置）
      bmscPreview.innerHTML = '';
      curFav = fav;
      curTargetLine = targetLineNum;
      var getThemeName = window.bmGetThemeName;

      // ── 標題列（固定）──────────────────────────────────────────────
      var info = document.createElement('div');
      info.className = 'bmsc-pv-info';

      var infoMain = document.createElement('div');
      infoMain.className = 'bmsc-pv-info-main';

      var titleEl = document.createElement('div');
      titleEl.className = 'bmsc-pv-title';
      titleEl.innerHTML = scopes.includes('title')?highlightText(fav.title||'（無標題）',tags,'bmsc-hl'):AppUtils.escHtml(fav.title||'（無標題）');
      if(fav.url){const u=document.createElement('div');u.className='bmsc-pv-url';u.innerHTML=scopes.includes('url')?highlightText(fav.url,tags,'bmsc-hl'):AppUtils.escHtml(fav.url);infoMain.appendChild(u);}
      infoMain.appendChild(titleEl);

      if ((fav.themeIds || []).length > 0 && getThemeName) {
        var themesEl = document.createElement('div');
        themesEl.className = 'bmsc-pv-themes';
        fav.themeIds.forEach(function(tid) {
          var name = getThemeName(tid);
          if (!name) return;
          var chip = document.createElement('span');
          chip.className = 'bmsc-pv-theme';
          chip.textContent = name;
          themesEl.appendChild(chip);
        });
        infoMain.appendChild(themesEl);
      }
      info.appendChild(infoMain);
      const nav=document.createElement('div');nav.className='bmsc-pv-nav';const count=document.createElement('span');count.className='bmsc-pv-count';nav.append(count);for(const [d,ico,label] of [[-1,'bookmarkSortUp','上一筆'],[1,'bookmarkSortDown','下一筆']]){const b=document.createElement('button');b.innerHTML=resolveIcon(ico);b.dataset.tooltip=label;b.onclick=()=>navigate(d);nav.append(b);}info.append(nav);

      var infoBtns = document.createElement('div');
      infoBtns.className = 'bmsc-pv-info-btns';

      var renderToggle = document.createElement('button');
      renderToggle.className = 'bmsc-pv-render-toggle' + (renderVisible ? ' on' : '');
      renderToggle.innerHTML = '<span>HTML</span><span>預覽</span>';renderToggle.setAttribute('aria-label','切換 HTML／預覽');
      infoBtns.appendChild(renderToggle);

      const exportBtn = document.createElement('button');
      exportBtn.type = 'button';
      exportBtn.className = 'bm-reader-pane-hd-btn';
      exportBtn.innerHTML = '<span data-icon="export" aria-hidden="true"></span> 匯出';
      exportBtn.addEventListener('click', async () => {
        exportBtn.disabled = true;
        try {
          await window.plugins.bookmark.exportHtml([{ ...fav }]);
          showToast('已匯出 HTML');
        } catch (_) {
          showToast('HTML 匯出失敗，請再試一次');
        } finally {
          exportBtn.disabled = false;
        }
      });
      infoBtns.appendChild(exportBtn);

      var openBtn = document.createElement('button');
      openBtn.className = 'bmsc-pv-open-btn';
      openBtn.innerHTML = resolveIcon('edit')+' 查看筆記';
      openBtn.addEventListener('click', function() {
        closePanel();
        if (typeof window.bmOpenReader === 'function') {
          var bmData = window.bmGetData();
          var notesList = bmData.favorites.filter(function(f) { return f.content; });
          window.bmOpenReader(fav.title, fav.content, fav.notionId, fav.codeLang, fav.id, notesList);
        }
      });
      infoBtns.appendChild(openBtn);
      info.appendChild(infoBtns);
      const themes=infoMain.querySelector('.bmsc-pv-themes');if(themes)infoBtns.prepend(themes);
      bmscPreview.appendChild(info);

      // ── 面板區（左:原文  右:渲染預覽）──────────────────────────────
      var panesEl = document.createElement('div');
      panesEl.className = 'bmsc-panes';
      bmscPreview.appendChild(panesEl);

      // 原文面板（左，主要，常駐顯示）
      var rawPane = document.createElement('div');
      rawPane.className = 'bmsc-pane';
      rawPane.style.flex = '1';

      var rawLabel = document.createElement('div');
      rawLabel.className = 'bmsc-pane-label';
      rawLabel.textContent = '原文';
      rawPane.style.display=renderVisible?'none':'flex';

      var rawBody = document.createElement('div');
      rawBody.className = 'bmsc-pane-body';
      rawPane.appendChild(rawBody);
      panesEl.appendChild(rawPane);
      curRawBody = rawBody;

      // 面板間分割線（渲染面板顯示時才出現）
      var pvSplitter = document.createElement('div');
      pvSplitter.className = 'bmsc-pv-splitter';
      pvSplitter.style.display = 'none';
      panesEl.appendChild(pvSplitter);
      curPvSplitter = pvSplitter;

      // 渲染預覽面板（右，預設隱藏）
      var renderPane = document.createElement('div');
      renderPane.className = 'bmsc-pane';
      renderPane.style.width = '45%';
      renderPane.style.flexShrink = '0';
      renderPane.style.display = renderVisible ? 'flex' : 'none';

      var renderLabel = document.createElement('div');
      renderLabel.className = 'bmsc-pane-label';
      renderLabel.textContent = '渲染預覽';
      renderPane.style.width='100%';

      var renderBody = document.createElement('div');
      renderBody.className = 'bmsc-pane-body bm-reader-inner';
      renderPane.appendChild(renderBody);
      panesEl.appendChild(renderPane);
      curRenderPane  = renderPane;
      curRenderBody  = renderBody;

      // ── 建立原文行 ──────────────────────────────────────────────────
      var lines = (fav.content || '').split('\n');
      var rawTargetEl = null;
      lines.forEach(function(line, i) {
        var lineNum = i + 1;
        var isMatch = scopes.includes('content') && tags[logic==='OR'?'some':'every'](function(tag) {
          return norm(line).indexOf(norm(tag)) !== -1;
        });
        var isTarget = lineNum === targetLineNum;
        var span = document.createElement('span');
        span.className = 'bmsc-raw-line' +
          (isTarget ? ' bmsc-raw-target' : isMatch ? ' bmsc-raw-matched' : '');
        if (isMatch) span.dataset.matched = '1';
        span.innerHTML = '<span class="bmsc-raw-ln">' + lineNum + '</span>' +
          '<span class="bmsc-raw-text">' + (isMatch
            ? highlightText(line, scopes.includes('content')?tags:[], 'bmsc-raw-hl')
            : (AppUtils.escHtml(line) || '&#8203;')) + '</span>';
        rawBody.appendChild(span);
        if (isTarget) rawTargetEl = span;
      });

      // scroll 原文到目標行
      if (rawTargetEl) {
        setTimeout(function() {
          rawTargetEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }, 30);
      }

      // ── 渲染（若已開啟則立刻載入）──────────────────────────────────
      if (renderVisible && typeof window.bmRenderContent === 'function') {
        window.bmRenderContent(renderBody, fav.content || '');
      }

      function setupPreviewScroll(){clearPreviewScrolls();if(typeof NiceScroll==='function')previewScrolls=[new NiceScroll(renderVisible?renderBody:rawBody)];}setupPreviewScroll();
      // ── 渲染預覽 toggle ─────────────────────────────────────────────
      renderToggle.addEventListener('click', function() {
        renderVisible = !renderVisible;
        renderToggle.classList.toggle('on', renderVisible);
        renderPane.style.display = renderVisible ? 'flex' : 'none';rawPane.style.display=renderVisible?'none':'flex';
        pvSplitter.style.display = 'none';
        if (renderVisible && !renderBody.querySelector(':scope > :not(.nice-scrollbar)') && typeof window.bmRenderContent === 'function') {
          clearPreviewScrolls();
          window.bmRenderContent(renderBody, curFav ? curFav.content || '' : '');
          }
        setupPreviewScroll();
      });

      // ── 渲染面板 splitter 拖曳 ──────────────────────────────────────
      pvSplitter.addEventListener('mousedown', function(e) {
        e.preventDefault();
        pvSplitter.classList.add('dragging');
        var startX = e.clientX;
        var startW = renderPane.getBoundingClientRect().width;
        var totalW = panesEl.getBoundingClientRect().width;

        function onMove(e) {
          var dx = startX - e.clientX;
          var newW = Math.max(80, Math.min(totalW - 80, startW + dx));
          renderPane.style.width = newW + 'px';
        }
        function onUp() {
          pvSplitter.classList.remove('dragging');
          document.removeEventListener('mousemove', onMove);
          document.removeEventListener('mouseup', onUp);
        }
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
      });
    }

    window.bmOpenSearchContent = open;
  }
});

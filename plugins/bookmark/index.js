registerPlugin('bookmark', {
  main: true,
  menuOrder: 2,
  label: '書籤',
  menuIcon: 'bookmark',
  icon: null,
  mode: 'bookmark',
  order: 2,
  favicon: function(canvas, ctx) {
    ctx.beginPath();
    ctx.moveTo(8, 4); ctx.lineTo(24, 4); ctx.lineTo(24, 28); ctx.lineTo(16, 22); ctx.lineTo(8, 28); ctx.closePath();
    ctx.fill();
  },
  storageKeys: ['bookmarkData', 'bookmarkTheme', 'bookmarkTabPos', 'bookmarkTabOverflow', 'bookmarkHoverPreview'],
  loadData(key) {
    return AppStorage.load(this.storageKeys, key);
  },
  saveData(arr, key) {
    AppStorage.save(this.storageKeys, arr, key);
  },
  getDataCount(key) {
	return this.loadData()?.favorites?.length ?? 0;
    //return this.loadData(key).length;
  },
  guestReview: {
    label: '比對本機書籤設定',
    keys: /^bookmark(Theme|TabPos|TabOverflow|HoverPreview|_recent_notes)$/,
    groups: ['書籤']
  },
  getGuestCount() { return window.plugins['bookmark-guest']?.count ?? 0; },
  load() {
	const subCssList = ['setting', 'bookmark', 'bookmark-export', 'bookmark-import', 'bookmark-search', 'bookmark-searchcontent', 'bookmark-setting', 'bookmark-editor'];
	const subPlugins = ['bookmark-export', 'bookmark-import', 'bookmark-search', 'bookmark-searchcontent','bookmark-sort', 'bookmark-setting', 'bookmark-data', 'bookmark-editor', 'bookmark-add', 'bookmark-help','bookmark-quick-results','bookmark-icons'];
	
	// 1. 並行（Parallel）載入所有子插件所需的 CSS 樣式表
	const cssPromise = Promise.all(
	  subCssList.map(name => loadPluginCss(name))
	);

    // 2. 並行（Parallel）下載所有子插件的 JavaScript 腳本
    const pluginsPromise = Promise.all(
      subPlugins.map(name => loadPluginScript(name))
    );

    // 3. 當所有樣式與腳本皆載入完成後，啟動初始化流程
    return Promise.all([cssPromise, pluginsPromise, loadPluginCss('bookmark-guest'), loadPluginCss('guest-upload'), loadPluginScript('bookmark-guest')]).then(() => {
      
      // 4. 遍歷並自動執行各個子插件的生命週期 load 函式
      subPlugins.forEach(name => {
        const sub = window.plugins[name];
        if (sub && typeof sub.load === 'function') {
          sub.load();
        }
      });

      // 5. 觸發核心內容載入
      this.init();
      window.plugins['bookmark-guest'].load(); 
    });
  },
  
  init(){
	var self = this;
    // ── Data ─────────────────────────────────────────────────────────
    let bmData = { themes: [{ id: 'all', name: '全部收藏', icon: '📚' }], favorites: [] };
    
    // 2. 讀取設定檔，沒傳就直接套用原本的預設純字串
    let currentThemeId = self.loadData('bookmarkTheme')       || 'all';
    let tabPosition    = self.loadData('bookmarkTabPos')      || 'top';
    let tabOverflow    = self.loadData('bookmarkTabOverflow') || 'scroll';
    var _tabScrollNeedsFocus = true;
    var _currentSidebar = null;

    // 3. 重構後的資料載入邏輯（移除了重複的 try-catch，改用通用工具）
    function loadBmData() {
      const raw=self.loadData('bookmarkData');
      bmData=window.plugins['bookmark-data'].normalize(raw)||{themes:[{id:'all',name:'全部收藏',icon:'📚'}],favorites:[],sortSettings:{},customIcons:[]};
    }

    // 4. 重構後的儲存邏輯（對齊參數順序：資料在前，Key 在後）
    function saveBmData(refreshToolbar = true) {
      self.saveData(window.plugins['bookmark-data'].normalize(bmData), 'bookmarkData');
      if (refreshToolbar && typeof renderToolbar === 'function') renderToolbar();
    }

    // 執行載入
    loadBmData();

    let listColumns = 1;
    try { listColumns = Number(localStorage.getItem('site-bookmark-list-columns')) || 1; } catch (_) {}
    if (![1,2,3].includes(listColumns)) listColumns = 1;
    let viewMode = 'card';
    try { viewMode = localStorage.getItem('site-bookmark-view') || 'card'; } catch (_) {}
    if (!['card','list','small'].includes(viewMode)) viewMode = 'card';
    const typeGroups = [
      ['js',       '#E4C34B', 'js mjs cjs jsx'],
      ['ts',       '#78AEDA', 'ts tsx'],
      ['html',     '#D78A53', 'html htm'],
      ['xml',      '#D6A34E', 'xml'],
      ['java',     '#D78A53', 'java'],
      ['php',      '#A9A1D6', 'php'],
      ['cs',       '#78AEDA', 'cs'],
      ['cshtml',   '#B87CA9', 'cshtml'],
      ['css',      '#6EACDC', 'css scss less'],
      ['json',     '#D6A34E', 'json yaml yml toml'],
      ['md',       '#6CB8A2', 'md'],
      ['image',    '#B87CA9', 'png jpg jpeg svg gif webp ico avif'],
      ['pdf',      '#D47A60', 'pdf'],
      ['csv',      '#6CB8A2', 'csv tsv'],
      ['terminal', '#8FB9D7', 'sh ps1 bat cmd'],
      ['html',     '#78AEDA', 'py'],
      ['pdf',      '#9DA7B1', 'txt log'],
      ['ini',      '#A9A1D6', 'ini env'],
      ['sql',      '#D6A34E', 'sql'],
      ['zip',      '#B99A67', 'zip gz tgz tar rar 7z'],
      ['music',    '#B87CA9', 'mp3 wav flac'],
      ['video',    '#B87CA9', 'mp4 mkv webm'],
      ['html',     '#78AEDA', 'cs cpp c h go rs rb'],
      ['git',      '#D47A60', 'gitignore gitattributes gitmodules']
    ];
    const types = new Map();
    for (const [shape,color,extensions] of typeGroups) for (const ext of extensions.split(' ')) types.set(ext,{shape:'ext-'+shape,color});
    function bookmarkType(fav) {
      const shortcut = fav.type==='url' || (fav.type!=='note' && !!fav.url && !fav.content);
      if(shortcut)return {shape:'link',color:'#9DA7B1',shortcut:true,label:'WEB'};
      let path = '';
      try { path = decodeURIComponent(new URL(fav.url).pathname); } catch (_) {}
      const extOf = value => (String(value || '').match(/\.([a-z0-9]{1,10})$/i)?.[1] || '').toLowerCase();
      const langs = {markdown:'md',javascript:'js',typescript:'ts',csharp:'cs',python:'py',bash:'sh',plaintext:'txt'};
      let ext = extOf(fav.title);
      if (!ext) {
        const lang = fav.codeLang && fav.codeLang !== 'auto' ? fav.codeLang : detectLangFromContent(fav.content || "");
        ext = langs[lang] || (types.has(lang) ? lang : 'md');
      }
      const info = types.get(ext) || {shape:shortcut && !ext?'link':'ext-file',color:'#9DA7B1'};
      return {...info, shortcut, label:({yml:'YAML',sh:'BASH',bash:'BASH',htm:'HTML'})[ext] || ext.toUpperCase() || (shortcut?'WEB':'NOTE')};
    }
    function renderArticleHeader(fav, title, lang, closeId='') {
      const type=bookmarkType(fav||{title,content:'',codeLang:lang});
      const key=fav?ribbonKey(fav):'';
      const icon=key?`<span class="bm-header-ribbon"><span class="site-ribbon-fabric" data-ribbon-color="${key}" style="--ribbon-color:${ribbonColors[key]}"></span></span>`:resolveIcon(type.shape);
      const tags=(fav?.themeIds||[]).map(getThemeName).filter(Boolean).map(t=>`<span class="bm-tag">${AppUtils.escHtml(t)}</span>`).join('');
      return `<header class="bm-reader-header app-modal-header"><span class="app-modal-header-icon">${icon}</span><div class="app-modal-header-info"><div class="bm-header-titleline"><h2 class="app-modal-header-title">${AppUtils.escHtml(title||'')}</h2><span class="bm-type-badge" style="--bm-type-color:${type.color}">${AppUtils.escHtml(type.label)}</span></div><div class="app-modal-header-subtitle bm-header-tags">${tags}</div></div><button type="button" class="app-modal-header-close" ${closeId?'id="'+closeId+'"':''} aria-label="關閉">✕</button></header>`;
    }
    function snapshotFor(fav){return (isDarkMode()?fav?.thumbnailDark:null)||fav?.thumbnail||fav?.thumbnailDark||null;}
    function bindSnapshot(img,fav){img._bmSnapshot=fav;img.src=snapshotFor(fav)||'';}
    window.bmSnapshotFor=snapshotFor;window.bmBindSnapshot=bindSnapshot;
    function refreshSnapshotTheme(){document.querySelectorAll('img').forEach(img=>{if(img._bmSnapshot){const src=snapshotFor(img._bmSnapshot);if(src&&img.getAttribute('src')!==src)img.src=src;}});}
    new MutationObserver(refreshSnapshotTheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change',refreshSnapshotTheme);
    function showThumbnail(fav) {
      const dlg=document.createElement('dialog'); dlg.className='bm-preview-dialog bm-zoom-dialog';
      const tmp=document.createElement('div');tmp.innerHTML=renderArticleHeader(fav,fav.title,fav.codeLang);const header=tmp.firstElementChild;header.querySelector('button').onclick=()=>dlg.close();
      const content=document.createElement('div');content.className='bm-preview-content bm-zoom-stage';
      const img=new Image();img.alt=fav.title||'截圖';img.draggable=false;
      const tools=document.createElement('div');tools.className='bm-zoom-tools';const pct=document.createElement('span');
      let scale=1,fit=1,x=0,y=0,drag=null,ready=false,fitMode=true;
      const clamp=(v,m)=>Math.max(-m,Math.min(m,v));
      function paint(){if(!ready)return;const w=content.clientWidth,h=content.clientHeight; x=clamp(x,Math.max(0,(img.naturalWidth*scale-w)/2));y=clamp(y,Math.max(0,(img.naturalHeight*scale-h)/2));img.style.transform=`translate(${x}px,${y}px) scale(${scale})`;pct.textContent=Math.round(scale*100)+'%';content.classList.toggle('can-pan',img.naturalWidth*scale>w||img.naturalHeight*scale>h);}
      function reset(){if(!ready)return;fit=Math.min(1,content.clientWidth/img.naturalWidth,content.clientHeight/img.naturalHeight);scale=fit;x=y=0;fitMode=true;paint();}
      function zoom(next,cx=0,cy=0){if(!ready)return;next=Math.max(Math.min(.25,fit),Math.min(4,next));const ratio=next/scale;x=cx-(cx-x)*ratio;y=cy-(cy-y)*ratio;scale=next;fitMode=false;paint();}
      function button(name,label,fn){const b=document.createElement('button');b.type='button';b.innerHTML=resolveIcon(name);b.dataset.tooltip=label;b.setAttribute('aria-label',label);b.onclick=fn;return b;}
      tools.append(button('bmZoomOut','縮小',()=>zoom(scale/1.2)),pct,button('bmZoomIn','放大',()=>zoom(scale*1.2)),button('scan','適合視窗',reset),button('bmMaximize','全螢幕',()=>{dlg.classList.toggle('bm-zoom-full');}));
      if(fav.type==='url'||(!fav.type&&fav.url&&!fav.content)){
        const editor=window.plugins['bookmark-editor'];editor.load();
        const menu=document.createElement('div');menu.className='bm-sort-panel bm-shot-menu';menu.inert=true;
        const wrap=document.createElement('div');wrap.className='bm-shot-change bm-sort-box bm-format22';
        const split=document.createElement('div');split.className='bm-split-button';
        const setOpen=open=>{wrap.classList.toggle('open',open);menu.inert=!open;toggle.setAttribute('aria-expanded',String(open));arrow.setAttribute('aria-expanded',String(open));arrow.innerHTML=resolveIcon(open?'bookmarkChevronLeft':'bookmarkChevronRight');};
        const toggle=button('img','更換快照',()=>setOpen(menu.inert));const arrow=button('bookmarkChevronRight','展開更換快照',()=>setOpen(menu.inert));arrow.className='bm-split-arrow';split.append(toggle,arrow);setOpen(false);
        const apply=value=>{if(!dlg.open)return;const current=bmData.favorites.find(f=>f.id===fav.id);if(!current)return;current.thumbnail=value;current.thumbnailDark=null;current.updatedAt=Date.now();saveBmData();renderBookmarkContent();if(value){ready=false;img.hidden=false;img.src=value;}else dlg.close();};
        const cropFile=file=>{if(!file?.type.startsWith('image/'))return;const url=URL.createObjectURL(file);const pic=new Image();pic.onload=()=>{URL.revokeObjectURL(url);if(dlg.open)editor.cropCapture(pic,apply);};pic.onerror=()=>{URL.revokeObjectURL(url);showToast('圖片無法載入');};pic.src=url;};
        const file=document.createElement('input');file.type='file';file.accept='image/*';file.hidden=true;file.onchange=()=>{cropFile(file.files[0]);file.value='';};
        const item=(icon,label,fn)=>menu.append(button(icon,label,()=>{setOpen(false);fn();}));
        item('bmCamera','重新擷取網頁',()=>editor.guideCapture(fav.url,apply,dlg));
        item('copy','從剪貼簿貼上',async()=>{try{const items=await navigator.clipboard.read();for(const i of items){const t=i.types.find(t=>t.startsWith('image/'));if(t){cropFile(await i.getType(t));return;}}showToast('剪貼簿沒有圖片');}catch{showToast('請使用 Ctrl + V 貼上圖片');}});
        item('import','上傳圖片',()=>file.click());item('scan','重新裁切',()=>{if(ready)editor.cropCapture(img,apply);});item('bookmarkDelete','移除快照',()=>{if(confirm('確定移除快照？'))apply(null);});
        dlg.addEventListener('paste',e=>{const i=[...(e.clipboardData?.items||[])].find(i=>i.type.startsWith('image/'));if(i){e.preventDefault();cropFile(i.getAsFile());}});
        content.addEventListener('dragover',e=>e.preventDefault());content.addEventListener('drop',e=>{e.preventDefault();cropFile(e.dataTransfer.files[0]);});
        wrap.append(split,menu,file);tools.append(wrap);
      }
      content.append(img,tools);dlg.append(header,content);window.SiteTooltip?.hide();document.body.append(dlg);dlg.showModal();
      const ro=new ResizeObserver(()=>{if(fitMode)reset();else paint();});ro.observe(content);
      img.onload=()=>{ready=true;img.style.width=img.naturalWidth+'px';img.style.height=img.naturalHeight+'px';reset();};img.onerror=()=>{img.hidden=true;pct.textContent='無法載入截圖';};bindSnapshot(img,fav);
      content.addEventListener('wheel',e=>{e.preventDefault();const r=content.getBoundingClientRect();zoom(scale*Math.exp(-Math.max(-100,Math.min(100,e.deltaY))*.003),e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2);},{passive:false});
      content.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('button,.bm-zoom-tools')||!content.classList.contains('can-pan'))return;drag={id:e.pointerId,x:e.clientX-x,y:e.clientY-y};content.setPointerCapture(e.pointerId);content.classList.add('dragging');});
      content.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;x=e.clientX-drag.x;y=e.clientY-drag.y;paint();});
      for(const ev of ['pointerup','pointercancel','lostpointercapture'])content.addEventListener(ev,()=>{drag=null;content.classList.remove('dragging');});
      content.addEventListener('dblclick',e=>{if(e.target.closest('.bm-zoom-tools'))return;if(fitMode){zoom(1);}else reset();});
      dlg.addEventListener('cancel',e=>{if(dlg.classList.contains('bm-zoom-full')){e.preventDefault();dlg.classList.remove('bm-zoom-full');}});
      dlg.addEventListener('close',()=>{ro.disconnect();window.SiteTooltip?.hide();dlg.remove();},{once:true});
    }

    window.bmShowThumbnail=showThumbnail;

    // ── Helper: get theme name by id ─────────────────────────────────
    let recentViews={};try{recentViews=JSON.parse(localStorage.getItem('bm-recent-views')||'{}')||{};}catch(_){}
    const recentTheme={id:'__recent',name:'最近查看',icon:'🕒'};
    function recentFavorites(){return bmData.favorites.filter(f=>Date.now()-(recentViews[f.id]?.lastViewedAt||0)<30*86400000).sort((a,b)=>recentViews[b.id].lastViewedAt-recentViews[a.id].lastViewedAt).slice(0,30);}
    function recordView(id,seconds=0){if(!id)return;const r=recentViews[id]||{viewCount:0,totalViewSeconds:0};r.lastViewedAt=Date.now();r.viewCount++;r.totalViewSeconds+=seconds;recentViews[id]=r;try{localStorage.setItem('bm-recent-views',JSON.stringify(recentViews));}catch(_){}const badge=document.querySelector('[data-theme-id="__recent"] .bm-tab-count');if(badge)badge.textContent=recentFavorites().length; if(currentThemeId==='__recent')renderBookmarkContent();}
    let readingId=null,readingSeconds=0,readingRecorded=false;
    setInterval(()=>{const reader=document.querySelector('.bm-reader-bg');const id=reader&&reader.getClientRects().length&&getComputedStyle(reader).display!=='none'?currentReaderFavId:null;if(id!==readingId){readingId=id;readingSeconds=0;readingRecorded=false;}if(id&&!readingRecorded&&!document.hidden&&document.hasFocus()&&!reader.querySelector('.bm-reader-editor')){if(++readingSeconds>=10){const r=recentViews[id];if(r){r.totalViewSeconds+=readingSeconds;try{localStorage.setItem("bm-recent-views",JSON.stringify(recentViews));}catch(_){}}readingRecorded=true;}}},1000);
    const favoriteTheme={id:'__favorite',name:'我的最愛',icon:'⭐'};
    function starredFavorites(){return bmData.favorites.filter(f=>f.isFavorite===true);}
    const ribbonColors={yellow:'#d6a522',red:'#d95b65',blue:'#439bd8',green:'#48ae80',purple:'#9a75d0',orange:'#e38e46',gray:'#929aa5'};
    const ribbonDefaults={yellow:'最愛',red:'紅色',blue:'藍色',green:'綠色',purple:'紫色',orange:'橘色',gray:'灰色'};
    let ribbonFilterEnabled=false, ribbonFilter=new Set(), ribbonPopup=null, ribbonPin=localStorage.getItem("bm-ribbon-pin")==="1", ribbonExpanded=ribbonPin;
    const ribbonKey=f=>f.isFavorite===true?(Object.hasOwn(ribbonColors,f.favoriteRibbon)?f.favoriteRibbon:'yellow'):'';
    const ribbonName=k=>bmData.ribbonNames?.[k]||ribbonDefaults[k];
    const enabledRibbonKeys=()=>Object.keys(ribbonColors).filter(k=>(bmData.ribbonEnabled||['yellow']).includes(k));
    function closeRibbon(){window.SiteTooltip?.hide();ribbonPopup?.remove();ribbonPopup=null;}
    function updateRibbonMark(mark,f){
      const k=ribbonKey(f);
      if(k)mark.style.setProperty('--ribbon-color',ribbonColors[k]);else mark.style.removeProperty('--ribbon-color');
      mark.querySelector('.site-ribbon-fabric').dataset.ribbonColor=k;mark.setAttribute('aria-pressed',String(!!k));
      mark.dataset.tooltip=k?ribbonName(k)+'（變更最愛標記）':'設定最愛標記';
      mark.setAttribute('aria-label',mark.dataset.tooltip);
    }
    function refreshRibbonMarks(){
      const byId=new Map(bmData.favorites.map(f=>[String(f.id),f]));
      document.querySelectorAll('#bmGridScroll .bm-card[data-fav-id]').forEach(card=>{const f=byId.get(card.dataset.favId),mark=card.querySelector('.bm-favorite-mark');if(f&&mark)updateRibbonMark(mark,f);});
    }
    function setRibbon(f,k){
      const before=getVisibleFavorites().map(x=>x.id).join('\n');
      f.isFavorite=!!k;f.favoriteRibbon=k||null;saveBmData(false);closeRibbon();
      const badge=document.querySelector('[data-theme-id="__favorite"] .bm-tab-count');
      if(badge&&badge.textContent!==String(starredFavorites().length)){badge.textContent=starredFavorites().length;document.getElementById('bmSidebar')?._moveCategory?.(false);}
      if(before!==getVisibleFavorites().map(x=>x.id).join('\n'))renderBookmarkContent();else refreshRibbonMarks();
    }
    function toggleFavorite(f){setRibbon(f,f.isFavorite?'':'yellow');}
    function ribbonButton(k,label){const b=document.createElement('button');b.type='button';b.className='bm-ribbon-choice';b.dataset.tooltip=label;b.setAttribute('aria-label',label);if(k){const i=document.createElement('span');i.className='bm-ribbon-swatch';i.innerHTML='<span class="site-ribbon-fabric"></span>';i.firstElementChild.dataset.ribbonColor=k;i.style.setProperty("--ribbon-color",ribbonColors[k]);b.append(i);}else b.textContent='×';return b;}
    function syncRibbonPanel(){
      const panel=document.querySelector('.bm-viewbar .bm-ribbon-panel');if(!panel)return;
      const pin=panel.querySelector('.bm-pin');
      panel.querySelectorAll('[data-ribbon]').forEach(b=>b.remove());
      for(const k of enabledRibbonKeys()){const b=ribbonButton(k,ribbonName(k));b.dataset.ribbon=k;b.dataset.scope=k;b.onclick=()=>{ribbonFilter.has(k)?ribbonFilter.delete(k):ribbonFilter.add(k);ribbonFilterEnabled=ribbonFilter.size>0;refreshQuick();};panel.insertBefore(b,pin);}
    }
    function openRibbon(anchor,f){
      if(ribbonPopup){const same=ribbonPopup.anchor===anchor;closeRibbon();if(same)return;}
      const p=document.createElement('div');p.className='bm-icon-picker bm-ribbon-picker';p.anchor=anchor;ribbonPopup=p;
      let anchorRect=anchor.getBoundingClientRect();document.body.append(p);
      function position(){const r=anchor.isConnected?anchor.getBoundingClientRect():anchorRect;p.style.left=Math.max(8,Math.min(innerWidth-p.offsetWidth-8,r.left))+'px';p.style.top=Math.max(8,Math.min(innerHeight-p.offsetHeight-8,r.bottom+6))+'px';}
      function button(icon,label,action){const b=document.createElement('button');b.type='button';b.innerHTML=resolveIcon(icon);b.dataset.tooltip=label;b.setAttribute('aria-label',label);b.onclick=action;return b;}
      let commitDraft=()=>{};
      function backToPicker(){commitDraft(true);}
      function header(managing){const h=document.createElement('header');h.className='app-modal-header';if(managing){const back=button('bookmarkChevronLeft','儲存並返回',backToPicker);back.className='app-modal-header-close bm-popup-back';h.append(back);}else{const ico=document.createElement('span');ico.className='app-modal-header-icon';ico.innerHTML=resolveIcon('bookmark');h.append(ico);}const info=document.createElement('div');info.className='app-modal-header-info';const title=document.createElement('h2');title.className='app-modal-header-title';title.textContent=managing?'管理最愛標記':f?'設定最愛標記':'最愛標記篩選';info.append(title);const x=button('cancel',managing?'儲存並關閉':'關閉',()=>managing?commitDraft(false):closeRibbon());x.className='app-modal-header-close';x.innerHTML='✕';h.append(info,x);p.append(h);}
      function show(managing){window.SiteTooltip?.hide();commitDraft=()=>{};const oldHeight=p.offsetHeight;const oldWidth=p.offsetWidth;const wasManaging=p.classList.contains('managing');p.getAnimations().forEach(a=>a.cancel());p.replaceChildren();p.classList.toggle('managing',managing);header(managing);const body=document.createElement('div');body.className='bm-ribbon-page';p.append(body);
        if(!managing){const grid=document.createElement('div');grid.className='bm-ribbon-grid';body.append(grid);const keys=enabledRibbonKeys();if(f&&ribbonKey(f)&&!keys.includes(ribbonKey(f)))keys.push(ribbonKey(f));for(const k of keys){const b=ribbonButton(k,ribbonName(k));b.setAttribute('aria-pressed',String(f?ribbonKey(f)===k:ribbonFilter.has(k)));b.onclick=()=>{if(f)setRibbon(f,ribbonKey(f)===k?'':k);else{ribbonFilter.has(k)?ribbonFilter.delete(k):ribbonFilter.add(k);ribbonFilterEnabled=ribbonFilter.size>0;b.setAttribute('aria-pressed',String(ribbonFilter.has(k)));refreshQuick();}};grid.append(b);}grid.append(button('setting','管理最愛標記',()=>show(true)));}
        else{const draft=new Set(enabledRibbonKeys()),inputs={};const form=document.createElement('div');form.className='bm-ribbon-names';body.append(form);const labels=document.createElement('div');labels.className='bm-ribbon-labels';labels.innerHTML='<span>標記名稱</span><span>啟用</span>';form.append(labels);for(const k of Object.keys(ribbonColors)){const row=document.createElement('div');row.className='bm-ribbon-name-row';const sw=document.createElement('span');sw.className='bm-ribbon-swatch';sw.innerHTML='<span class="site-ribbon-fabric"></span>';sw.firstElementChild.dataset.ribbonColor=k;sw.style.setProperty("--ribbon-color",ribbonColors[k]);const input=document.createElement('input');input.type='text';input.value=ribbonName(k);input.maxLength=30;input.setAttribute('aria-label',ribbonDefaults[k]);inputs[k]=input;const toggle=document.createElement('button');toggle.type='button';toggle.className='setting-switch';toggle.setAttribute('role','switch');toggle.setAttribute('aria-label','啟用 '+ribbonDefaults[k]);toggle.append(document.createElement('span'));const sync=()=>{toggle.classList.toggle('on',draft.has(k));toggle.setAttribute('aria-checked',String(draft.has(k)));input.disabled=!draft.has(k);sw.style.opacity='1';};toggle.onclick=()=>{draft.has(k)?draft.delete(k):draft.add(k);sync();};sync();row.append(sw,input,toggle);form.append(row);}commitDraft=(returnToPicker=true)=>{const names=Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value.trim()||ribbonDefaults[k]]));const enabled=Object.keys(ribbonColors).filter(k=>draft.has(k));const changed=Object.keys(ribbonColors).some(k=>names[k]!==ribbonName(k))||enabled.join(',')!==enabledRibbonKeys().join(',');if(!changed){returnToPicker?show(false):closeRibbon();return;}const before=getVisibleFavorites().map(x=>x.id).join('\n');const oldFilter=[...ribbonFilter].join(',');bmData.ribbonNames=names;bmData.ribbonEnabled=enabled;for(const k of ribbonFilter)if(!draft.has(k))ribbonFilter.delete(k);ribbonFilterEnabled=ribbonFilter.size>0;saveBmData(false);syncRibbonPanel();if(before!==getVisibleFavorites().map(x=>x.id).join('\n')||oldFilter!==[...ribbonFilter].join(','))renderBookmarkContent();else{refreshRibbonMarks();const bar=document.querySelector('.bm-viewbar');if(bar){bar.querySelectorAll('[data-ribbon]').forEach(b=>b.setAttribute('aria-pressed',String(ribbonFilter.has(b.dataset.ribbon))));const summary=bar.querySelector('.bm-ribbon-summary');if(summary&&ribbonFilter.size){summary.dataset.tooltip=[...ribbonFilter].map(ribbonName).join('、');summary.setAttribute('aria-label',summary.dataset.tooltip);}layoutToolbar(bar);}}if(f)f=bmData.favorites.find(item=>item.id===f.id)||f;const replacement=f?[...document.querySelectorAll('.bm-card')].find(c=>c.dataset.favId===f.id)?.querySelector('.bm-favorite-mark'):document.querySelector('.bm-ribbon-summary');if(replacement){anchor=replacement;p.anchor=replacement;anchorRect=replacement.getBoundingClientRect();}returnToPicker?show(false):closeRibbon();};}
        position();if(oldHeight&&wasManaging!==managing&&!matchMedia('(prefers-reduced-motion: reduce)').matches){const height=p.offsetHeight,width=p.offsetWidth;p.animate([{height:oldHeight+'px',width:oldWidth+'px',overflow:'hidden'},{height:height+'px',width:width+'px',overflow:'hidden'}],{duration:160,easing:'ease-out'});body.style.setProperty('--bm-ribbon-slide',managing?'8px':'-8px');}}
      show(false);
    }
    document.addEventListener('pointerdown',e=>{if(ribbonPopup&&!ribbonPopup.contains(e.target)&&!ribbonPopup.anchor.contains(e.target))closeRibbon();});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&ribbonPopup){e.stopPropagation();closeRibbon();}},true);window.addEventListener('resize',closeRibbon);

    function displayThemes(){return [...bmData.themes.filter(t=>t.id==='all'),recentTheme,favoriteTheme,...bmData.themes.filter(t=>t.id!=='all')];}
    function getThemeName(themeId) { if(themeId==='__favorite')return favoriteTheme.name; if(themeId==='__recent')return recentTheme.name;
      var t = bmData.themes.find(function (th) { return th.id === themeId; });
      return t ? t.name : '未分類';
    }

    // ── Helper: get favorites for current view ───────────────────────
    let quickQuery='', quickTags=[], quickDraft='', quickLogic=localStorage.getItem('bm-quick-logic')||'AND', sortExpanded=localStorage.getItem('bm-sort-pin')==='1', columnExpanded=localStorage.getItem('bm-column-pin')==='1', lastContentTheme=null;
    let resultMode="all", quickTimer;
    let sortPin=sortExpanded,columnPin=columnExpanded, resultFav=null, quickIndex=0, quickSignature="", autoSignature="", visibleQuick=[], previousHits=new Set();
    const terms=()=>[...new Set([...quickTags,quickDraft.trim()].filter(Boolean))];
    let matchCase=localStorage.getItem('bm-match-case')==='1';
    const fold=t=>matchCase?String(t||''):String(t||'').toLowerCase();
    const matches=(text,t)=>fold(text).includes(fold(t));
    const sortAsc=m=>sortState().mode===m?sortState().asc:(sortState().directions?.[m]??(m==='name'));
    const sortIcon=m=>m==='manual'?'sort':'bookmarkSort'+({name:'Name',created:'Created',updated:'Updated',recent:'Recent',frequency:'Frequency'}[m]);
    const sortLabel=m=>(sortOptions.find(o=>o[0]===m)?.[1]||'排序')+(m==='manual'?'': '：'+(m==='name'?(sortAsc(m)?'A–Z':'Z–A'):m==='frequency'?(sortAsc(m)?'由低到高':'由高到低'):(sortAsc(m)?'最舊優先':'最新優先')));
    function chooseSort(m){const asc=sortState().mode===m?!sortAsc(m):sortAsc(m);setSort({mode:m,asc,directions:{...sortState().directions,[m]:asc}});renderBookmarkContent();if(m==='manual')window.plugins['bookmark-sort'].open();}
    function highlight(el,text){el.replaceChildren();const ts=terms().sort((a,b)=>b.length-a.length);let pos=0;while(pos<text.length){let best=-1,tag='';for(const t of ts){const i=fold(text).indexOf(fold(t),pos);if(i>=0&&(best<0||i<best)){best=i;tag=t;}}if(best<0){el.append(document.createTextNode(text.slice(pos)));break;}el.append(document.createTextNode(text.slice(pos,best)));const m=document.createElement('mark');m.className='bm-hit-color-'+(terms().indexOf(tag)<10?terms().indexOf(tag):'x');m.textContent=text.slice(best,best+tag.length);el.append(m);pos=best+tag.length;}}
    function refreshQuick(){quickQuery=terms().join(' ');const sig=JSON.stringify([terms(),quickScopes,quickLogic,matchCase]);if(sig!==quickSignature){quickSignature=sig;const old=visibleQuick[quickIndex]?.id;resultFav=old?visibleQuick.find(f=>f.id===old):null;resultMode="all";resetQuickScroll();}renderBookmarkContent();}
    const hitCount=f=>quickScopes.includes('content')?String(f.content||'').split('\n').filter(l=>terms().some(t=>matches(l,t))).length:0;
    const matchParts=f=>({title:quickScopes.includes('title')&&terms().some(t=>matches(f.title,t))?1:0,content:hitCount(f),url:quickScopes.includes('url')&&terms().some(t=>matches(f.url,t))?1:0});
    const totalHits=f=>Object.values(matchParts(f)).reduce((a,b)=>a+b,0);
    function navigateQuick(delta){if(!visibleQuick.length)return;quickIndex=(quickIndex+delta+visibleQuick.length)%visibleQuick.length;const f=visibleQuick[quickIndex];showHits(f,resultMode);renderBookmarkContent();requestAnimationFrame(()=>{const el=[...document.querySelectorAll('.bm-card')].find(c=>c.dataset.favId===f.id);const sc=document.getElementById('bmGridScroll');if(el&&sc){const r=el.getBoundingClientRect(),a=sc.getBoundingClientRect();sc.scrollTo({top:sc.scrollTop+r.top-a.top-(sc.clientHeight-r.height)/2,behavior:'smooth'});}});}

    function clearQuick(){clearTimeout(quickTimer);resultMode="all";quickTags=[];quickDraft='';quickQuery='';resultFav=null;quickIndex=0;quickSignature=autoSignature='';previousHits.clear();window.BmQuickResults?.close();}
    function commitQuick(){clearTimeout(quickTimer);if(quickDraft.trim()&&!quickTags.includes(quickDraft.trim()))quickTags.push(quickDraft.trim());quickDraft='';window.bmSearchHistory?.save({tags:quickTags,logic:quickLogic,scopes:quickScopes,matchCase});refreshQuick();}
    function showHits(fav,mode='single'){if(!fav)return;resultMode=mode;resultFav=fav;const items=(mode==='all'?visibleQuick:[fav]).map(f=>({fav:f,type:bookmarkType(f),parts:matchParts(f)}));window.BmQuickResults.show(items,fav.id,terms(),document.getElementById('app-content'),highlight,mode,id=>{resultFav=visibleQuick.find(f=>f.id===id)||resultFav;quickIndex=Math.max(0,visibleQuick.findIndex(f=>f.id===id));const counter=document.querySelector('.bm-quick-counter');if(counter)counter.textContent=`${quickIndex+1}/${visibleQuick.length}`;document.querySelectorAll('.bm-card').forEach(c=>{const active=c.dataset.favId===id;c.classList.toggle('bm-quick-current',active);c.querySelector('.bm-hit-count')?.classList.toggle('active',active);if(active){const sc=document.getElementById('bmGridScroll');if(sc){const r=c.getBoundingClientRect(),a=sc.getBoundingClientRect();if(r.top<a.top||r.bottom>a.bottom||r.left<a.left||r.right>a.right)c.scrollIntoView({block:'nearest',inline:'nearest',behavior:'smooth'});}}});},matchCase);updateGridScroll();}
    function layoutToolbar(bar){
      if(!bar.isConnected)return;
      const width=bar.clientWidth, search=bar.querySelector('.bm-quick-search');
      const heading=bar.querySelector('.bm-view-heading'), sort=bar.querySelector('.bm-sort-box'), track=bar.querySelector('.bm-switch-track');
      const measure=(el)=>{const clone=el.cloneNode(true);clone.style.cssText='position:absolute;visibility:hidden;width:max-content;max-width:none;min-width:0;transition:none;pointer-events:none';bar.append(clone);const w=clone.getBoundingClientRect().width;clone.remove();return w;};
      const wasDouble=bar.classList.contains('bm-double');
      const wantSearch=search.classList.contains('open')&&!search.dataset.autoOpen || !!terms().length;
      const style=getComputedStyle(bar), available=width-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
      const headingWidth=measure(heading), searchWidth=wantSearch?Math.max(360,Math.min(560,measure(search))):48;
      const groups=[['ribbon','.bm-ribbon-panel','.bm-ribbon-filter .bm-split-button',ribbonExpanded||ribbonPin,56,400],['sort','.bm-sort-panel','.bm-sort-box .bm-split-button',sortExpanded||sortPin,84,410],['column','.bm-column-expand','.bm-list-split',columnExpanded||(viewMode==='list'&&columnPin),144,280]];
      const full=['.bm-ribbon-filter','.bm-sort-box','.bm-switch-track'].reduce((n,sel)=>n+measure(bar.querySelector(sel)),0)+16;
      const double=available<headingWidth+searchWidth+full+24+(wasDouble?16:0);
      bar.classList.toggle('bm-double',double);bar.classList.toggle('bm-tight',width<650);
      if(double&&!search.classList.contains('open')){search.classList.add('open');search.dataset.autoOpen='1';}
      if(!double&&search.dataset.autoOpen){delete search.dataset.autoOpen;if(!terms().length)search.classList.remove('open');}
      const open=search.classList.contains('open');search.querySelector('.bm-quick-scopes').inert=!open;search.querySelector('input').tabIndex=open?0:-1;
      const compact=false; bar.classList.toggle('bm-flow-rows',double && available<headingWidth+full+24);
      bar.classList.remove('bm-compact','bm-ribbon-compact');bar.classList.toggle('bm-independent-compact',compact);
      let bottom=bar.getBoundingClientRect().bottom+6;
      const bounds=bar.getBoundingClientRect();
      const leftEdge=Math.max(8,bounds.left+4), rightEdge=Math.min(innerWidth-8,bounds.right-4);
      for(const [kind,sel,anchor,active] of groups){
        const panel=bar.querySelector(sel),a=bar.querySelector(anchor);if(!panel||!a)continue;
        const floating=compact&&active;panel.classList.toggle('bm-independent-floating',floating);panel.inert=!active;
        panel.style.left='';panel.style.top='';panel.style.removeProperty('--bm-popup-limit');
        if(floating){
          panel.style.setProperty('--bm-popup-limit',Math.max(0,rightEdge-leftEdge)+'px');
          panel.style.left='0px';panel.style.top='0px';
          const r=a.getBoundingClientRect(), origin=panel.getBoundingClientRect();
          const w=origin.width;
          const x=Math.max(leftEdge,Math.min(r.left,rightEdge-w));
          panel.style.left=(x-origin.left)+'px';panel.style.top=(bottom-origin.top)+'px';
          bottom+=panel.getBoundingClientRect().height+6;
        }
      }
      const rowGroups = ['.bm-ribbon-filter','.bm-sort-box','.bm-switch-track'].map(sel=>bar.querySelector(sel));
      rowGroups.forEach((el,i)=>{if(!el)return;const next=rowGroups[i+1],prev=rowGroups[i-1];const same=(a,b)=>a&&b&&Math.abs((a.top+a.bottom)-(b.top+b.bottom))<16;const rect=el.getBoundingClientRect();el.classList.toggle('bm-row-end',!same(rect,next?.getBoundingClientRect()));el.classList.toggle('bm-row-start',!same(rect,prev?.getBoundingClientRect()));});
      syncToolbarIndicators(bar);
    }
    function syncToolbarIndicators(bar){
      for(const [selector,target] of [['.bm-sort-indicator','.bm-sort-panel [data-sort][aria-pressed=true]'],['.bm-column-indicator','.bm-list-columns [data-count][aria-pressed=true]'],['.bm-switch-indicator','.bm-switch-track [data-mode][aria-pressed=true]']]){
        const indicator=bar.querySelector(selector),button=bar.querySelector(target);if(!indicator||!button)continue;
        const parent=indicator.offsetParent;if(!parent||!button.getClientRects().length)continue;
        const a=parent.getBoundingClientRect(),b=button.getBoundingClientRect();if(!b.width)continue;
        indicator.style.setProperty('--bm-slide-x',`${b.left-a.left-parent.clientLeft}px`);
        indicator.style.setProperty('--bm-slide-y',`${b.top-a.top-parent.clientTop}px`);
        indicator.style.setProperty('--bm-slide-w',`${b.width}px`);indicator.style.setProperty('--bm-slide-h',`${b.height}px`);
      }
    }
    document.addEventListener('pointerdown',e=>{if(!document.querySelector('.bm-viewbar')||e.target.closest('.bm-ribbon-filter,.bm-sort-box,.bm-switch-track'))return;let changed=false;if(ribbonExpanded&&!ribbonPin){ribbonExpanded=false;changed=true;}if(sortExpanded&&!sortPin){sortExpanded=false;changed=true;}if(columnExpanded&&!columnPin){columnExpanded=false;changed=true;}if(changed)requestAnimationFrame(renderBookmarkContent);});
    function updatePin(root,pinned){const b=root.querySelector('.bm-pin');b.innerHTML=resolveIcon(pinned?'bookmarkPinned':'bookmarkPin');b.dataset.tooltip=pinned?'取消釘選':'固定展開';}
    function pinButton(kind){const b=document.createElement('button');b.className='bm-pin';b.innerHTML=resolveIcon('bookmarkPin');b.dataset.tooltip='固定展開';b.onclick=()=>{if(kind==='sort'){sortPin=!sortPin;sortExpanded=true;localStorage.setItem('bm-sort-pin',sortPin?'1':'0');}else{columnPin=!columnPin;columnExpanded=true;localStorage.setItem('bm-column-pin',columnPin?'1':'0');}renderBookmarkContent();};return b;}

    const quickFields=['title','content','url'];
    let quickScopes=[...quickFields];
    try { const saved=JSON.parse(localStorage.getItem('site-bookmark-quick-scopes')); if(Array.isArray(saved)&&saved.some(x=>quickFields.includes(x)))quickScopes=quickFields.filter(x=>saved.includes(x)); } catch(_) {}
    function resetQuickScroll(){const el=document.getElementById('bmGridScroll');if(el){if(gridScroll)gridScroll.velocity=0;el.scrollTop=0;el.scrollLeft=0;}}
    const sortOptions=[['manual','自訂排序','≡'],['name','名稱','A–Z'],['created','建立時間','＋'],['updated','修改時間','✎'],['recent','最近查看','◷'],['frequency','使用頻率','▥']];
    function sortState(){return bmData.sortSettings[currentThemeId]||{mode:currentThemeId==='__recent'?'recent':'manual',asc:currentThemeId!=='__recent',ids:[]};}
    function setSort(patch){bmData.sortSettings[currentThemeId]={...sortState(),...patch};saveBmData();}
    function getVisibleFavorites() {
      const list=currentThemeId==='__favorite'?starredFavorites():currentThemeId==='__recent'?recentFavorites():currentThemeId==='all'?bmData.favorites:bmData.favorites.filter(f=>f.themeIds?.includes(currentThemeId));
      const state=sortState(), ranks=new Map((state.ids||[]).map((id,i)=>[id,i]));
      const value=f=>({created:f.createdAt,updated:f.updatedAt,recent:recentViews[f.id]?.lastViewedAt,frequency:recentViews[f.id]?.viewCount||0})[state.mode];
      return [...list].filter(f=>!ribbonFilterEnabled||!ribbonFilter.size||ribbonFilter.has(ribbonKey(f))).sort((a,b)=>{if(state.mode==='manual')return (ranks.get(a.id)??Infinity)-(ranks.get(b.id)??Infinity)||0;if(state.mode==='name')return a.title.localeCompare(b.title,'zh-Hant',{numeric:true,sensitivity:'accent'})*(state.asc?1:-1);const x=value(a),y=value(b);if(x==null||y==null)return x==null?(y==null?0:1):-1;return (x-y)*(state.asc?1:-1);});
    }
    const allIcon=resolveIcon('bookmarkAll');
    function themeIcon(t){return ['all','__recent','__favorite'].includes(t?.id)?'<span class="bm-category-icon">'+(t.id==='all'?allIcon:resolveIcon(t.id==='__recent'?'bmSystemRecent':'bmSystemFavorite'))+'</span>':window.BmIcons.html(t?.icon||'📌');}
    let gridScroll=null;
    function cleanupGridScroll(){gridScroll?.destroy();gridScroll=null;}
    window.bmCleanupScroll=cleanupGridScroll;
    function updateGridScroll(){requestAnimationFrame(()=>gridScroll?.updateScrollbar());}
    // ── Sidebar layout calculator (init-level, shared with openTabSettings) ──
    function applySidebarLayout() {
      var sidebar = _currentSidebar;
      if (!sidebar) return;
      var tb = document.getElementById('toolbar');
      var tbW = 0, tbH = 0, tbPos = 'right';
      if (tb) {
        var tbRect = tb.getBoundingClientRect();
        tbW = tbRect.width;
        tbH = tbRect.height;
        tbPos = document.body.classList.contains('tb-right') ? 'right'
              : document.body.classList.contains('tb-left') ? 'left'
              : document.body.classList.contains('tb-top') ? 'top'
              : document.body.classList.contains('tb-bottom') ? 'bottom' : 'right';
      }
      if (!sidebar.isConnected) return;
      const effective = tabOverflow==='wrap' && innerWidth<900?'dropdown':tabOverflow;
      if(['top','bottom'].includes(tabPosition) && sidebar.dataset.effectiveOverflow!==effective && !sidebar._dragging){renderBookmarks();return;}
      const edges={top:0,right:0,bottom:0,left:0};
      edges[tbPos]=(tbPos==='left'||tbPos==='right')?tbW:tbH;
      const vertical=tabPosition==='left'||tabPosition==='right';
      sidebar.style.position='fixed';
      for(const side of Object.keys(edges)) sidebar.style[side]=edges[side]+'px';
      sidebar.style[({left:'right',right:'left',top:'bottom',bottom:'top'})[tabPosition]]='auto';
      if(vertical){sidebar.style.width=Math.min(Math.max(100,Number(localStorage.getItem('bm-size-'+tabPosition))||160),Math.max(100,(innerWidth-edges.left-edges.right)*.4))+'px';sidebar.style.height='auto';}
      else {sidebar.style.width='auto';const rows=effective==='wrap'?(Number(localStorage.getItem('bm-size-'+tabPosition))||0):0;sidebar.style.height=rows?Math.min(rows*44,Math.max(44,(innerHeight-edges.top-edges.bottom)*.4))+'px':'auto';}
      edges[tabPosition]+=vertical?sidebar.getBoundingClientRect().width:sidebar.getBoundingClientRect().height;
      const content=document.getElementById('app-content');content.style.height=`${Math.max(100,innerHeight-edges.top-edges.bottom)}px`;
      for(const side of Object.keys(edges)) document.body.style['padding'+side[0].toUpperCase()+side.slice(1)]=edges[side]+'px';
      updateGridScroll();
      if(!sidebar._splitter){const handle=document.createElement('div');handle.className='bm-splitter';handle.dataset.side=tabPosition;sidebar.append(handle);sidebar._splitter=handle;handle.onpointerdown=e=>{e.preventDefault();handle.setPointerCapture(e.pointerId);sidebar._dragging=true;const initial=vertical?sidebar.offsetWidth:sidebar.offsetHeight;const origin=vertical?e.clientX:e.clientY;handle.onpointermove=ev=>{const delta=((vertical?ev.clientX:ev.clientY)-origin)*(['right','bottom'].includes(tabPosition)?-1:1);const size=initial+delta;localStorage.setItem('bm-size-'+tabPosition,vertical?Math.max(100,size):Math.max(1,Math.round(size/44)));if(!vertical){tabOverflow='wrap';self.saveData(tabOverflow,'bookmarkTabOverflow');if(innerWidth>=900){sidebar.classList.remove('bm-overflow-scroll','bm-overflow-dropdown');sidebar.classList.add('bm-overflow-wrap');}}applySidebarLayout();};handle.onpointerup=handle.onpointercancel=()=>{handle.onpointermove=null;sidebar._dragging=false;if(!vertical){if(Number(localStorage.getItem('bm-size-'+tabPosition))===1){tabOverflow='dropdown';self.saveData(tabOverflow,'bookmarkTabOverflow');}renderBookmarks();}};};handle.ondblclick=()=>{localStorage.removeItem('bm-size-'+tabPosition);applySidebarLayout();};}

    }

    // ── Context menu ─────────────────────────────────────────────────
    var activeCtxMenu = null;

    function removeCtxMenu() {
      if (activeCtxMenu) {
        activeCtxMenu.remove();
        activeCtxMenu = null;
      }
    }

    document.addEventListener('click', function () { removeCtxMenu(); });

    function showBookmarkCtxMenu(x, y, favId) {
      removeCtxMenu();
      var menu = document.createElement('div');
      menu.className = 'bm-ctx-menu';
      menu.style.left = x + 'px';
      menu.style.top = y + 'px';

      var editBtn = document.createElement('button');
      editBtn.textContent = '編輯';
      editBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        removeCtxMenu();
        window.plugins['bookmark-editor'].open({id:favId});
      });

      var copyBtn = document.createElement('button');
      copyBtn.textContent = '複製';
      copyBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        removeCtxMenu();
        var src = bmData.favorites.find(function (f) { return f.id === favId; });
        if (!src) return;
        var clone = JSON.parse(JSON.stringify(src));
        clone.id = 'fav_' + Date.now() + '_' + Math.random().toString(36).slice(2,7); clone.createdAt=clone.updatedAt=Date.now();
        var base = clone.title.replace(/-copy\(\d+\)$/, '');
        var n = 1;
        while (bmData.favorites.some(function (f) { return f.title === base + '-copy(' + n + ')'; })) n++;
        clone.title = base + '-copy(' + n + ')';
        bmData.favorites.push(clone);
        saveBmData();
        renderBookmarks();
        showToast('書籤已複製');
      });

      var deleteBtn = document.createElement('button');
      deleteBtn.textContent = '刪除';
      deleteBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        removeCtxMenu();
        showDeleteConfirm(favId);
      });

      const previewFav = bmData.favorites.find(f => f.id === favId);
      if(previewFav){const star=document.createElement('button');star.textContent=previewFav.isFavorite===true?'設定最愛標記':'加入最愛';star.onclick=e=>{e.stopPropagation();const rect=star.getBoundingClientRect();removeCtxMenu();const anchor=document.createElement('span');anchor.style.cssText=`position:fixed;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;pointer-events:none`;document.body.append(anchor);openRibbon(anchor,previewFav);anchor.remove();};menu.append(star);}
      if (snapshotFor(previewFav)) {
        const preview = document.createElement('button'); preview.textContent = '截圖預覽';
        preview.onclick = e => { e.stopPropagation(); removeCtxMenu(); showThumbnail(previewFav); };
        menu.appendChild(preview);
      }
      menu.appendChild(editBtn);
      menu.appendChild(copyBtn);
      menu.appendChild(deleteBtn);
      menu.addEventListener('click', function (e) { e.stopPropagation(); });
      document.body.appendChild(menu);
      activeCtxMenu = menu;

      var rect = menu.getBoundingClientRect();
      if (rect.right > window.innerWidth) menu.style.left = (window.innerWidth - rect.width - 8) + 'px';
      if (rect.bottom > window.innerHeight) menu.style.top = (window.innerHeight - rect.height - 8) + 'px';
    }

    self.applyTabSettings = function(next) {
      tabPosition = next.position;
      tabOverflow = next.overflow;
      renderBookmarks();
      requestAnimationFrame(function() {
        requestAnimationFrame(applySidebarLayout);
      });
    };

    function showThemeCtxMenu(x, y, themeId) {
      removeCtxMenu();
      if (['all','__recent','__favorite'].includes(themeId)) return;

      var menu = document.createElement('div');
      menu.className = 'bm-ctx-menu';
      menu.style.left = x + 'px';
      menu.style.top = y + 'px';

      var renameBtn = document.createElement('button');
      renameBtn.textContent = '重新命名';
      renameBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        removeCtxMenu();
        openRenameTheme(themeId);
      });

      var deleteBtn = document.createElement('button');
      deleteBtn.textContent = '刪除主題';
      deleteBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        removeCtxMenu();
        showThemeDeleteConfirm(themeId);
      });

      menu.appendChild(renameBtn);
      menu.appendChild(deleteBtn);
      menu.addEventListener('click', function (e) { e.stopPropagation(); });
      document.body.appendChild(menu);
      activeCtxMenu = menu;

      var rect = menu.getBoundingClientRect();
      if (rect.right > window.innerWidth) menu.style.left = (window.innerWidth - rect.width - 8) + 'px';
      if (rect.bottom > window.innerHeight) menu.style.top = (window.innerHeight - rect.height - 8) + 'px';
    }

    // ── renderBookmarks ──────────────────────────────────────────────
    function capturePositions() {
      var map = {};
      document.querySelectorAll('.bm-card[data-fav-id]').forEach(function(el) {
        var r = el.getBoundingClientRect();
        map[el.dataset.favId] = { top: r.top, left: r.left };
      });
      return map;
    }

    function animateFlip(oldPositions) {
      document.querySelectorAll('.bm-card[data-fav-id]').forEach(function(el) {
        var id = el.dataset.favId;
        var old = oldPositions[id];
        if (!old) return;
        var now = el.getBoundingClientRect();
        var dx = old.left - now.left;
        var dy = old.top - now.top;
        if (dx === 0 && dy === 0) return;
        el.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        el.style.transition = 'none';
        requestAnimationFrame(function() {
          requestAnimationFrame(function() {
            el.classList.add('bm-flip');
            el.style.transform = '';
            el.style.transition = '';
            el.addEventListener('transitionend', function handler() {
              el.classList.remove('bm-flip');
              el.removeEventListener('transitionend', handler);
            });
          });
        });
      });
    }

    var _animateEntry = false;
    var _prevFavIds = new Set();
    function renderBookmarks() {
      window.plugins['bookmark-guest']?.refresh?.();
      loadBmData();
      if (typeof renderToolbar === 'function') renderToolbar();
      if (!['all','__recent','__favorite'].includes(currentThemeId) && !bmData.themes.find(function(t) { return t.id === currentThemeId; })) {
        currentThemeId = 'all';
        self.saveData(currentThemeId, 'bookmarkTheme');
      }
      var wrapper = document.getElementById('app-content');
      var oldPositions = capturePositions();
      cleanupGridScroll(); wrapper.innerHTML = '';

      var oldSidebar = document.getElementById('bmSidebar');
      if (oldSidebar) {
        _tabScrollNeedsFocus = false;
        oldSidebar._cleanup?.(); oldSidebar.remove();
      }

      if (bmData.favorites.length === 0) {
        _currentSidebar = null;
        document.body.classList.remove('bm-active', 'bm-pos-top', 'bm-pos-bottom', 'bm-pos-left', 'bm-pos-right');
        document.body.style.paddingTop = ''; document.body.style.paddingBottom = ''; document.body.style.paddingLeft = ''; document.body.style.paddingRight = '';
        var emptyDiv = document.createElement('div');
        emptyDiv.className = 'bm-empty';
        emptyDiv.innerHTML = `<div class="bm-empty-icon">${resolveIcon("bookmark", '#38bdf8', 64)}</div><div>尚無書籤</div><div style="font-size:12px;margin-top:4px">點擊工具列 <kbd style="background:var(--surface);border:1px solid var(--border);border-bottom-width:3px;border-radius:4px;padding:1px 6px;font-size:11px;color:var(--text)">+</kbd> 按鈕新增</div><div style="font-size:12px;margin-top:6px;color:var(--text-dim)">或拖曳 JSON 檔至畫面快速匯入</div>`;
        wrapper.appendChild(emptyDiv);
        return;
      }

      // Build sidebar (fixed, like toolbar)
      var sidebar = document.createElement('div');
      var isHorizontal = (tabPosition === 'top' || tabPosition === 'bottom');
      var effectiveOverflow = tabOverflow === 'wrap' && innerWidth < 900 ? 'dropdown' : tabOverflow;
      sidebar.dataset.effectiveOverflow = effectiveOverflow;
      sidebar.className = 'bm-sidebar bm-sb-' + tabPosition + (isHorizontal ? ' bm-overflow-' + effectiveOverflow : '');
      sidebar.id = 'bmSidebar';

      // Build theme buttons
      var tabContainer = isHorizontal ? document.createElement('div') : sidebar;
      if (isHorizontal) tabContainer.className = 'bm-tab-scroll';

      const slide = document.createElement('span'); slide.className='bm-category-indicator'; tabContainer.append(slide);
      function moveCategory(animate=false){const btn=tabContainer.querySelector('button.active'); if(!btn || btn.style.display==='none'){slide.style.opacity='0';return;} if(animate!==true)slide.style.transition='none';else slide.style.removeProperty('transition');slide.style.opacity='1';slide.style.width=btn.offsetWidth+'px';slide.style.height=btn.offsetHeight+'px';slide.style.transform=`translate(${btn.offsetLeft}px,${btn.offsetTop}px)`;if(animate!==true){slide.getBoundingClientRect();slide.style.removeProperty('transition');}}
      sidebar._moveCategory=moveCategory;
      displayThemes().forEach(function (theme) {
        var btn = document.createElement('button');
        if (theme.id === currentThemeId) btn.classList.add('active');
        var count = theme.id === '__favorite' ? starredFavorites().length : theme.id === '__recent' ? recentFavorites().length : theme.id === 'all'
          ? bmData.favorites.length
          : bmData.favorites.filter(function (f) { return f.themeIds && f.themeIds.indexOf(theme.id) !== -1; }).length;
        btn.innerHTML = themeIcon(theme) + ' ' + AppUtils.escHtml(theme.name) +
          '<span class="bm-tab-count">' + count + '</span>';
        btn.dataset.themeId = theme.id;
        if(!['all','__recent','__favorite'].includes(theme.id)){const ico=btn.querySelector('.bm-category-icon');ico.onclick=e=>{e.stopPropagation();window.BmIcons.open(ico,theme.icon,v=>{theme.icon=v;saveBmData();renderBookmarks();});};}
        if(theme.id==='__favorite')btn.classList.add('bm-system-end');
        btn.addEventListener('click', function () {
          if (currentThemeId === theme.id) return;
          _prevFavIds = new Set();
          document.querySelectorAll('.bm-card[data-fav-id]').forEach(function(c) {
            _prevFavIds.add(c.dataset.favId);
          });
          _animateEntry = true;
          currentThemeId = theme.id;
          self.saveData(currentThemeId, 'bookmarkTheme');
          // Update active class without rebuilding sidebar
          tabContainer.querySelectorAll('button').forEach(function(b) { b.classList.remove('active'); });
          btn.classList.add('active');
          moveCategory(true);
          // Update counts
          tabContainer.querySelectorAll('button').forEach(function(b, idx) {
            var t = displayThemes()[idx];
            if (!t) return;
            var c = t.id === '__favorite' ? starredFavorites().length : t.id === '__recent' ? recentFavorites().length : t.id === 'all' ? bmData.favorites.length : bmData.favorites.filter(function(f) { return f.themeIds && f.themeIds.indexOf(t.id) !== -1; }).length;
            var badge = b.querySelector('.bm-tab-count');
            if (badge) badge.textContent = c;
          });
          renderBookmarkContent();
        });
        btn.addEventListener('contextmenu', function (e) {
          e.preventDefault();
          showThemeCtxMenu(e.clientX, e.clientY, theme.id);
        });
        tabContainer.appendChild(btn);
      });

      if (isHorizontal) {
        // Left arrow
        var arrowLeft = document.createElement('button');
        arrowLeft.className = 'bm-tab-arrow';
        arrowLeft.innerHTML = resolveIcon('bookmarkChevronLeft');arrowLeft.dataset.tooltip='向左捲動';
        arrowLeft.addEventListener('click', function() {
          tabContainer.scrollLeft -= 120;
        });

        // Right arrow
        var arrowRight = document.createElement('button');
        arrowRight.className = 'bm-tab-arrow';
        arrowRight.innerHTML = resolveIcon('bookmarkChevronRight');arrowRight.dataset.tooltip='向右捲動';
        arrowRight.addEventListener('click', function() {
          tabContainer.scrollLeft += 120;
        });

        function updateArrows() {
          const overflow=tabContainer.scrollWidth>tabContainer.clientWidth+1;arrowLeft.classList.toggle('disabled', !overflow||tabContainer.scrollLeft <= 0);arrowLeft.disabled=!overflow||tabContainer.scrollLeft<=0;arrowRight.disabled=!overflow||tabContainer.scrollLeft>=tabContainer.scrollWidth-tabContainer.clientWidth-1;
          arrowRight.classList.toggle('disabled', tabContainer.scrollLeft >= tabContainer.scrollWidth - tabContainer.clientWidth - 1);
        }
        tabContainer.addEventListener('scroll', updateArrows);
        tabContainer.addEventListener('wheel', function(e) {
          e.preventDefault();
          e.stopPropagation();
          tabContainer.scrollLeft += (e.deltaY || e.deltaX);
        }, { passive: false });

        if (effectiveOverflow === 'scroll') {
          sidebar.appendChild(arrowLeft);
        }
        sidebar.appendChild(tabContainer);
        if (effectiveOverflow === 'scroll') {
          sidebar.appendChild(arrowRight);
        }

        // Only on first render (page load): scroll active tab into view
        setTimeout(function() {
          if (_tabScrollNeedsFocus) {
            _tabScrollNeedsFocus = false;
            tabContainer.style.scrollBehavior = 'auto';
            var activeBtn = tabContainer.querySelector('button.active');
            if (activeBtn) {
              var cw = tabContainer.clientWidth;
              var maxScroll = tabContainer.scrollWidth - cw;
              if (activeBtn.offsetLeft + activeBtn.offsetWidth > cw) {
                tabContainer.scrollLeft = maxScroll;
              }
            }
            tabContainer.style.scrollBehavior = '';
          }
          updateArrows();
        }, 50);

        // Fixed right section: dropdown select + gear
        var fixedSection = document.createElement('div');
        fixedSection.className = 'bm-tab-fixed';

        var overflowBtn = null;
        var overflowPopup = null;
        if (effectiveOverflow === 'dropdown') {
          overflowBtn = document.createElement('button');
          overflowBtn.className = 'bm-tab-overflow-btn';
          overflowBtn.innerHTML = resolveIcon('menu') + '<span class="bm-tab-overflow-badge">0</span>';
          overflowPopup = document.createElement('div');
          overflowPopup.className = 'bm-tab-overflow-popup';
          overflowBtn.addEventListener('click', function(e) {
            e.stopPropagation();
            var rect = overflowBtn.getBoundingClientRect();
            overflowPopup.style.top = tabPosition==='bottom'?'auto':(rect.bottom + 4)+'px';
            overflowPopup.style.bottom = tabPosition==='bottom'?(innerHeight-rect.top+4)+'px':'auto';
            overflowPopup.style.right = (window.innerWidth - rect.right) + 'px';
            overflowPopup.classList.toggle('open');
          });
          sidebar._outsideClick = function() { overflowPopup.classList.remove('open'); }; document.addEventListener('click', sidebar._outsideClick); sidebar._popup=overflowPopup;
          fixedSection.appendChild(overflowBtn);
          document.body.appendChild(overflowPopup);
        }

        // 只有下拉溢出模式需要固定區塊；設定入口已移至 Toolbar。
        if (effectiveOverflow === 'dropdown') sidebar.appendChild(fixedSection);
      }

      if (isHorizontal && effectiveOverflow === 'wrap') {
        wrapper.appendChild(sidebar);
        document.body.classList.remove('bm-active', 'bm-pos-top', 'bm-pos-bottom', 'bm-pos-left', 'bm-pos-right');
        document.body.classList.add('bm-active');
      } else {
        document.body.appendChild(sidebar);
        document.body.classList.remove('bm-active', 'bm-pos-top', 'bm-pos-bottom', 'bm-pos-left', 'bm-pos-right');
        document.body.classList.add('bm-active', 'bm-pos-' + tabPosition);
      }

      // ── 儲存 sidebar 參照，雙層 rAF 確保 layout 完全穩定後才計算 ──
      _currentSidebar = sidebar;
      sidebar._cleanup=()=>{sidebar._popup?.remove();if(sidebar._outsideClick)document.removeEventListener('click',sidebar._outsideClick);sidebar._dropdownObserver?.disconnect();sidebar._arrowObserver?.disconnect();sidebar._categoryObserver?.disconnect();};
      requestAnimationFrame(function() {
        requestAnimationFrame(function() {
          applySidebarLayout();
        });
      });

      // Dropdown mode: detect overflowing buttons, move to popup menu
      if (overflowBtn && overflowPopup && isHorizontal) {
        function recalcDropdown() {
          var themeButtons = tabContainer.querySelectorAll('button');
          themeButtons.forEach(function(btn) { btn.style.display = ''; });
          overflowPopup.innerHTML = '';
          fixedSection.style.display = 'none';
          overflowBtn.style.display = 'flex';
          if (tabContainer.scrollWidth > tabContainer.clientWidth + 1) fixedSection.style.display = 'flex';

          var containerWidth = tabContainer.clientWidth;
          var overflowCount = 0;
          themeButtons.forEach(function(btn, i) {
            if (btn.offsetLeft + btn.offsetWidth > containerWidth) {
              btn.style.display = 'none';
              var theme = displayThemes()[i];
              if (theme) {
                var menuItem = document.createElement('button');
                menuItem.innerHTML = themeIcon(theme) + ' ' + AppUtils.escHtml(theme.name);
                if (theme.id === currentThemeId) menuItem.classList.add('active');
                menuItem.addEventListener('click', function(e) {
                  e.stopPropagation();
                  overflowPopup.classList.remove('open');
                  currentThemeId = theme.id;
                  self.saveData(currentThemeId, 'bookmarkTheme');
                  _animateEntry = true;
                  renderBookmarks();
                });
                overflowPopup.appendChild(menuItem);
                overflowCount++;
              }
            }
          });
          moveCategory();
          if (overflowCount === 0) {
            fixedSection.style.display = 'none';
            overflowPopup.classList.remove('open');
          } else {
            fixedSection.style.display = 'flex'; overflowBtn.style.display = 'flex'; overflowBtn.style.visibility = 'visible';
            overflowBtn.querySelector('.bm-tab-overflow-badge').textContent = overflowCount;
          }
        }
        requestAnimationFrame(recalcDropdown);
        var _dropdownResizeObs = new ResizeObserver(function() { recalcDropdown(); });
        _dropdownResizeObs.observe(tabContainer); sidebar._dropdownObserver=_dropdownResizeObs;
      }

      if (isHorizontal && effectiveOverflow === 'scroll') {
        sidebar._arrowObserver=new ResizeObserver(function() { updateArrows(); }); sidebar._arrowObserver.observe(tabContainer);
      }

      sidebar._categoryObserver=new ResizeObserver(moveCategory); sidebar._categoryObserver.observe(tabContainer); requestAnimationFrame(moveCategory);
      renderBookmarkContent();
    }

    window.addEventListener('resize',applySidebarLayout);
    const toolbarResize=new ResizeObserver(()=>applySidebarLayout());const mainToolbar=document.getElementById('toolbar');if(mainToolbar)toolbarResize.observe(mainToolbar);
    const clearBookmarkFloat = () => document.querySelector('.bm-hover-float')?.remove();
    window.addEventListener('scroll', clearBookmarkFloat, true);
    window.addEventListener('resize', clearBookmarkFloat);
    function renderBookmarkContent() {
      window.SiteTooltip?.hide();
      var readerBg = document.querySelector('.bm-reader-bg');
      if (window.viewMode === 'bookmark' && readerBg && readerBg.style.display === 'none') {
        readerBg.style.removeProperty('display');
      }
      var wrapper = document.getElementById('app-content');
      document.querySelector('.bm-hover-float')?.remove();
      var oldPositions = capturePositions();
      // Clear only bookmark grid content, not sidebar
      var oldGrid = wrapper.querySelector('.bm-grid');
      if (oldGrid) oldGrid.remove();
      var oldEmpty = wrapper.querySelector('.bm-empty');
      if (oldEmpty) oldEmpty.remove();

      const existingBar = wrapper.querySelector('.bm-viewbar');
      let scroll=wrapper.querySelector('#bmGridScroll');
      if(!scroll){scroll=document.createElement('div');scroll.id='bmGridScroll';}
      if(lastContentTheme!==currentThemeId){clearTimeout(quickTimer);quickQuery=terms().join(' ');resultMode='all';resultFav=null;quickIndex=0;autoSignature='';previousHits.clear();window.BmQuickResults?.close();scroll.scrollTop=0;lastContentTheme=currentThemeId;}
      const allFavs=getVisibleFavorites();
      var visibleFavs=allFavs.filter(f=>!quickQuery||terms()[quickLogic==='AND'?'every':'some'](t=>quickScopes.some(k=>matches(f[k],t))));
      const bar = existingBar || document.createElement('div'); if (!existingBar) { bar.className = 'bm-viewbar';
      const heading = document.createElement('div'); heading.className = 'bm-view-heading';
      heading.innerHTML = '<span class="bm-heading-icon"></span><strong></strong>';
      heading.querySelector('strong').textContent = getThemeName(currentThemeId);
      const count = document.createElement('span'); count.textContent = '(' + visibleFavs.length + ')'; heading.append(count); bar.append(heading);

      const controls = document.createElement('div'); controls.className = 'bm-view-controls';
      const search=document.createElement('div');search.className='bm-quick-search';
      const input=document.createElement('input');input.placeholder='搜尋此分類';input.setAttribute('aria-label','搜尋此分類');input.dataset.tooltip='按 Enter 新增搜尋關鍵字，逗號及空格可作為搜尋內容';
      const searchBtn=document.createElement('button');searchBtn.innerHTML=resolveIcon('search');searchBtn.dataset.tooltip='快速搜尋';
      searchBtn.onclick=()=>{if(!search.classList.contains('open')){delete search.dataset.autoOpen;search.classList.add('open');renderBookmarkContent();input.focus();}else if(terms().length){commitQuick();showHits(visibleQuick[quickIndex],"all");input.focus();}else{search.classList.remove('open');renderBookmarkContent();}};
      input.oninput=e=>{quickDraft=input.value;clearTimeout(quickTimer);if(!e.isComposing)quickTimer=setTimeout(refreshQuick,300);};input.addEventListener('compositionend',()=>{quickDraft=input.value;clearTimeout(quickTimer);quickTimer=setTimeout(refreshQuick,300);});input.onkeydown=e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Enter'){e.preventDefault();commitQuick();input.focus();}else if(e.key==='Backspace'&&!input.value&&quickTags.length){quickTags.pop();refreshQuick();}else if(e.key==='Escape'){e.stopPropagation();clearQuick();search.classList.remove('open');renderBookmarkContent();}};
      const scopes=document.createElement('div');scopes.className='bm-quick-scopes';
      for(const [key,label,ico] of [['title','標題','bookmarkTitle'],['content','內文','bookmarkContent'],['url','網址','link']]){
        const b=document.createElement('button');b.type='button';b.dataset.scope=key;b.innerHTML=resolveIcon(ico);b.dataset.tooltip=label;b.setAttribute('aria-label',label);
        b.onclick=()=>{if(quickScopes.includes(key)){if(quickScopes.length===1)return;quickScopes=quickScopes.filter(k=>k!==key);}else quickScopes.push(key);scopes.querySelectorAll('[data-scope]').forEach(x=>x.setAttribute('aria-pressed',String(quickScopes.includes(x.dataset.scope))));localStorage.setItem('site-bookmark-quick-scopes',JSON.stringify(quickScopes));refreshQuick();};scopes.append(b);
      }
      const caseBtn=document.createElement('button');caseBtn.type='button';caseBtn.className='bm-case-toggle';caseBtn.textContent='Aa';caseBtn.dataset.tooltipSlide='1';caseBtn.onclick=()=>{matchCase=!matchCase;localStorage.setItem('bm-match-case',matchCase?'1':'0');refreshQuick();};const sep=document.createElement('i');sep.className='bm-case-separator';scopes.append(sep,caseBtn);
      const field=document.createElement('div');field.className='bm-quick-field';const tags=document.createElement('div');tags.className='bm-quick-tags';tags.append(input);
      const logic=document.createElement('button');logic.className='bm-quick-logic';logic.innerHTML='<span class="bm-logic-words"><span>and</span><span>or</span></span>';logic.onclick=()=>{quickLogic=quickLogic==='AND'?'OR':'AND';localStorage.setItem('bm-quick-logic',quickLogic);refreshQuick();};logic.dataset.tooltip=quickLogic==='AND'?'全部符合':'任一符合';logic.dataset.tooltipSlide='1';
      const detail=document.createElement('div');detail.className='bm-quick-detail';for(const [plugin,ico,label] of [['bookmark-search','seachbookmark','書籤詳細搜尋'],['bookmark-searchcontent','searchcontent','內文詳細搜尋']]){const b=document.createElement('button');b.innerHTML=resolveIcon(ico);b.dataset.tooltip=label;b.onclick=()=>window.plugins[plugin].open({tags:terms(),ids:getVisibleFavorites().map(f=>f.id),logic:quickLogic,scopes:quickScopes.slice(),matchCase});detail.append(b);}
      const nav=document.createElement('div');nav.className='bm-quick-nav';const counter=document.createElement('span');counter.className='bm-quick-counter';nav.append(counter);for(const [d,ico,label] of [[-1,'bookmarkSortUp','上一筆'],[1,'bookmarkSortDown','下一筆']]){const b=document.createElement('button');b.innerHTML=resolveIcon(ico);b.dataset.tooltip=label;b.onclick=()=>navigateQuick(d);nav.append(b);}const switcher=document.createElement('div');switcher.className='bm-search-switch';const slide=document.createElement('span');slide.className='bm-search-indicator';switcher.append(slide,searchBtn,...detail.children);switcher.querySelectorAll('button').forEach((b,i)=>{if(!i)return;const action=b.onclick;b.onclick=()=>{switcher.style.setProperty('--search-index',i);switcher.dataset.index=i;action();const watch=()=>{if(document.querySelector('dialog[open]')||document.querySelector('#bmSearchBg.open,#bmscBg.open')){setTimeout(watch,200);}else {switcher.style.setProperty('--search-index',0);switcher.dataset.index=0;}};setTimeout(watch,300);};});const clear=document.createElement('button');clear.className='bm-quick-clear';clear.innerHTML=resolveIcon('cancel');clear.dataset.tooltip='清除全部搜尋條件';clear.onclick=()=>{clearQuick();renderBookmarkContent();input.focus();};field.append(scopes,tags,clear,logic,nav,switcher);window.bmSearchHistory?.attach(field,null,item=>{quickTags=item.tags.slice();quickDraft='';quickLogic=item.logic;quickScopes=item.scopes.filter(x=>['title','content','url'].includes(x));if(!quickScopes.length)quickScopes=['title','content','url'];matchCase=item.matchCase;refreshQuick();});search.append(field);controls.append(search);const rf=document.createElement('div');rf.className='bm-ribbon-filter';const rs=document.createElement('div');rs.className='bm-split-button';const summary=document.createElement('button');summary.className='bm-ribbon-summary';summary.onclick=()=>{ribbonExpanded=true;renderBookmarkContent();};summary.oncontextmenu=e=>{e.preventDefault();openRibbon(summary,null);};const ra=document.createElement('button');ra.className='bm-split-arrow';ra.dataset.tooltip='展開／收合緞帶';ra.onclick=()=>{ribbonExpanded=!ribbonExpanded;if(!ribbonExpanded){ribbonPin=false;localStorage.setItem('bm-ribbon-pin','0');}renderBookmarkContent();};rs.append(summary,ra);const rp=document.createElement('div');rp.className='bm-ribbon-panel';for(const k of enabledRibbonKeys()){const b=ribbonButton(k,ribbonName(k));b.dataset.ribbon=k;b.dataset.scope=k;b.onclick=()=>{ribbonFilter.has(k)?ribbonFilter.delete(k):ribbonFilter.add(k);ribbonFilterEnabled=ribbonFilter.size>0;refreshQuick();};rp.append(b);}const pin=document.createElement('button');pin.className='bm-pin';pin.onclick=()=>{ribbonPin=!ribbonPin;ribbonExpanded=true;localStorage.setItem('bm-ribbon-pin',ribbonPin?'1':'0');renderBookmarkContent();};rp.append(pin);rf.append(rs,rp);controls.append(rf);
      const sortBox=document.createElement('div');sortBox.className='bm-sort-box';
      const sortBtn=document.createElement('button');sortBtn.innerHTML=resolveIcon('sort',null,20);sortBtn.dataset.tooltip='排序';sortBtn.onclick=()=>{chooseSort(sortState().mode)};const sortSplit=document.createElement('div');sortSplit.className='bm-split-button';const sortArrow=document.createElement('button');sortArrow.className='bm-split-arrow';sortArrow.dataset.tooltip='展開／收合排序設定';sortArrow.onclick=()=>{if(bar.classList.contains('bm-compact')||bar.dataset.popup){bar.dataset.popup=bar.dataset.popup==='sort'?'':'sort';layoutToolbar(bar);return;}sortExpanded=!sortExpanded;renderBookmarkContent();};sortSplit.append(sortBtn,sortArrow);sortBox.append(sortSplit);
      const sortPanel=document.createElement('div');sortPanel.className='bm-sort-panel';const sortIndicator=document.createElement('span');sortIndicator.className='bm-sort-indicator';sortPanel.append(sortIndicator);
      for(const [mode,label,icon] of sortOptions){const b=document.createElement('button');b.innerHTML=resolveIcon(sortIcon(mode));b.dataset.sort=mode;b.dataset.tooltip=label;b.setAttribute('aria-label',label);b.onclick=()=>{chooseSort(mode);};sortPanel.append(b);}
      const direction=document.createElement('button');direction.className='bm-sort-direction';direction.onclick=()=>{if(sortState().mode!=='manual')chooseSort(sortState().mode);};sortPanel.append(direction,pinButton('sort'));sortBox.append(sortPanel);controls.append(sortBox);
      const track = document.createElement('div'); track.className = 'bm-switch-track'; controls.append(track);
      const indicator = document.createElement('span'); indicator.className = 'bm-switch-indicator'; track.append(indicator);
      for (const [mode,label] of [['card','卡片'],['list','清單'],['small','小圖示']]) {
        const btn = document.createElement('button'); btn.innerHTML = resolveIcon({card:'bookmarkViewCard',list:'bookmarkViewList',small:'bookmarkViewSmall'}[mode]);
        btn.dataset.tooltip = label; btn.dataset.mode = mode; btn.setAttribute('aria-label',label);
        btn.onclick = () => { columnExpanded=false; viewMode = mode; try { localStorage.setItem('site-bookmark-view',mode); } catch (_) {} renderBookmarkContent(); };
        if(mode==='list'){const split=document.createElement('div');split.className='bm-split-button bm-list-split';const arrow=document.createElement('button');arrow.className='bm-split-arrow';arrow.dataset.tooltip='展開／收合欄數設定';arrow.onclick=()=>{if(bar.classList.contains('bm-compact')||bar.dataset.popup){bar.dataset.popup=bar.dataset.popup==='column'?'':'column';layoutToolbar(bar);return;}columnExpanded=!columnExpanded;renderBookmarkContent();};split.append(btn,arrow);track.append(split);}else track.append(btn);
        if (mode === 'list') {
          const expand = document.createElement('div'); expand.className = 'bm-column-expand';
          const columns = document.createElement('div'); columns.className = 'bm-list-columns';
          const slider = document.createElement('span'); slider.className = 'bm-column-indicator'; columns.append(slider);
          for (const n of [1,2,3]) {
            const b = document.createElement('button'); b.dataset.count = n; b.dataset.tooltip = `${n} 欄`; b.setAttribute('aria-label', b.dataset.tooltip);
            b.innerHTML = resolveIcon('bookmarkList'+n);
            b.onclick = () => { listColumns = n; viewMode='list';localStorage.setItem('site-bookmark-view',viewMode); try { localStorage.setItem('site-bookmark-list-columns', String(n)); } catch (_) {} renderBookmarkContent(); };
            columns.append(b);
          }
          columns.append(pinButton('column'));expand.append(columns); track.append(expand);
        }
      }
      bar.append(controls); wrapper.append(bar);
      const ro=new ResizeObserver(()=>layoutToolbar(bar));ro.observe(bar);ro.observe(bar.querySelector(".bm-sort-box"));ro.observe(bar.querySelector(".bm-switch-track"));const onResize=()=>layoutToolbar(bar);window.addEventListener("resize",onResize);const mo=new MutationObserver(()=>{if(!bar.isConnected){ro.disconnect();mo.disconnect();window.removeEventListener("resize",onResize);}});mo.observe(wrapper,{childList:true});
      }
      bar.querySelector('.bm-view-heading strong').textContent = getThemeName(currentThemeId);
      bar.querySelector('.bm-heading-icon').innerHTML = themeIcon(displayThemes().find(t=>t.id===currentThemeId));
      const headingCount=bar.querySelector('.bm-view-heading > span:last-child'); headingCount.className='bm-heading-count'; headingCount.replaceChildren();if(quickQuery){const hit=document.createElement('span');hit.className='bm-heading-match';hit.textContent=visibleFavs.length;const slash=document.createElement('span');slash.className='bm-heading-slash';slash.textContent='/';headingCount.append(hit,slash);}const total=document.createElement('span');total.className='bm-heading-total';total.textContent=allFavs.length;headingCount.append(total);
      const rf=bar.querySelector('.bm-ribbon-filter');rf.classList.toggle('open',ribbonExpanded);rf.classList.toggle('pinned',ribbonPin);const summary=rf.querySelector('.bm-ribbon-summary');const keys=Object.keys(ribbonColors).filter(k=>ribbonFilter.has(k));summary.replaceChildren();summary.setAttribute('aria-pressed',String(ribbonFilterEnabled));summary.dataset.tooltip=keys.length?keys.map(ribbonName).join('、'):ribbonFilterEnabled?'未標記最愛':'最愛標記篩選（未啟用）';summary.setAttribute('aria-label',summary.dataset.tooltip);if(!keys.length){summary.innerHTML=resolveIcon('bookmark');}else if(keys.length===1){const sw=document.createElement('span');sw.className='bm-ribbon-swatch';sw.innerHTML='<span class="site-ribbon-fabric"></span>';sw.firstElementChild.dataset.ribbonColor=keys[0];sw.style.setProperty("--ribbon-color",ribbonColors[keys[0]]);summary.append(sw);}else{const dots=document.createElement('span');dots.className='bm-ribbon-dots';for(const k of keys){const dot=document.createElement('i');dot.style.background=ribbonColors[k];dots.append(dot);}summary.append(dots);}rf.querySelector('.bm-split-arrow').innerHTML=resolveIcon(ribbonExpanded?'bookmarkChevronLeft':'bookmarkChevronRight');rf.querySelector('.bm-split-arrow').setAttribute('aria-expanded',String(ribbonExpanded));rf.querySelector('.bm-ribbon-panel').inert=!ribbonExpanded;rf.querySelectorAll('[data-ribbon]').forEach(b=>{b.setAttribute('aria-pressed',String(ribbonFilter.has(b.dataset.ribbon)));b.dataset.tooltip=ribbonName(b.dataset.ribbon);});updatePin(rf,ribbonPin);rf.querySelector('.bm-pin').setAttribute('aria-pressed',String(ribbonPin));const input=bar.querySelector('.bm-quick-search input');input.value=quickDraft;
      const quickBox=bar.querySelector('.bm-quick-search');if(quickQuery)quickBox.classList.add('open');const isOpen=quickBox.classList.contains('open');quickBox.querySelector('.bm-quick-scopes').inert=!isOpen;input.tabIndex=isOpen?0:-1;quickBox.querySelectorAll('[data-scope]').forEach(b=>b.setAttribute('aria-pressed',String(quickScopes.includes(b.dataset.scope))));
      quickBox.querySelector('.bm-quick-clear').style.visibility=terms().length?'visible':'hidden';const tags=quickBox.querySelector('.bm-quick-tags');tags.querySelectorAll('.bm-quick-tag').forEach(x=>x.remove());quickTags.forEach((t,i)=>{const b=document.createElement('button');b.type='button';b.className='bm-quick-tag bmsc-stag-c'+(i<10?i:'x');b.textContent=t+' ×';b.setAttribute('aria-label','移除關鍵字 '+t);b.onmousedown=e=>e.preventDefault();b.onclick=()=>{clearTimeout(quickTimer);quickTags.splice(i,1);refreshQuick();input.focus();};tags.insertBefore(b,input);});input.placeholder=quickTags.length?'':'搜尋此分類';if(document.activeElement===input)tags.scrollLeft=tags.scrollWidth;quickBox.querySelector('.bm-quick-logic').dataset.logic=quickLogic.toLowerCase();quickBox.querySelector('.bm-quick-logic').dataset.tooltip=quickLogic==='AND'?'全部符合':'任一符合';const caseBtn=quickBox.querySelector('.bm-case-toggle');caseBtn.setAttribute('aria-pressed',String(matchCase));caseBtn.dataset.tooltip=matchCase?'區分大小寫':'忽略大小寫';caseBtn.setAttribute('aria-label',caseBtn.dataset.tooltip);visibleQuick=quickQuery?visibleFavs:[];quickIndex=Math.min(quickIndex,Math.max(0,visibleQuick.length-1));quickBox.querySelector('.bm-quick-counter').textContent=visibleQuick.length?`${quickIndex+1}/${visibleQuick.length}`:'0/0';quickBox.querySelector('.bm-quick-nav').classList.toggle('has-query',!!quickQuery);quickBox.querySelectorAll('.bm-quick-nav button').forEach(b=>{b.disabled=visibleQuick.length<2;b.hidden=b.disabled;});
      const sortBox=bar.querySelector('.bm-sort-box');sortBox.classList.toggle('open',sortExpanded||sortPin);sortBox.classList.toggle('pinned',sortPin);const state=sortState();const sb=sortBox.querySelector('.bm-split-button button');sb.innerHTML=resolveIcon(sortIcon(state.mode))+(state.mode==='manual'?'':resolveIcon(state.asc?'bookmarkSortUp':'bookmarkSortDown'));sb.classList.toggle('bm-sort-combined',state.mode!=='manual');sortBox.querySelector('.bm-split-arrow').innerHTML=resolveIcon(sortExpanded?'bookmarkChevronLeft':'bookmarkChevronRight');sb.dataset.tooltip=sortOptions.find(o=>o[0]===state.mode)?.[1]||'排序';sortBox.querySelector('.bm-pin').setAttribute('aria-pressed',String(sortPin));sortBox.querySelector('.bm-sort-panel').inert=!(sortExpanded||sortPin);updatePin(sortBox,sortPin);
      sortBox.querySelectorAll('[data-sort]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.sort===state.mode));b.innerHTML=resolveIcon(sortIcon(b.dataset.sort));b.dataset.tooltip=sortLabel(b.dataset.sort);});sb.dataset.tooltip=sortLabel(state.mode);sb.setAttribute('aria-pressed','true');const direction=sortBox.querySelector('.bm-sort-direction');direction.disabled=state.mode==='manual';direction.setAttribute('aria-pressed',String(!direction.disabled));direction.innerHTML=resolveIcon(state.asc?'bookmarkSortUp':'bookmarkSortDown');direction.dataset.tooltip=direction.disabled?'自訂排序不適用排序方向':state.asc?'升冪（點擊切換）':'降冪（點擊切換）';
      sortBox.querySelector('.bm-sort-indicator').style.transform=`translateX(${Math.max(0,sortOptions.findIndex(o=>o[0]===state.mode))*38}px)`;
      if(!scroll.isConnected)wrapper.insertBefore(scroll,wrapper.querySelector('.bm-quick-results'));if(!gridScroll||gridScroll.container!==scroll){cleanupGridScroll();gridScroll=new NiceScroll('#bmGridScroll');}
      const track = bar.querySelector('.bm-switch-track');
      track.dataset.mode = viewMode;track.classList.toggle('pinned',columnPin&&viewMode==='list');updatePin(track,columnPin);track.classList.toggle('columns-open',columnExpanded||(viewMode==='list'&&columnPin));const lb=track.querySelector('[data-mode=list]');lb.innerHTML=resolveIcon('bookmarkList'+listColumns);track.querySelector('.bm-split-arrow').innerHTML=resolveIcon(columnExpanded?'bookmarkChevronLeft':'bookmarkChevronRight');track.querySelector('.bm-pin').setAttribute('aria-pressed',String(columnPin)); track.style.setProperty('--bm-column-index',listColumns-1);
      track.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed',String(b.dataset.mode===viewMode)));
      track.querySelectorAll('[data-count]').forEach(b => { b.setAttribute('aria-pressed',String(Number(b.dataset.count)===listColumns)); b.tabIndex=viewMode==='list'?0:-1; });
      track.querySelector('.bm-column-expand').inert = !(columnExpanded||(viewMode==='list'&&columnPin));layoutToolbar(bar);
      requestAnimationFrame(()=>{if(bar.isConnected)syncToolbarIndicators(bar);});

      const autoKey=JSON.stringify([currentThemeId,quickSignature]);
      if(!quickQuery||!visibleFavs.length){window.BmQuickResults?.close();resultFav=null;}else if(autoKey!==autoSignature){autoSignature=autoKey;const chosen=visibleFavs.find(f=>f.id===resultFav?.id)||visibleFavs[0];quickIndex=visibleFavs.indexOf(chosen);showHits(chosen,'all');}else if(resultFav&&window.BmQuickResults?.isOpen()){const chosen=visibleFavs.find(f=>f.id===resultFav.id)||visibleFavs[quickIndex];showHits(chosen,resultMode);}
      quickBox.querySelector('.bm-quick-counter').textContent=visibleQuick.length?`${quickIndex+1}/${visibleQuick.length}`:'0/0';
      if (visibleFavs.length === 0) {
        var emptyDiv = document.createElement('div');
        emptyDiv.className = 'bm-empty';
        emptyDiv.innerHTML = `<div class="bm-empty-icon">${resolveIcon("bookmark", '#38bdf8', 18)}</div><div>尚無書籤</div><div style="font-size:12px;margin-top:4px">點擊工具列 <kbd style="background:var(--surface);border:1px solid var(--border);border-bottom-width:3px;border-radius:4px;padding:1px 6px;font-size:11px;color:var(--text)">+</kbd> 按鈕新增書籤</div><div style="font-size:12px;margin-top:6px;color:var(--text-dim)">或拖曳 JSON 檔至畫面快速匯入</div>`;
        if(quickQuery)emptyDiv.innerHTML='<div class="bm-search-empty-icon"><svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5M8 8l5 5m0-5-5 5"/></svg></div><div>沒有符合搜尋條件的書籤</div>';scroll.appendChild(emptyDiv);updateGridScroll();
        return;
      }

      const hoverPreview = self.loadData('bookmarkHoverPreview');
      var grid = document.createElement('div');
      grid.className = 'bm-grid bm-view-' + viewMode;
      if (viewMode === 'list') grid.style.setProperty('--bm-list-columns', listColumns);

      var dragSrcId = null;

      visibleFavs.forEach(function (fav) {
        var card = document.createElement('div');
        card.className = 'bm-card';
        card.draggable = sortState().mode==='manual' && !quickQuery;
        card.dataset.favId = fav.id;if(quickQuery&&visibleQuick[quickIndex]?.id===fav.id)card.classList.add('bm-quick-current');

        var thumbDiv = document.createElement('div');
        thumbDiv.className = 'bm-card-thumb';
        const type = bookmarkType(fav);
        const icon = document.createElement('div'); icon.className = 'bm-type-icon';
        icon.innerHTML = resolveIcon(type.shape,type.color);
        if (type.shortcut && type.shape !== 'link') { const arrow = document.createElement('span'); arrow.className = 'bm-shortcut'; arrow.textContent = '↗'; arrow.dataset.tooltip = '捷徑'; icon.append(arrow); }
        thumbDiv.append(icon);
        if (snapshotFor(fav) && viewMode === 'card') {
          const img = document.createElement('img'); img.className = 'bm-hover-preview'; img.loading = 'lazy'; img.draggable = false;
          bindSnapshot(img,fav); img.alt = fav.title || '截圖'; img.onerror = () => img.remove(); thumbDiv.append(img);
        }
        
        card.tabIndex = 0;
        card.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target===card) card.click(); });
        const more = document.createElement('button'); more.className = 'bm-card-more'; more.textContent = '···'; more.setAttribute('aria-label','書籤操作'); more.dataset.tooltip='書籤操作';
        more.onclick = e => { e.stopPropagation(); const r = more.getBoundingClientRect(); showBookmarkCtxMenu(r.left,r.bottom,fav.id); };
        card.append(more);
        const actions=document.createElement('div'); actions.className='bm-inline-actions';
        

        ['截圖預覽','編輯','複製'].forEach((label,i)=>{if(i===0&&!snapshotFor(fav))return;const b=document.createElement('button');b.type='button';b.dataset.tooltip=label;b.setAttribute('aria-label',label);b.innerHTML=resolveIcon(['bookmarkPreview','edit','copy','bookmarkDelete'][i]);b.onclick=e=>{e.stopPropagation();if(i===0){showThumbnail(fav);return;}if(i===1){window.plugins['bookmark-editor'].open({id:fav.id});return;}const r=b.getBoundingClientRect();showBookmarkCtxMenu(r.left,r.bottom,fav.id);Array.from(activeCtxMenu.querySelectorAll('button')).find(x=>x.textContent==='複製')?.click();};actions.append(b);});
        card.style.setProperty('--bm-action-width',(actions.childElementCount*26+actions.childElementCount*2+6)+'px');
        card.append(actions);

        var body = document.createElement('div');
        body.className = 'bm-card-body';
        body.innerHTML = '<div class="bm-card-title">' + AppUtils.escHtml(fav.title) + '</div>' +
          '<div class="bm-card-url">' + AppUtils.escHtml(fav.url || '') + '</div>';


        {const mark=document.createElement('button');mark.type='button';mark.className='bm-favorite-mark site-ribbon site-ribbon-fork';mark.innerHTML='<span class="site-ribbon-fabric"></span><svg class="bm-ribbon-outline" viewBox="0 0 22 30" preserveAspectRatio="none" aria-hidden="true"><path d="M1 1 H21 V28 L11 19.5 L1 28 Z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="3 2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';mark.firstElementChild.dataset.ribbonColor=ribbonKey(fav);if(ribbonKey(fav))mark.style.setProperty('--ribbon-color',ribbonColors[ribbonKey(fav)]);mark.setAttribute('aria-pressed',String(fav.isFavorite===true));mark.dataset.tooltip=fav.isFavorite===true?ribbonName(ribbonKey(fav))+'（變更最愛標記）':'設定最愛標記';mark.dataset.tooltipColor='#927018';mark.setAttribute('aria-label',mark.dataset.tooltip);mark.onclick=e=>{e.stopPropagation();if(e.detail)mark.blur();openRibbon(mark,fav);};card.append(mark);}
        const badge = document.createElement('span'); badge.className = 'bm-type-badge'; badge.textContent = type.label; badge.dataset.tooltip = type.label; badge.dataset.tooltipPlacement = 'bottom';
        badge.style.setProperty('--bm-type-color',type.color); const meta = document.createElement('div'); meta.className = 'bm-card-meta'; meta.append(badge); body.append(meta);
        var favThemes = fav.themeIds || [];
        var showTags = [];
        if (['all','__recent','__favorite'].includes(currentThemeId) && favThemes.length > 0) {
          showTags = favThemes;
        } else if (viewMode !== 'small' && currentThemeId !== 'all' && favThemes.length >= 2) {
          showTags = favThemes.filter(function(tid) { return tid !== currentThemeId; });
        }
        if (showTags.length > 0) {
          var tagsDiv = document.createElement('div');
          tagsDiv.className = 'bm-card-tags';
          showTags.forEach(function(tid) {
            var span = document.createElement('span');
            span.className = 'bm-tag';
            span.textContent = getThemeName(tid);
            span.dataset.tooltip = span.textContent; span.dataset.tooltipOverflow = 'true'; span.dataset.tooltipPlacement = 'bottom';
            tagsDiv.appendChild(span);
          });
          meta.appendChild(tagsDiv);
        }

        card.appendChild(thumbDiv);
        if(quickQuery){if(quickScopes.includes('title'))highlight(body.querySelector('.bm-card-title'),fav.title||'');if(quickScopes.includes('url'))highlight(body.querySelector('.bm-card-url'),fav.url||'');const parts=matchParts(fav),hits=totalHits(fav);if(hits){const b=document.createElement('button');b.className='bm-hit-count';const n=document.createElement('span');n.className='bm-hit-lens';n.dataset.digits=String(hits).length;n.textContent=String(hits);b.append(n);b.dataset.tooltip=`標題 ${parts.title}、內文 ${parts.content}、網址 ${parts.url}`;b.onclick=e=>{e.stopPropagation();quickIndex=visibleQuick.findIndex(f=>f.id===fav.id);showHits(fav,"single");renderBookmarkContent();};card.classList.add('bm-has-hit');if(!previousHits.has(fav.id))b.classList.add('bm-hit-enter');if(visibleQuick[quickIndex]?.id===fav.id)b.classList.add('active');card.append(b);}}
        card.appendChild(body); if(viewMode==='list') { const expand=document.createElement('div');expand.className='bm-action-expand';expand.append(actions);card.append(expand); } 
        for (const field of viewMode === 'small' ? [] : body.querySelectorAll('.bm-card-title,.bm-card-url')) {
          field.dataset.tooltip = field.classList.contains('bm-card-title') ? fav.title : field.textContent;
          field.dataset.tooltipOverflow = 'true';
          field.dataset.tooltipPlacement = 'bottom';
        }
        if (viewMode === 'small') {
          card.dataset.tooltip = fav.title || '';
          card.dataset.tooltipOverflow = '.bm-card-title';
          card.dataset.tooltipPlacement = 'bottom';
        }
        if (viewMode !== 'card' && hoverPreview?.[viewMode] !== false) {
          const mode = viewMode;
          let popup = null, hideTimer;
          const hide = () => { clearTimeout(hideTimer); popup?.remove(); popup = null; };
          const delayHide=()=>{clearTimeout(hideTimer);hideTimer=setTimeout(hide,250);};
          const show = () => {
            clearTimeout(hideTimer); if (popup?.isConnected || !snapshotFor(fav)) return;
            document.querySelector('.bm-hover-float')?.remove();
            popup = document.createElement('div');
            popup.className = 'bm-hover-float';
            popup.addEventListener('pointerenter',()=>clearTimeout(hideTimer));popup.addEventListener('pointerleave',delayHide);
            popup.addEventListener('click',e=>{e.stopPropagation();hide();showThumbnail(fav);});
            if (snapshotFor(fav)) {
              const frame = document.createElement('div'); frame.className = 'bm-float-image';
              const img = document.createElement('img'); bindSnapshot(img,fav); img.alt = ''; img.onerror = () => { frame.remove(); if (!popup?.children.length) hide(); };
              frame.append(img); popup.append(frame);
            }
            document.body.append(popup);
            const r = card.getBoundingClientRect(), gap = 8, margin = 8;
            const w = popup.offsetWidth, h = popup.offsetHeight;
            let left, top, direction;
            left=Math.max(margin,Math.min(r.left+(r.width-w)/2,innerWidth-w-margin));
            const below=innerHeight-r.bottom-gap-margin+20,above=r.top-gap-margin;direction=below>=h||below>=above?'below':'above';const available=direction==='below'?below:above;if(available<40){hide();return;}popup.style.maxHeight=available+'px';const img=popup.querySelector('img');if(img)img.style.maxHeight=available+'px';top=direction==='below'?Math.max(margin,r.bottom+gap-20):r.top-gap-Math.min(h,available);
            popup.dataset.direction = direction;
            popup.style.left = left+'px'; popup.style.top = top+'px';
            popup.style.setProperty('--bm-arrow-x', Math.max(12,Math.min(w-12,r.left+r.width/2-left))+'px');
          };
          card.addEventListener('pointerenter', e => { if(e.pointerType !== 'touch') show(); });
          card.addEventListener('pointerleave', delayHide);
          card.addEventListener('focusin', e => { if(e.target.matches(':focus-visible')) show(); });
          card.addEventListener('focusout', hide);
          card.addEventListener('dragstart', hide);
        }


        card.addEventListener('click', function () {
          if (fav.type==='note' || (fav.type!=='url' && (!fav.url || fav.content))) {
            var notesList = getVisibleFavorites().filter(function(f) { return f.type==='note' || !f.url || !!f.content; });			
            openReader(fav.title, fav.content, fav.notionId, fav.codeLang, fav.id, notesList);
          } else if (fav.url) {
            recordView(fav.id); window.open(fav.url, '_blank');
          }
        });

        card.addEventListener('contextmenu', function (e) {
          e.preventDefault();
          showBookmarkCtxMenu(e.clientX, e.clientY, fav.id);
        });

        card.addEventListener('dragstart', function (e) {
          dragSrcId = fav.id;
          card.style.opacity = '0.4';
          e.dataTransfer.effectAllowed = 'move';
        });
        card.addEventListener('dragend', function () {
          card.style.opacity = '';
          grid.querySelectorAll('.bm-card').forEach(function (c) { c.classList.remove('bm-drag-over'); });
        });
        card.addEventListener('dragover', function (e) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          grid.querySelectorAll('.bm-card').forEach(function (c) { c.classList.remove('bm-drag-over'); });
          card.classList.add('bm-drag-over');
        });
        card.addEventListener('drop', function (e) {
          e.preventDefault();
          card.classList.remove('bm-drag-over');
          if (!dragSrcId || dragSrcId === fav.id) return;
          if(sortState().mode!=='manual'||quickQuery)return;
          const ids=getVisibleFavorites().map(f=>f.id),srcIdx=ids.indexOf(dragSrcId),dstIdx=ids.indexOf(fav.id);if(srcIdx<0||dstIdx<0)return;
          ids.splice(dstIdx,0,ids.splice(srcIdx,1)[0]);setSort({ids});
          renderBookmarks();
        });

        grid.appendChild(card);
      });

      scroll.appendChild(grid);previousHits=new Set(visibleFavs.filter(f=>totalHits(f)).map(f=>f.id));updateGridScroll();

      if (_animateEntry) {
        _animateEntry = false;
        var newIdx = 0;
        grid.querySelectorAll('.bm-card').forEach(function(c) {
          var id = c.dataset.favId;
          if (_prevFavIds.has(id) && oldPositions[id]) {
            var now = c.getBoundingClientRect();
            var old = oldPositions[id];
            var dx = old.left - now.left;
            var dy = old.top - now.top;
            if (dx !== 0 || dy !== 0) {
              c.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
              c.style.transition = 'none';
              requestAnimationFrame(function() { requestAnimationFrame(function() {
                c.classList.add('bm-flip');
                c.style.transform = '';
                c.style.transition = '';
                c.addEventListener('transitionend', function h() { c.classList.remove('bm-flip'); c.removeEventListener('transitionend', h); });
              }); });
            }
          } else {
            c.style.animationDelay = (newIdx * 50) + 'ms';
            c.classList.add('bm-enter');
            c.addEventListener('animationend', function h() { c.classList.remove('bm-enter'); c.style.animationDelay = ''; c.removeEventListener('animationend', h); });
            newIdx++;
          }
        });
        _prevFavIds = new Set();
      } else {
        animateFlip(oldPositions);
      }
    }

    // ── Reader panel ──────────────────────────────────────────────────
    function extractNotionId(str) {
      if(typeof str!=='string')return null;
      const m=str.match(/(?:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}|[a-f0-9]{32})/i);
      return m?m[0].replace(/-/g,'').toLowerCase():null;
    }
    function notionPage(href){try{const u=new URL(href);if(!/^https?:$/.test(u.protocol)||!/(^|\.)(notion\.so|notion\.site)$/i.test(u.hostname))return null;return extractNotionId(u.pathname);}catch(_){return null;}}
    function normalizeNotion(value,legacy){
      const obj=value&&typeof value==='object'?value:{};
      const sources=Array.isArray(obj.sources)?obj.sources.filter(x=>x&&extractNotionId(x.pageId||x.url)).map(x=>({...x,pageId:extractNotionId(x.pageId||x.url)})):[];
      const id=typeof value==='string'?notionPage(value)||extractNotionId(legacy):extractNotionId(legacy);
      if(id&&!sources.some(x=>x.pageId===id))sources.push({url:typeof value==='string'&&notionPage(value)?value:'https://www.notion.so/'+id,pageId:id,method:'legacy',confirmed:true});
      return {version:1,sources,exclusions:Array.isArray(obj.exclusions)?obj.exclusions.filter(x=>typeof x==='string'):[]};
    }
    window.bmNormalizeNotion=normalizeNotion;
    function slugify(text) {return text.toLowerCase().replace(/\s+/g,'-').replace(/[^\w一-鿿-]/g,'');}
    // Preserve original Markdown; resolve actual rendered anchors instead.
    function replaceNotionLinks(md){return md;}
    function notionMatch(href,label,sourceId){
      const id=notionPage(href),source=bmData.favorites.find(f=>f.id===sourceId);if(!id)return {};
      if(normalizeNotion(source?.notionUrl,source?.notionId).exclusions.includes(id))return {};
      const notes=bmData.favorites.filter(f=>f.type==='note'||(!f.url&&typeof f.content==='string'));
      const exact=notes.filter(f=>normalizeNotion(f.notionUrl,f.notionId).sources.some(x=>x.pageId===id&&x.confirmed!==false));
      if(exact.length===1)return {target:exact[0],confirmed:true};if(exact.length>1)return {};
      const titles=notes.filter(f=>f.title?.trim()===label.trim());return titles.length===1?{target:titles[0],confirmed:false}:{};
    }
    function bindNotionAnchor(a,sourceId){
      const href=a.getAttribute('href'),id=notionPage(href);if(!id)return false;
      const label=a.textContent.trim();
      const resolve=()=>notionMatch(href,label,sourceId);
      const refresh=()=>{const m=resolve();a.dataset.notionState=m.target?(m.confirmed?'confirmed':'suggested'):'external';a.title=m.target?(m.confirmed?'內部筆記：':'建議配對（尚未確認）：')+m.target.title:'Notion 原始連結';};refresh();
      const navigate=()=>{const m=resolve();if(m.target&&m.confirmed){a.dispatchEvent(new CustomEvent('bm-notion-open',{bubbles:true,detail:m.target.id}));}else window.bmShowLinkConfirm(href);};
      a.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();navigate();});
      a.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();document.querySelector('.bm-notion-menu41')?.remove();const menu=document.createElement('div');menu.className='bm-icon-picker bm-notion-menu41';menu.style.position='fixed';menu.style.zIndex='2147483647';const owner=a.closest('dialog[open]')||document.body;owner.append(menu);
        const close=()=>{menu.remove();document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',key,true);};const outside=ev=>{if(!menu.contains(ev.target))close();};const key=ev=>{if(ev.key==='Escape'){ev.stopPropagation();close();}};
        const button=(text,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=()=>{fn();close();};menu.append(b);};
        const source=bmData.favorites.find(f=>f.id===sourceId),m=resolve();
        const persist=f=>{f.updatedAt=Date.now();saveBmData();};
        const assign=f=>{if(!f)return;const conflicts=bmData.favorites.filter(n=>n.id!==f.id&&normalizeNotion(n.notionUrl,n.notionId).sources.some(x=>x.pageId===id));if(conflicts.length){showToast('此 Notion 頁面已有其他配對，請先解除原配對');return;}const data=normalizeNotion(f.notionUrl,f.notionId);if(!data.sources.some(x=>x.pageId===id))data.sources.push({url:href,pageId:id,method:'manual',confirmed:true});else data.sources.forEach(x=>{if(x.pageId===id)x.confirmed=true;});f.notionUrl=data;persist(f);if(source){const d=normalizeNotion(source.notionUrl,source.notionId);if(d.exclusions.includes(id)){d.exclusions=d.exclusions.filter(x=>x!==id);source.notionUrl=d;persist(source);}}refresh();};
        button('開啟 Notion 原始網址',()=>window.bmShowLinkConfirm(href));
        if(m.target){if(m.confirmed)button('開啟內部筆記',navigate);else button('確認配對：'+m.target.title,()=>assign(m.target));}
        const select=document.createElement('select');select.setAttribute('aria-label','指定連結筆記');select.append(new Option('選擇目標筆記',''));bmData.favorites.filter(f=>f.type==='note'||(!f.url&&typeof f.content==='string')).forEach(f=>select.append(new Option(f.title,f.id)));menu.append(select);button('指定連結筆記',()=>assign(bmData.favorites.find(f=>f.id===select.value)));
        if(source)button('取消此筆記的配對',()=>{const d=normalizeNotion(source.notionUrl,source.notionId);if(!d.exclusions.includes(id))d.exclusions.push(id);source.notionUrl=d;persist(source);refresh();});
        if(m.confirmed)button('解除全域配對',()=>{if(!confirm('解除此 Notion 頁面的全域配對？'))return;const d=normalizeNotion(m.target.notionUrl,m.target.notionId);d.sources=d.sources.filter(x=>x.pageId!==id);m.target.notionUrl=d;if(m.target.notionId===id)m.target.notionId=undefined;persist(m.target);refresh();});
        menu.style.left=Math.max(4,Math.min(e.clientX,innerWidth-menu.offsetWidth-4))+'px';menu.style.top=Math.max(4,Math.min(e.clientY,innerHeight-menu.offsetHeight-4))+'px';document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',key,true);
      });return true;
    }

    var readerScroll = null;
    var currentReaderNotionId = null;
    var currentReaderCodeLang = 'auto';

    function getLangLabel(codeLang) {
      var map = {auto:'Auto',javascript:'JavaScript',typescript:'TypeScript',css:'CSS',csharp:'C#',bash:'WSL / Bash',python:'Python',markdown:'Markdown',html:'HTML',json:'JSON',sql:'SQL',xml:'XML',yaml:'YAML',ini:'Config / INI',plaintext:'Text'};
      return map[codeLang] || codeLang || 'Auto';
    }

    function highlightReaderCode(container, codeLang) {
      if (!window.hljs) return;
      var blocks = container.querySelectorAll('pre code');
      if (blocks.length === 0) return;
      blocks.forEach(function(block) {
        block.removeAttribute('data-highlighted');
        var hasLangClass = Array.from(block.classList).some(function(c) { return /^language-/.test(c); });
        if (codeLang && codeLang !== 'auto' && codeLang !== 'plaintext') {
          if (!hasLangClass) block.className = 'language-' + codeLang;
          hljs.highlightElement(block);
        } else if (codeLang === 'plaintext') {
          block.classList.add('hljs');
        } else {
          hljs.highlightElement(block);
        }
      });
    }

    function detectLangFromTitle(title) {
      if (!title) return null;
      var ext = (title.match(/\.([a-zA-Z0-9]+)$/) || [])[1];
      if (!ext) {
        // 無副檔名但整個名稱是已知 config 檔
        var known = { pg_hba: 'ini', pgpass: 'ini', dockerfile: 'ini', makefile: 'bash', gemfile: 'ruby', procfile: 'ini' };
        return known[title.toLowerCase()] || null;
      }
      var map = {
        js: 'javascript', mjs: 'javascript', cjs: 'javascript',
        ts: 'typescript', tsx: 'typescript',
        py: 'python', pyw: 'python',
        cs: 'csharp',
        css: 'css', scss: 'css', less: 'css',
        html: 'html', htm: 'html',
        xml: 'xml', svg: 'xml', xsl: 'xml',
        json: 'json', jsonc: 'json',
        sql: 'sql',
        sh: 'bash', bash: 'bash', zsh: 'bash', fish: 'bash',
        yaml: 'yaml', yml: 'yaml',
        md: 'markdown', mdx: 'markdown',
        conf: 'ini', cfg: 'ini', ini: 'ini', env: 'ini', toml: 'ini',
        txt: 'plaintext', log: 'plaintext'
      };
      return map[ext.toLowerCase()] || null;
    }

    // Render a bounded, sanitized note preview; no external image requests.
    async function createNoteSnapshot(value,lang,title='',dark=false){
      const text=String(value??'');if(!text.trim())return null;
      const effective=lang==='auto'?(detectLangFromTitle(title)||detectLangFromContent(text)):lang;
      const bg=dark?'#202124':'#fff',fg=dark?'#d9e0e8':'#263342';const node=document.createElement('div');node.setAttribute('xmlns','http://www.w3.org/1999/xhtml');node.style.cssText='width:960px;height:540px;overflow:hidden;box-sizing:border-box;padding:32px 40px;background:#fff;color:#263342;font:22px/1.5 Arial,sans-serif;overflow-wrap:anywhere';node.style.background=bg;node.style.color=fg;
      if(['auto','markdown','html'].includes(effective)){
        if(effective==='html'){const purify=await library('DOMPurify');node.append(purify.sanitize(text,{RETURN_DOM_FRAGMENT:true,USE_PROFILES:{html:true},FORBID_TAGS:['style','link','form','iframe','img','video','audio','source','picture'],FORBID_ATTR:['style','src','srcset','background']}));}
        else{const render=await loadMarkdown();node.append(render(text,{allowMedia:false}));}
      }else{const pre=document.createElement('pre');pre.textContent=text;node.append(pre);}
      for(const el of node.querySelectorAll('pre,code,table,td,th,blockquote,h1,h2,h3,p')){const tag=el.tagName;el.style.cssText=tag==='PRE'?'white-space:pre-wrap;background:#f1f3f5;padding:12px;border-radius:5px;font:19px/1.5 monospace;margin:10px 0':tag==='CODE'?'font-family:monospace':tag==='TABLE'?'border-collapse:collapse;width:100%;font-size:18px':/^(TD|TH)$/.test(tag)?'border:1px solid #dce1e6;padding:5px 8px':tag==='BLOCKQUOTE'?'border-left:4px solid #aab7c6;padding-left:12px;margin:8px 0':/^H[123]$/.test(tag)?'margin:0 0 12px;font-size:'+({H1:34,H2:28,H3:24}[tag])+'px':'margin:0 0 12px';}
      if(dark){for(const el of node.querySelectorAll('pre'))el.style.background='#30343b';for(const el of node.querySelectorAll('td,th'))el.style.borderColor='#49515d';for(const el of node.querySelectorAll('a'))el.style.color='#8ab4f8';}
      const svg='<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540"><foreignObject width="960" height="540">'+new XMLSerializer().serializeToString(node)+'</foreignObject></svg>';
      const img=new Image();await new Promise((ok,fail)=>{img.onload=ok;img.onerror=fail;img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);});const c=document.createElement('canvas');c.width=960;c.height=540;const ctx=c.getContext('2d');ctx.fillStyle=bg;ctx.fillRect(0,0,960,540);ctx.drawImage(img,0,0);return c.toDataURL('image/jpeg',.88);
    }
    async function noteSnapshotPair(value,lang,title){if(!String(value??'').trim())return {thumbnail:null,thumbnailDark:null};const [thumbnail,thumbnailDark]=await Promise.all([createNoteSnapshot(value,lang,title,false),createNoteSnapshot(value,lang,title,true)]);return {thumbnail,thumbnailDark};}
    window.bmNoteSnapshot=createNoteSnapshot;window.bmNoteSnapshotPair=noteSnapshotPair;
    function detectLangFromContent(content) {
      if (!content) return 'auto';
      var trimmed = content.trim();

      // 整個內容就是單一 code block → 返回該語言
      var singleFence = trimmed.match(/^```(\w+)\n[\s\S]*?```\s*$/);
      if (singleFence) return singleFence[1] || 'auto';

      var sample = content.substring(0, 3000);

      // Config / INI（先於 markdown，避免 # 注釋被誤判為標題）
      if (/^(local|host|hostssl|hostnossl|hostgssenc|hostnogssenc)\s+\S/m.test(sample)) return 'ini';
      if (/^\[[\w\s.-]+\]/m.test(sample) && /^[\w.-]+\s*=\s*\S/m.test(sample)) return 'ini';

      // Markdown 特徵計分
      var mdScore = 0;
      // # 標題：只有非全大寫的才算真正標題（全大寫通常是 config 注釋）
      if (/^#{1,6}\s+(?![A-Z_\s]+$)\S/m.test(sample)) mdScore += 3;
      if (/^\s*[-*]\s+/m.test(sample)) mdScore += 2;
      if (/\[.+?\]\(.+?\)/.test(sample)) mdScore += 2;
      if (/```/.test(sample)) mdScore += 2;
      if (/\*\*.+?\*\*|__.+?__/.test(sample)) mdScore += 1;
      if (/^>\s/m.test(sample)) mdScore += 1;
      if (mdScore >= 3) return 'markdown';

      if (/\bSELECT\b.*\bFROM\b/i.test(sample) || /\bINSERT\s+INTO\b/i.test(sample) || /\bCREATE\s+TABLE\b/i.test(sample)) return 'sql';
      if (/\busing\s+System\b/.test(sample) || /\bnamespace\s+\w/.test(sample) || /\bpublic\s+(class|void|static|async)\b/.test(sample)) return 'csharp';
      if (/\bdef\s+\w+\s*\(/.test(sample) || (/\bimport\s+\w+/.test(sample) && /:\s*$/m.test(sample))) return 'python';
      if (/\binterface\s+\w+|:\s*(string|number|boolean|void|any|never)\b/.test(sample)) return 'typescript';
      if (/\bfunction\s*[\w]*\s*\(/.test(sample) || /\bconst\s+\w+\s*=/.test(sample) || /\bconsole\.log\b/.test(sample) || /=>\s*\{/.test(sample)) return 'javascript';
      if (/^\s*[\w-]+\s*:\s*[^;{]+;/m.test(sample) && /\{[\s\S]*?\}/.test(sample) && /@media|\.[\w-]+\s*\{|#[\w-]+\s*\{/.test(sample)) return 'css';
      if (/^\s*<\?xml/.test(sample) || (/^\s*<[\w:]+[\s>]/.test(sample) && /<\/[\w:]+>/.test(sample))) return 'xml';
      if (/^\s*<[\w!]/.test(sample) && /<\/\w+>/.test(sample)) return 'html';
      if (/^\s*\{[\s\S]*?"[\w]+"/.test(sample) || /^\s*\[[\s\S]*?\{/.test(sample)) return 'json';
      if (/^\s*[$#]\s|^\s*(sudo|apt|yum|dnf|chmod|chown|grep|awk|sed|curl|wget)\s/m.test(sample)) return 'bash';
      if (/^[\w-]+:\s+\S/m.test(sample) && /^---/m.test(sample)) return 'yaml';
      // 大量 # 注釋行且無 markdown inline 語法 → config
      if (/^#/m.test(sample) && !/\[.+?\]\(.+?\)|\*\*.+?\*\*/.test(sample) && /^[\w.-]+\s*[=:]/m.test(sample)) return 'ini';
      return 'auto';
    }

    function applyHljsLineNumbers(container) {
      if (!window.hljs || !window.hljs.lineNumbersBlock) return;
      var blocks = container.querySelectorAll('pre code');
      blocks.forEach(function(block) {
        // Empty code blocks are valid (new notes and cleared drafts).
        // The line-number plugin assumes at least one line exists.
        if (!block.textContent.trim() || block.querySelector('.hljs-ln')) return;
        hljs.lineNumbersBlock(block);
      });
    }

    function getCodeText(codeEl) {
      var table = codeEl.querySelector('.hljs-ln');
      if (table) {
        var lines = [];
        table.querySelectorAll('.hljs-ln-code').forEach(function(td) {
          lines.push(td.innerText);
        });
        return lines.join('\n');
      }
      return codeEl.innerText;
    }

    function copyBookmarkText(text, lang) {
      text = String(text ?? '');
      if (lang === 'plaintext' || !text.trim()) return SiteClipboard.copyText(text);
      return SiteClipboard.copyRichText(text, SiteClipboard.codeHtml(text, lang));
    }

    function addCodeCopyButtons(container) {
      container.querySelectorAll('pre').forEach(function(pre) {
        if (pre.querySelector('.bm-code-copy')) return;
        var codeEl = pre.querySelector('code');
        if (!codeEl) return;
        var btn = document.createElement('button');
        btn.className = 'bm-code-copy';
        btn.textContent = 'Copy';
        btn.addEventListener('click', function() {
          var text = originalText;
          var language = Array.from(codeEl.classList).find(c => c.startsWith('language-'));
          copyBookmarkText(text, codeEl.classList.contains('nohighlight') ? 'plaintext' : (language ? language.slice(9) : 'auto')).then(function(ok) {
            if (!ok) { showToast('複製失敗'); return; }
            btn.textContent = 'Copied!';
            btn.classList.add('copied');
            setTimeout(function() {
              btn.textContent = 'Copy';
              btn.classList.remove('copied');
            }, 1800);
          });
        });
        var originalText = codeEl.textContent;
        var tools = document.createElement('div');
        tools.className = 'bm-code-tools8211';
        var wrap = document.createElement('button');
        wrap.type = 'button';
        wrap.className = 'bm-code-copy bm-code-break8211';
        wrap.textContent = 'Break';
        wrap.setAttribute('aria-pressed','false');
        wrap.title = '切換斷行顯示';
        wrap.addEventListener('click', function() {
          var enabled = pre.classList.toggle('bm-code-wrap8211');
          wrap.setAttribute('aria-pressed', String(enabled));
          if(enabled) codeEl.scrollLeft = 0;
        });
        btn.type = 'button';
        tools.append(wrap,btn);
        pre.classList.add('bm-code-block8211');
        pre.appendChild(tools);
      });
    }

    function renderAndHighlight(container, content, codeLang, sourceId) {
      var effectiveLang = codeLang;
      if (effectiveLang === 'auto') effectiveLang = detectLangFromTitle(currentReaderTitle) || detectLangFromContent(content);

      var isMarkdown = (effectiveLang === 'markdown' || effectiveLang === 'auto');

      if (isMarkdown) {
        var rendered = replaceNotionLinks(content, currentReaderNotionId);
        if (renderMarkdown) {
          container.replaceChildren(renderMarkdown(rendered, { headingId: slugify, allowMedia: true }));
        } else {
          container.innerHTML = '<pre>' + AppUtils.escHtml(content) + '</pre>';
        }
        var mermaidJobs = collectMermaidJobs(container);
        highlightReaderCode(container, effectiveLang);
        applyHljsLineNumbers(container);
        addCodeCopyButtons(container);
        if (mermaidJobs.length > 0) renderMermaidJobs(mermaidJobs);
        container.querySelectorAll('a[href]').forEach(function(a) {
          if(sourceId&&bindNotionAnchor(a,sourceId))return;
          a.setAttribute('target', '_blank');
          a.setAttribute('rel', 'noopener noreferrer');
          a.addEventListener('click', function(e) {
            e.preventDefault();
            window.bmShowLinkConfirm(a.href);
          });
        });
      } else {
        var pre = document.createElement('pre');
        var code = document.createElement('code');
        if (effectiveLang === 'plaintext') {
          code.classList.add('hljs', 'nohighlight');
        } else {
          code.className = 'language-' + effectiveLang;
        }
        code.textContent = content;
        pre.appendChild(code);
        container.innerHTML = '';
        container.appendChild(pre);
        if (effectiveLang !== 'plaintext') {
          highlightReaderCode(container, effectiveLang);
        }
        applyHljsLineNumbers(container);
        addCodeCopyButtons(container);
      }

      return effectiveLang;
    }

    var currentReaderFavId = null;
    var currentReaderContent = null;
    var currentReaderTitle = null;

    const recentNoteKey = ['bookmark_recent_notes'];
    const storedRecentNotes = AppStorage.load(recentNoteKey);
    let recentReaderNotes = Array.isArray(storedRecentNotes) ? storedRecentNotes : [];

    function rememberReaderNote(id) {
      if (id == null || recentReaderNotes.at(-1) === id) return;
      recentReaderNotes = [...recentReaderNotes.filter(noteId => noteId !== id), id].slice(-12);
      AppStorage.save(recentNoteKey, recentReaderNotes);
    }

    // Local reader recovery; never included in bookmark export or cloud sync.
    let readerStateDatabase;
    let readerStateQueue=Promise.resolve();
    const readerStateScope=()=>AccountStorage.localScope()||(AccountStorage.isLocked()?'guest':'local');
    function openReaderStateDatabase(){
      return readerStateDatabase??=new Promise((resolve,reject)=>{
        const req=indexedDB.open('site-bookmark-reader',1);
        req.onupgradeneeded=()=>req.result.createObjectStore('reader-state');
        req.onerror=()=>reject(req.error);
        req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();readerStateDatabase=undefined;};resolve(db);};
      }).catch(error=>{readerStateDatabase=undefined;throw error;});
    }
    async function accessReaderState(scope,operation,value){
      const db=await openReaderStateDatabase();
      return new Promise((resolve,reject)=>{
        const tx=db.transaction('reader-state',operation==='get'?'readonly':'readwrite');
        const store=tx.objectStore('reader-state');
        const req=operation==='get'?store.get(scope):operation==='delete'?store.delete(scope):store.put(value,scope);
        tx.oncomplete=()=>resolve(req.result);
        tx.onabort=()=>reject(tx.error||req.error||new Error('Reader state transaction aborted'));
      });
    }
    function queueReaderState(scope,state,onError){
      const task=readerStateQueue.then(async()=>{
        if(state===null)return accessReaderState(scope,'delete');
        if(readerStateScope()!==scope)return;
        // Reuse the existing account-local encryption used for Viewer text.
        const value=AccountStorage.localScope()?{encrypted:true,value:await AccountStorage.sealViewerText(state,scope)}:{encrypted:false,value:state};
        if(readerStateScope()===scope)await accessReaderState(scope,'put',value);
      });
      readerStateQueue=task.catch(error=>{console.warn('Bookmark reader state',error);onError?.();});
      return task;
    }
    function openReader(title, content, notionId, codeLang, favId, notesList, options) {
      const recoveryScope=readerStateScope();
      currentReaderNotionId = notionId || null;
      currentReaderCodeLang = codeLang || 'auto';
      currentReaderFavId = favId || null;
      recordView(currentReaderFavId);
      currentReaderContent = content;
      currentReaderTitle = title || null;

      var readerNotes = notesList || bmData.favorites.filter(function(f) { return f.type==='note' || !f.url || !!f.content; });
      var readerListOpen = false;
      var readerListTabFilter = ['__favorite','__recent'].includes(currentThemeId) ? 'all' : (currentThemeId || 'all');
      var readerRightFavId = null;
      var readerRightContent = null;
      var readerRightScroll = null;
      var activePaneId = 'left'; // 'left' | 'right'

      function getNoteIndex(favId) {
        var id = favId !== undefined ? favId : currentReaderFavId;
        return readerNotes.findIndex(function(f) { return f.id === id; });
      }
	  
      var readerBg = document.querySelector('.bm-reader-bg');
      if (readerBg){
        readerBg.style.removeProperty('display');
      }

      prepareMarkdown(function() {
      loadHljs(function() {
        var effectiveLang = currentReaderCodeLang;
        if (effectiveLang === 'auto') effectiveLang = detectLangFromTitle(currentReaderTitle) || detectLangFromContent(content);
        var badgeLabel = getLangLabel(effectiveLang !== 'auto' ? effectiveLang : 'auto');
        var readerLeftEffectiveLang = effectiveLang;
        var readerRightEffectiveLang = 'auto';

        var reader = document.createElement('div');
        reader.className = 'bm-reader-bg';

        // ── Shared inline icons ──────────────────────────────────────────
        var ICO_MENU          = resolveIcon('menu');
        var ICO_COPY          = paneActionIcon('copy');
        var ICO_EDIT          = paneActionIcon('edit');
        var ICO_EXPORT        = paneActionIcon('export');
        var ICO_SEARCH        = resolveIcon('search');

        function paneActionIcon(name) {
          return '<span data-svgicon="' + name + '" aria-hidden="true"></span>';
        }

        function buildPaneNav(favId, btnPrevId, btnNextId, counterId) {
          var idx = getNoteIndex(favId);
          var total = readerNotes.length;
          if (total <= 1) return '<div class="bm-reader-pane-nav"></div>';
          return '<div class="bm-reader-pane-nav">' +
            '<button id="' + btnPrevId + '" data-tooltip="上一篇" aria-label="上一篇" ' + (idx <= 0 ? 'disabled' : '') + '>' + resolveIcon('arrowLeft') + '</button>' +
            '<span id="' + counterId + '">' + '<strong>' + (idx + 1) + '</strong> / ' + total + '</span>' +
            '<button id="' + btnNextId + '" data-tooltip="下一篇" aria-label="下一篇" ' + (idx >= total - 1 ? 'disabled' : '') + '>' + resolveIcon('arrowRight') + '</button>' +
          '</div>';
        }

        function buildHeader() {
          const right=activePaneId==='right' && readerRightFavId;
          const fav=bmData.favorites.find(f=>f.id===(right?readerRightFavId:currentReaderFavId));
          const title=right?(fav?.title||''):(currentReaderTitle||'');
          const lang=right?readerRightEffectiveLang:readerLeftEffectiveLang;
          return renderArticleHeader(fav,title,lang,'bmReaderDialogClose');
        }
        function getReaderListIcon(open){
          return resolveIcon(open?'panelLeftClose':'panelLeftOpen');
        }
        function syncReaderListButton(btn){
          if(!btn)return;
          const label=readerListOpen?'收合筆記清單':'展開筆記清單';
          btn.classList.toggle('active',readerListOpen);btn.dataset.tooltip=label;btn.setAttribute('aria-label',label);btn.setAttribute('aria-expanded',String(readerListOpen));btn.innerHTML=getReaderListIcon(readerListOpen);
        }
        function renderReaderListButton(){
          return '<button type="button" class="bm-hdr-btn'+(readerListOpen?' active':'')+'" id="bmReaderListBtn" aria-controls="bmReaderList" aria-expanded="'+readerListOpen+'" data-tooltip="'+(readerListOpen?'收合筆記清單':'展開筆記清單')+'" aria-label="'+(readerListOpen?'收合筆記清單':'展開筆記清單')+'">'+getReaderListIcon(readerListOpen)+'</button>';
        }
        function mountDisplayModeControls(el, controls){
          const hd=reader.querySelector(el.id==='bmReaderRightInner'?'#bmReaderRightPaneHd':'#bmReaderLeftPaneHd');
          const slot=hd?.querySelector('.bm-mode-slot823');
          if(slot) slot.replaceChildren(controls);
        }

        function buildLeftPaneHd() {
		  const isSplit = !!readerRightFavId;
		  const activeClass = isSplit ? (activePaneId === 'left' ? ' bm-pane-active' : ' bm-pane-inactive') : '';
		  return `
		    <div class="bm-reader-pane-hd${activeClass}" id="bmReaderLeftPaneHd">
		      ${renderReaderListButton()}
              ${buildPaneNav(currentReaderFavId, 'bmReaderPrevL', 'bmReaderNextL', 'bmReaderCounterL')}
		      <span class="bm-title-group12"><span class="bm-reader-pane-hd-title">${AppUtils.escHtml(currentReaderTitle || '')}</span><span class="bm-reader-pane-lang-badge">${AppUtils.escHtml(bookmarkType(bmData.favorites.find(f=>f.id===currentReaderFavId)||{}).label)}</span></span>
		      <span class="bm-mode-slot823"></span><div class="bm-reader-pane-hd-actions">
		        <button type="button" class="bm-reader-pane-hd-btn bm-pane-find144" id="bmPaneLFind" data-tooltip="搜尋內文" aria-label="搜尋內文" aria-pressed="false">${ICO_SEARCH}</button>
		        <button type="button" class="bm-mode-slide822" id="bmPaneLEdit" role="switch" aria-checked="false" aria-label="編輯模式"><span data-mode="view" data-tooltip="檢視">${resolveIcon('bookmarkPreview')}</span><span data-mode="edit" data-tooltip="編輯">${resolveIcon('edit')}</span></button>
		        <button class="bm-reader-pane-hd-btn" id="bmPaneLCopy" data-tooltip="複製" aria-label="複製">${ICO_COPY}</button><button type="button" class="bm-reader-pane-hd-btn" id="bmPaneLExport" data-tooltip="下載 HTML" aria-label="匯出 HTML">${ICO_EXPORT}</button>
		      </div>
		      <button class="bm-reader-pane-close" ${isSplit?'':'hidden'} id="bmReaderLeftClose" data-tooltip="${isSplit ? '關閉左側' : '關閉'}" aria-label="${isSplit ? '關閉左側' : '關閉'}">✕</button>
		    </div>
		  `;
		}
		
		function buildRightPaneHd() {
		  if (!readerRightFavId) return '';
		  const rightFav = readerNotes.find(f => f.id === readerRightFavId) ||
		                   bmData.favorites.find(f => f.id === readerRightFavId);
		  const rightTitle = rightFav ? (rightFav.title || '') : '';
		  const activeClass = activePaneId === 'right' ? ' bm-pane-active' : '';
		  return `
		    <div class="bm-reader-pane-hd${activeClass}" id="bmReaderRightPaneHd">
		      ${buildPaneNav(readerRightFavId, 'bmReaderPrevR', 'bmReaderNextR', 'bmReaderCounterR')}
		      <span class="bm-title-group12"><span class="bm-reader-pane-hd-title" id="bmReaderRightTitle">${AppUtils.escHtml(rightTitle)}</span><span class="bm-reader-pane-lang-badge">${AppUtils.escHtml(bookmarkType(rightFav||{}).label)}</span></span>
		      <span class="bm-mode-slot823"></span><div class="bm-reader-pane-hd-actions">
		        <button type="button" class="bm-reader-pane-hd-btn bm-pane-find144" id="bmPaneRFind" data-tooltip="搜尋內文" aria-label="搜尋內文" aria-pressed="false">${ICO_SEARCH}</button>
		        <button type="button" class="bm-mode-slide822" id="bmPaneREdit" role="switch" aria-checked="false" aria-label="編輯模式"><span data-mode="view" data-tooltip="檢視">${resolveIcon('bookmarkPreview')}</span><span data-mode="edit" data-tooltip="編輯">${resolveIcon('edit')}</span></button>
		        <button class="bm-reader-pane-hd-btn" id="bmPaneRCopy" data-tooltip="複製右側內容" aria-label="複製右側內容">${ICO_COPY}</button><button type="button" class="bm-reader-pane-hd-btn" id="bmPaneRExport" data-tooltip="下載 HTML" aria-label="匯出 HTML">${ICO_EXPORT}</button>
		      </div>
		      <button class="bm-reader-pane-close" id="bmReaderRightClose" data-tooltip="關閉右側" aria-label="關閉右側">✕</button>
		    </div>
		  `;
		}

        reader.innerHTML = `
		  ${buildHeader()}
		  <div class="bm-reader-body">
		    <div class="bm-reader-list bm-list-hidden" id="bmReaderList">
		      <div class="bm-reader-list-search">
		        <input id="bmReaderSearch" placeholder="搜尋筆記..." autocomplete="off">
		        <span class="bm-list-search-icon">${ICO_SEARCH}</span>
		      </div>
		      <div class="bm-reader-list-tabs" id="bmReaderListTabs"></div>
		      <div class="bm-reader-list-items" id="bmReaderListItems"></div>
		    </div>
		    <div class="bm-reader-main">
		      <div class="bm-reader-pane" id="bmReaderLeftPane">
		        ${buildLeftPaneHd()}
		        <div class="bm-reader-content" id="bmReaderContent">
		          <div class="bm-reader-inner" id="bmReaderInner"></div>
		        </div>
		      </div>
		      <div class="bm-reader-resizer" id="bmReaderResizer"></div>
		      <div class="bm-reader-right bm-pane-hidden" id="bmReaderRight">
		        ${buildRightPaneHd()}
		        <div class="bm-reader-content" id="bmReaderRightContent">
		          <div class="bm-reader-inner" id="bmReaderRightInner"></div>
		        </div>
		      </div>
		    </div>
		  </div>
		`;


        const pref12=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d;}catch(_){return d;}};
        const save12=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch(_){}};
        let direction12=pref12('bmCompareDirection12','horizontal');
        const ratios12=pref12('bmCompareRatios12',{horizontal:.5,vertical:.5});
        const compareTools=document.createElement('div');compareTools.className='bm-compare-tools12';
        compareTools.innerHTML=`<div class="bm-direction12" role="group"><button data-dir="horizontal" data-tooltip="左右比較" aria-label="左右比較">${resolveIcon('columns2')}</button><button data-dir="vertical" data-tooltip="上下比較" aria-label="上下比較">${resolveIcon('rows2')}</button></div><i></i><button class="bm-swap12" aria-label="交換文章"></button>`;
        reader.querySelector(".bm-reader-header").append(compareTools);
        const centerCompare14=()=>{const h=reader.querySelector(".bm-reader-header");if(!h)return;if(compareTools.parentNode!==h)h.append(compareTools);const main=reader.querySelector('.bm-reader-main'), grip=reader.querySelector('#bmReaderResizer');if(compareTools.hidden||!main)return;const hr=h.getBoundingClientRect(), mr=main.getBoundingClientRect(), gr=grip?.getBoundingClientRect();if(!hr.width||!mr.width)return;const x=direction12==='horizontal'&&gr?.width?gr.left+gr.width/2:mr.left+mr.width/2;const half=compareTools.offsetWidth/2;compareTools.style.left=Math.max(half,Math.min(hr.width-half,x-hr.left))+'px';};

        const swapBtnEl=compareTools.querySelector('.bm-swap12');
        let listScroll829;
        function refreshReaderLayout(){requestAnimationFrame(()=>{listScroll829?.updateScrollbar();centerCompare14();Object.values(edits17).forEach(e=>e.cm?.refresh());readerScroll?.updateScrollbar();readerRightScroll?.updateScrollbar();reader.querySelectorAll('#bmReaderInner,#bmReaderRightInner').forEach(el=>el._workScroll826?.forEach(n=>n.updateScrollbar()));});}
        function positionSwapBtn(){
          compareTools.hidden=!readerRightFavId;centerCompare14();
          reader.classList.toggle('bm-vertical12',!!readerRightFavId&&direction12==='vertical');
          reader.style.setProperty('--compare-ratio12',((ratios12[direction12]||.5)*100)+'%');
          compareTools.querySelector('.bm-direction12').dataset.direction=direction12;
          compareTools.querySelectorAll('[data-dir]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.dir===direction12)));
          swapBtnEl.innerHTML=resolveIcon(direction12==='vertical'?'arrowUpDown':'arrowLeftRight');
          swapBtnEl.dataset.tooltip=direction12==='vertical'?'上下交換':'左右交換';swapBtnEl.setAttribute('aria-label',swapBtnEl.dataset.tooltip);
        }
        compareTools.querySelectorAll('[data-dir]').forEach(b=>b.onclick=()=>{direction12=b.dataset.dir;save12('bmCompareDirection12',direction12);positionSwapBtn();refreshReaderLayout();});
        swapBtnEl.onclick=()=>doSwapPanes();compareTools.hidden=true;
        document.body.appendChild(reader);
        rememberReaderNote(favId);

        let restoredReaderState=options?.restore828;
        let readingMode82 = restoredReaderState?.mode || 'preview', editPreview82 = true, ratio82 = restoredReaderState?.ratio || 50;
        let beforeEdit828=readingMode82;
        let isRestoringReaderState=!!restoredReaderState;
        let lastReaderState;
        function persistReaderState(){
          if(isRestoringReaderState||!reader.isConnected||!currentReaderFavId||readerStateScope()!==recoveryScope)return;
          const capture=side=>{
            const el=reader.querySelector(side==='left'?'#bmReaderInner':'#bmReaderRightInner');
            const work=el.querySelector('.bm-work82'), session=edits17[side];
            const raw=work?.querySelector('textarea,.bm-reader-editor'), preview=work?.querySelector('.bm-preview82');
            const scroll=session?.cm?.getScrollInfo();
            return {editing:!!session,draft:session?.value()??null,mode:work?.dataset.mode,readMode:el.dataset.compareMode82||(side==='left'?readingMode82:'preview'),ratio:Number(el.dataset.ratio12)||ratio82,sourceScroll:scroll?.top??raw?.scrollTop??0,sourceX:scroll?.left??raw?.scrollLeft??0,previewScroll:preview?.scrollTop??0,previewX:preview?.scrollLeft??0};
          };
          const left=capture('left');
          const state={id:currentReaderFavId,ids:readerNotes.map(f=>f.id),theme:currentThemeId,mode:readingMode82,ratio:ratio82,list:readerListOpen,before:beforeEdit828,left,right:readerRightFavId?{...capture('right'),id:readerRightFavId}:null,active:activePaneId,direction:direction12,ratios:{...ratios12}};
          const serialized=JSON.stringify(state);
          if(serialized===lastReaderState)return;
          lastReaderState=serialized;
          queueReaderState(recoveryScope,state,()=>{if(lastReaderState===serialized)lastReaderState=undefined;});
        }
        function createDisplayModeButton(label, active, action, locked=false) {
          const b=document.createElement('button'); b.type='button'; b.className='bm-toggle82'; b.setAttribute('aria-pressed',String(active)); b.setAttribute("aria-disabled",String(locked));
          b.innerHTML=resolveIcon(label==='原始碼'?'ext-html':'bookmarkPreview'); b.dataset.tooltip=label; b.setAttribute('aria-label',label); b.onclick=locked?()=>{}:action; return b;
        }
        function syncDisplayModeButtons(group,...next){
          if(group.children.length!==next.length){group.replaceChildren(...next);return;}
          next.forEach((b,i)=>{const old=group.children[i];if(old.innerHTML!==b.innerHTML)old.innerHTML=b.innerHTML;old.dataset.tooltip=b.dataset.tooltip;old.setAttribute('aria-label',b.getAttribute('aria-label'));old.setAttribute('aria-pressed',b.getAttribute('aria-pressed'));old.disabled=false;old.setAttribute("aria-disabled",b.getAttribute("aria-disabled"));old.onclick=b.onclick;});
        }
        function createEditorDivider(work, refresh, explicitOwner) {
          const d=document.createElement('div'); d.className='bm-divider82'; d.tabIndex=0; d.setAttribute('role','separator'); d.setAttribute('aria-orientation','vertical');
          const owner=explicitOwner||work.closest('.bm-reader-inner'); let localRatio=Number(owner?.dataset.ratio12)||ratio82; const resize=x=>{localRatio=Math.max(20,Math.min(80,x));if(owner)owner.dataset.ratio12=localRatio;if(owner?.id==='bmReaderInner')ratio82=localRatio;work.style.setProperty('--ratio82',localRatio+'%');refresh?.();}; resize(localRatio);
          d.onpointerdown=e=>{e.preventDefault();d.setPointerCapture(e.pointerId);}; d.onpointermove=e=>{if(d.hasPointerCapture(e.pointerId)){const r=work.getBoundingClientRect();resize((e.clientX-r.left)/r.width*100);}};
          d.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();resize(localRatio+(e.key==='ArrowLeft'?-5:5));}}; return d;
        }
        function clearWorkScroll(el){el._workScroll826?.forEach(n=>n.destroy());el._workScroll826=[];el._shadow829?.forEach(fn=>fn());el._shadow829=[];}
        function mountScrollShadow(el,node,side){
          const work=el.querySelector('.bm-work82');if(!work)return;
          const layer=document.createElement('div');layer.className='bm-shadow829 '+side;layer.innerHTML='<i></i><i></i>';work.append(layer);
          const sync=()=>{const max=node.scrollHeight-node.clientHeight;layer.classList.toggle('top',max>2&&node.scrollTop>2);layer.classList.toggle('bottom',max>2&&node.scrollTop<max-2);};
          const ro=new ResizeObserver(sync);ro.observe(node);const mo=new MutationObserver(sync);mo.observe(node,{childList:true,subtree:true,characterData:true});node.addEventListener('scroll',sync);work.addEventListener('transitionend',sync);sync();
          (el._shadow829??=[]).push(()=>{ro.disconnect();mo.disconnect();node.removeEventListener('scroll',sync);work.removeEventListener('transitionend',sync);layer.remove();});return sync;
        }
        function mountWorkScroll(el, ...nodes){
          if(typeof NiceScroll!=='function')return;
          el._workScroll826=nodes.map(n=>new NiceScroll(n));
          nodes.forEach(n=>mountScrollShadow(el,n,n.classList.contains('bm-preview82')?'right':'left'));
          requestAnimationFrame(()=>el._workScroll826?.forEach(n=>n.updateScrollbar()));
        }
        function renderReadingPane(el, value, lang) {
          value=String(value??'');
          const previous=el._reading827;
          const reuse=previous && previous.work.isConnected && previous.value===value && previous.lang===lang && previous.compare===!!readerRightFavId;
          if(!reuse)clearWorkScroll(el); if(!reuse)el.replaceChildren(); el.classList.add('bm-reading82');
          const compare=!!readerRightFavId; const mode=compare?(el.dataset.compareMode82|| (el.id==='bmReaderInner'?readingMode82:'preview')):readingMode82;
          const controls=el._modes823||document.createElement('div');controls.className='bm-modes82';controls.setAttribute('role','group');controls.setAttribute('aria-label','顯示內容');
          const source=mode!=='preview', preview=mode!=='edit';
          syncDisplayModeButtons(controls,createDisplayModeButton('原始碼',source,()=>{if(compare)el.dataset.compareMode82=source?'preview':(preview?'split':'edit');else readingMode82=source?'preview':(preview?'split':'edit');renderReadingPane(el,value,lang);},source&&!preview),createDisplayModeButton('預覽',preview,()=>{if(compare)el.dataset.compareMode82=preview?'edit':(source?'split':'preview');else readingMode82=preview?'edit':(source?'split':'preview');renderReadingPane(el,value,lang);},preview&&!source));
          // Comparison allows switching between single views, not nested splits.
          
          if(reuse){previous.work.dataset.mode=mode; return;}
          const work=document.createElement('div');work.className='bm-work82';work.dataset.mode=mode;
          const raw=document.createElement('pre');raw.className='bm-reader-editor bm-source82';raw.textContent=value;
          const rendered=document.createElement('div');rendered.className='bm-preview82 bm-reader-inner';
          const status=document.createElement('footer');status.className='bm-status82';status.textContent=getLangLabel(lang)+' ｜ '+value.split('\n').length+' 行 ｜ '+value.length.toLocaleString()+' 字元 ｜ 唯讀';
          el._modes823=controls;mountDisplayModeControls(el,controls);el.append(work,status);work.append(raw,createEditorDivider(work),rendered);renderAndHighlight(rendered,value,lang,el.id==='bmReaderRightInner'?readerRightFavId:currentReaderFavId);mountWorkScroll(el,raw,rendered);
          el._reading827={work,value,lang,compare};
          work.addEventListener('transitionend',()=>el._workScroll826?.forEach(n=>n.updateScrollbar()));
        }
        var innerEl = document.getElementById('bmReaderInner');
        // Reader panes are created once per reader; their preview children are re-rendered.
        function handlePreviewCopy(event) {
          const pane = event.currentTarget;
          const selection = pane.ownerDocument.getSelection();
          if (!selection || selection.rangeCount !== 1 || selection.isCollapsed) return;
          const range = selection.getRangeAt(0);
          const start = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
          const preview = start?.closest('.bm-preview82');
          if (!preview || !pane.contains(preview) || !preview.contains(range.endContainer)) return;
          SiteClipboard.copySelection(event, preview);
        }
        innerEl.addEventListener('copy', handlePreviewCopy);
        reader.querySelector('#bmReaderRightInner').addEventListener('copy', handlePreviewCopy);
        renderReadingPane(innerEl, content, effectiveLang);

        var contentEl = document.getElementById('bmReaderContent');
        contentEl.style.overflow = 'auto';
        contentEl.style.scrollbarWidth = 'none';
        if (typeof NiceScroll === 'function') {
          readerScroll = new NiceScroll('#bmReaderContent');
        }

        const edits17 = {};
        const dirty17 = side => !!edits17[side]?.dirty;
        const anyEdit17 = () => !!(edits17.left || edits17.right);
        var isEditing = false;
        var editingPane = null;
        var cmEditor = null;
        var readerEdited = false;
        function getLeftTitleEl() { return reader.querySelector('.bm-reader-header .app-modal-header-title'); }
        var readerTitleEl = null; // unused; use getLeftTitleEl() instead

        // ── Rebuild header + pane headers ───────────────────────────────
        function refreshHeader() {
          var oldHeader = reader.querySelector('.bm-reader-header');
          var tmpDiv = document.createElement('div');
          tmpDiv.innerHTML = buildHeader();
          reader.replaceChild(tmpDiv.firstElementChild, oldHeader);centerCompare14();
          bindHeaderBtns();
          refreshPaneHeaders();
        }

        function preserveModeSwitch(oldHeader,newHeader) {
          const old=oldHeader.querySelector('.bm-mode-slide822'), next=newHeader.querySelector('.bm-mode-slide822');
          if(!old||!next)return;
          // Keep the animated node in the live header; replace only its siblings.
          const marker=document.createComment('mode'); next.replaceWith(marker);
          const parent=old.parentNode;
          // The header is rebuilt, but the switch retains its previous animation state.
          marker.replaceWith(old); old.getBoundingClientRect();
          // Read the live edit session, never the reading-mode template default.
          const side=old.id==='bmPaneREdit'?'right':'left';
          old.setAttribute('aria-checked',String(!!edits17[side]));
          old.setAttribute('aria-label',next.getAttribute('aria-label'));
        }
        function refreshPaneHeaders() {
          var isSplit = !!readerRightFavId;
          reader.classList.toggle('bm-reader-split824',isSplit);
          // Left pane header
          var oldL = document.getElementById('bmReaderLeftPaneHd');
          var tmpL = document.createElement('div');
          tmpL.innerHTML = buildLeftPaneHd();
          var newL = tmpL.firstElementChild;
          if (oldL) { preserveModeSwitch(oldL,newL); oldL.parentNode.replaceChild(newL, oldL); }
          // Right pane header
          var rightEl = document.getElementById('bmReaderRight');
          if (isSplit && rightEl) {
            var oldR = document.getElementById('bmReaderRightPaneHd');
            var tmpR = document.createElement('div');
            tmpR.innerHTML = buildRightPaneHd();
            var newR = tmpR.firstElementChild;
            if (oldR) { preserveModeSwitch(oldR,newR); oldR.parentNode.replaceChild(newR, oldR); }
            else { rightEl.insertBefore(newR, rightEl.firstChild); }
          }
          for(const el of reader.querySelectorAll("#bmReaderInner,#bmReaderRightInner")){if(el._modes823)mountDisplayModeControls(el,el._modes823);}
          bindHeaderBtns();
          bindPaneNavBtns();
          Object.values(edits17).forEach(e=>e.bind());
        }

        // ── Load note into main pane ─────────────────────────────────────
        function loadNote(fav) {
          if(fav.id===currentReaderFavId)return;
          confirmLeave(dirty17("left"), function() {
            findL.close();
            const resume=!!edits17.left; const mode=innerEl.querySelector(".bm-work82")?.dataset.mode;
            if (edits17.left) exitEditMode("left");
            readerEdited = false;
            currentReaderNotionId = fav.notionId || null;
            currentReaderCodeLang = fav.codeLang || 'auto';
            currentReaderFavId = fav.id; recordView(fav.id);
            rememberReaderNote(fav.id);
            currentReaderContent = fav.content;
            currentReaderTitle = fav.title || null;
            var lang = currentReaderCodeLang;
            if (lang === 'auto') lang = detectLangFromTitle(currentReaderTitle) || detectLangFromContent(currentReaderContent);
            readerLeftEffectiveLang = lang;
            innerEl.classList.remove('bm-editing');
            renderReadingPane(innerEl, currentReaderContent, lang);
            contentEl.scrollTop = 0;
            if (readerScroll) readerScroll.updateScrollbar();
            refreshHeader();
            refreshListHighlight();
            if(resume){readingMode82=mode==='split'?'split':'edit';enterEditMode('left');}
            persistReaderState();
          });
        }

        // ── Navigate prev / next (pane-aware) ───────────────────────────
        function navNote(delta) {
          if (activePaneId === 'right' && readerRightFavId) {
            var ridx = getNoteIndex(readerRightFavId);
            var rnext = readerNotes[ridx + delta];
            if (rnext) loadRightNote(rnext);
          } else {
            var idx = getNoteIndex();
            var next = readerNotes[idx + delta];
            if (next) loadNote(next);
          }
        }

        // ── Right split pane ─────────────────────────────────────────────
        function loadRightNote(fav) {
          if(fav.id===readerRightFavId)return;
          if(edits17.right){confirmLeave(dirty17("right"),()=>{exitEditMode("right");loadRightNote(fav);enterEditMode("right");});return;}
          findR.close();
          readerRightFavId = fav.id;
          recordView(fav.id);
          rememberReaderNote(fav.id);
          readerRightContent = fav.content;
          var rightInner = document.getElementById('bmReaderRightInner');
          var rightContent = document.getElementById('bmReaderRightContent');
          if (!rightInner) return;
          var lang = fav.codeLang || 'auto';
          if (lang === 'auto') lang = detectLangFromTitle(fav.title) || detectLangFromContent(fav.content || "");
          readerRightEffectiveLang = lang;
          rightInner.innerHTML = '';
          renderReadingPane(rightInner, fav.content, lang);
          rightContent.scrollTop = 0;
          if (readerRightScroll) readerRightScroll.updateScrollbar();
          refreshHeader();
          refreshListHighlight();
        }

        function openRightPane(fav, restoring=false) {
          if(edits17.right){loadRightNote(fav);return;}
          readerRightFavId = fav.id;
          if(!restoring){recordView(fav.id);rememberReaderNote(fav.id);}
          readerRightContent = fav.content;
          activePaneId = 'right';
          var rightEl = document.getElementById('bmReaderRight');
          var resizerEl = document.getElementById('bmReaderResizer');
          rightEl.classList.remove('bm-pane-hidden');
          if (resizerEl) resizerEl.classList.add('bm-split-show');
          // Remove old pane header and inject fresh one
          var oldHd = document.getElementById('bmReaderRightPaneHd');
          if (oldHd) oldHd.remove();
          var tmpR = document.createElement('div');
          tmpR.innerHTML = buildRightPaneHd();
          rightEl.insertBefore(tmpR.firstElementChild, rightEl.firstChild);
          bindPaneNavBtns();
          // Render content
          var rightInner = document.getElementById('bmReaderRightInner');
          var rightContent = document.getElementById('bmReaderRightContent');
          var lang = fav.codeLang || 'auto';
          if (lang === 'auto') lang = detectLangFromTitle(fav.title) || detectLangFromContent(fav.content || "");
          readerRightEffectiveLang = lang;
          rightInner.innerHTML = '';
          renderReadingPane(rightInner, fav.content, lang);
          rightContent.style.overflow = 'auto';
          rightContent.style.scrollbarWidth = 'none';
          if (typeof NiceScroll === 'function') {
            if (readerRightScroll) readerRightScroll.destroy();
            readerRightScroll = new NiceScroll('#bmReaderRightContent');
          }
          if(!edits17.left)renderReadingPane(innerEl,currentReaderContent,readerLeftEffectiveLang);
          // Refresh left pane header (show nav + active state)
          refreshHeader();
          positionSwapBtn();
          refreshListHighlight();
        }

        function closeRightPane() {
          if(edits17.right){confirmLeave(dirty17("right"),()=>{exitEditMode("right");closeRightPane();});return;}
          findR.close();
          var wasRightActive = activePaneId === 'right';
          readerRightFavId = null;
          activePaneId = 'left';
          var rightEl = document.getElementById('bmReaderRight');
          var resizerEl = document.getElementById('bmReaderResizer');
          rightEl.classList.add('bm-pane-hidden');
          if (resizerEl) resizerEl.classList.remove('bm-split-show');
          if (readerRightScroll) { readerRightScroll.destroy(); readerRightScroll = null; }
          if(!edits17.left)renderReadingPane(innerEl,currentReaderContent,readerLeftEffectiveLang);
          // Reset flex widths
          var leftPane = document.getElementById('bmReaderLeftPane');
          if (leftPane) leftPane.style.flex = '';
          refreshHeader();
          positionSwapBtn();
        }

        function closeLeftPane() {
          if (!readerRightFavId) { doClose(); return; }
          if (edits17.left?.saving || edits17.right?.saving) { showToast('請等待儲存完成'); return; }
          confirmLeave(dirty17('left'), () => {
            const fav = bmData.favorites.find(f=>f.id===readerRightFavId) || readerNotes.find(f=>f.id===readerRightFavId);
            if (!fav) return;
            const el = reader.querySelector('#bmReaderRightInner');
            const session = edits17.right;
            const work = el.querySelector('.bm-work82');
            const raw = work?.querySelector('textarea,.bm-reader-editor');
            const preview = work?.querySelector('.bm-preview82');
            const scroll = session?.cm?.getScrollInfo();
            const state = {draft:session?.value(), mode:work?.dataset.mode,
              sourceScroll:scroll?.top??raw?.scrollTop??0, sourceX:scroll?.left??raw?.scrollLeft??0,
              previewScroll:preview?.scrollTop??0, previewX:preview?.scrollLeft??0};
            const readMode = el.dataset.compareMode82 || 'preview';
            const ratio = Number(el.dataset.ratio12)||ratio82;
            if (edits17.left) exitEditMode('left');
            if (session) exitEditMode('right');
            loadNote(fav);
            readingMode82=readMode; innerEl.dataset.compareMode82=readMode;
            innerEl.dataset.ratio12=ratio; ratio82=ratio;
            closeRightPane();
            if (session) enterEditMode('left',undefined,state,true);
            else requestAnimationFrame(()=>{
              const w=innerEl.querySelector('.bm-work82');
              w?.querySelector('.bm-reader-editor')?.scrollTo(state.sourceX,state.sourceScroll);
              w?.querySelector('.bm-preview82')?.scrollTo(state.previewX,state.previewScroll);
            });
            persistReaderState();
          });
        }

        // ── Bind per-pane nav buttons ────────────────────────────────────
        function clearLegacyNavigationClass(){
          const list=reader.querySelector('#bmReaderList'), hd=reader.querySelector('#bmReaderLeftPaneHd');
          if(!list||!hd)return;
          list.classList.remove('bm-list-nav8210');
        }
        function bindPaneNavBtns() {
          clearLegacyNavigationClass();
          for (const [suffix,side] of [['L','left'],['R','right']]) {
            const button=reader.querySelector('#bmPane'+suffix+'Find');
            const find=side==='right'?findR:findL;
            if(!button||!find)continue;
            syncFindButton(side,find.isOpen());
            button.onclick=e=>{e.stopPropagation();if(side==='right'&&!readerRightFavId)return;
              if(activePaneId!==side){activePaneId=side;refreshHeader();}
              if(find.isOpen())find.close();else openFindBar(side);
            };
          }
          for(const [suffix,id] of [['L',currentReaderFavId],['R',readerRightFavId]]){const b=reader.querySelector('#bmDelete'+suffix+'82');if(b)b.onclick=()=>{if(!isEditing)showDeleteConfirm(id,doClose);};}
          var pL = document.getElementById('bmReaderPrevL');
          var nL = document.getElementById('bmReaderNextL');
          var pR = document.getElementById('bmReaderPrevR');
          var nR = document.getElementById('bmReaderNextR');
          if (pL) pL.addEventListener('click', function(e){ e.stopPropagation(); var i=getNoteIndex(); var f=readerNotes[i-1]; if(f) loadNote(f); });
          if (nL) nL.addEventListener('click', function(e){ e.stopPropagation(); var i=getNoteIndex(); var f=readerNotes[i+1]; if(f) loadNote(f); });
          if (pR) pR.addEventListener('click', function(e){ e.stopPropagation(); var i=getNoteIndex(readerRightFavId); var f=readerNotes[i-1]; if(f) loadRightNote(f); });
          if (nR) nR.addEventListener('click', function(e){ e.stopPropagation(); var i=getNoteIndex(readerRightFavId); var f=readerNotes[i+1]; if(f) loadRightNote(f); });
          // Close right pane
          var closeRBtn = document.getElementById('bmReaderRightClose');
          if (closeRBtn) closeRBtn.addEventListener('click', function(e){ e.stopPropagation(); closeRightPane(); });
          // Close only the left pane; retain the right note and its draft.
          var closeLBtn = document.getElementById('bmReaderLeftClose');
          if (closeLBtn) closeLBtn.onclick = e => { e.stopPropagation(); closeLeftPane(); };
          for (const [suffix, side] of [['L', 'left'], ['R', 'right']]) {
            const button = document.getElementById('bmPane' + suffix + 'Export');
            if (!button) continue;
            button.addEventListener('click', async function(e) {
              e.stopPropagation();
              if (edits17[side]) {
                showToast('請先儲存或取消編輯後再匯出');
                return;
              }
              const id = side === 'left' ? currentReaderFavId : readerRightFavId;
              const fav = bmData.favorites.find(item => item.id === id);
              if (!fav) return;
              button.disabled = true;
              try {
                await self.exportHtml([{ ...fav }]);
                showToast('已匯出 HTML');
              } catch (_) {
                showToast('HTML 匯出失敗，請再試一次');
              } finally {
                button.disabled = false;
              }
            });
          }
          // Left pane copy / edit
          var paneLCopy = document.getElementById('bmPaneLCopy');
          if (paneLCopy) paneLCopy.addEventListener('click', function(e){
            e.stopPropagation();
            copyBookmarkText(currentReaderContent, readerLeftEffectiveLang).then(function(ok){ showToast(ok ? '已複製左側內容' : '複製失敗'); });
          });
          var paneLEdit = document.getElementById('bmPaneLEdit');
          if (paneLEdit) paneLEdit.onclick = function(e){ e.stopPropagation(); if(e.currentTarget.getAttribute('aria-checked')==='false' && (e.target.closest('[data-mode]')?.dataset.mode === 'edit' || e.detail === 0)) enterEditMode('left'); };
          // Right pane copy / edit
          var paneRCopy = document.getElementById('bmPaneRCopy');
          if (paneRCopy) paneRCopy.addEventListener('click', function(e){
            e.stopPropagation();
            copyBookmarkText(readerRightContent || '', readerRightEffectiveLang).then(function(ok){ showToast(ok ? '已複製右側內容' : '複製失敗'); });
          });
          var paneREdit = document.getElementById('bmPaneREdit');
          if (paneREdit) paneREdit.onclick = function(e){ e.stopPropagation(); if(e.currentTarget.getAttribute('aria-checked')==='false' && (e.target.closest('[data-mode]')?.dataset.mode === 'edit' || e.detail === 0)) enterEditMode('right'); };
        }

        function activateReaderPane(event) {
          const pane = event.target.closest('.bm-reader-pane, .bm-reader-right');
          if (!pane || event.target.closest('.bm-reader-pane-hd') || !readerRightFavId) return;
          const side = pane.id === 'bmReaderLeftPane' ? 'left' : 'right';
          if (activePaneId === side) return;
          activePaneId = side;
          refreshHeader();
        }
        reader.addEventListener('mousedown', activateReaderPane);

        // ── Note list sidebar ────────────────────────────────────────────
        function buildListTabs() {
          var tabsEl = document.getElementById('bmReaderListTabs');
          if (!tabsEl) return;
          var seenIds = {};
          readerNotes.forEach(function(f) {
            (f.themeIds || []).forEach(function(tid) { seenIds[tid] = true; });
          });
          var themes = bmData.themes.filter(function(t) { return seenIds[t.id]; });
          if (!themes.length) { tabsEl.style.display = 'none'; return; }
          tabsEl.style.display = '';

          if (readerListTabFilter !== 'all') {
            // Show label for the active theme; tapping it resets to 'all'
            var activeTheme = bmData.themes.find(function(t) { return t.id === readerListTabFilter; });
            var label = activeTheme ? activeTheme.name : '全部';
            tabsEl.innerHTML = '<span class="bm-list-tab-label">' + AppUtils.escHtml(label) +
              ' <button class="bm-list-tab-reset" title="顯示全部">✕</button></span>';
            tabsEl.querySelector('.bm-list-tab-reset').addEventListener('click', function() {
              readerListTabFilter = 'all';
              buildListTabs();
              buildListItems((document.getElementById('bmReaderSearch') || {}).value || '');
            });
          } else {
            // Show all tabs
            var html = '<button class="bm-list-tab active" data-tab="all">全部</button>';
            themes.forEach(function(t) {
              html += '<button class="bm-list-tab" data-tab="' + AppUtils.escHtml(t.id) + '">' + AppUtils.escHtml(t.name) + '</button>';
            });
            tabsEl.innerHTML = html;
            tabsEl.querySelectorAll('.bm-list-tab').forEach(function(btn) {
              btn.addEventListener('click', function() {
                readerListTabFilter = this.dataset.tab;
                buildListTabs();
                buildListItems((document.getElementById('bmReaderSearch') || {}).value || '');
              });
            });
          }
        }

        let listTerms104=[], listLogic104="AND", listCase104=false;
        function buildListItems(filter) {
          var listEl = document.getElementById('bmReaderListItems');
          if (!listEl) return;
          listScroll829?.destroy();listScroll829=null;
          listEl.innerHTML = '';
          const terms104=[...new Set([...listTerms104,String(filter||'').trim()].filter(Boolean))];
          const norm104=x=>listCase104?String(x):String(x).toLocaleLowerCase();
          var showAll = readerListTabFilter === 'all';
          var notes = showAll ? readerNotes : readerNotes.filter(function(f) {
            return (f.themeIds || []).indexOf(readerListTabFilter) !== -1;
          });
          notes.forEach(function(f) {
            const matches104=terms104.map(t=>norm104(f.title||'').includes(norm104(t)));
            if(terms104.length && !(listLogic104==='AND'?matches104.every(Boolean):matches104.some(Boolean))) return;
            var item = document.createElement('div');
            var isLeft = f.id === currentReaderFavId;
            var isRight = f.id === readerRightFavId;
            item.className = 'bm-reader-list-item' + (isLeft ? ' active' : '') + (isRight ? ' active-right' : '');
            var titleText = AppUtils.escHtml(f.title || '（無標題）');
            if (terms104.length && f.title) {
              const re=new RegExp(terms104.slice().sort((a,b)=>b.length-a.length).map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),listCase104?'g':'gi');
              let cursor=0;titleText='';for(const m of f.title.matchAll(re)){titleText+=AppUtils.escHtml(f.title.slice(cursor,m.index))+'<mark class="bm-list-highlight">'+AppUtils.escHtml(m[0])+'</mark>';cursor=m.index+m[0].length;}titleText+=AppUtils.escHtml(f.title.slice(cursor));
            }
            var themeTagsHtml = '';
            if (showAll && f.themeIds && f.themeIds.length) {
              themeTagsHtml = '<span class="bm-list-theme-tags">' +
                f.themeIds.map(function(tid) {
                  return '<span class="bm-list-theme-tag">' + AppUtils.escHtml(getThemeName(tid)) + '</span>';
                }).join('') + '</span>';
            }
            item.innerHTML = '<span class="bm-list-title">' + titleText + '</span>' +
              themeTagsHtml +
              '<button class="bm-list-split-btn" title="並排開啟">⇌</button>';
            item.querySelector('.bm-list-title').addEventListener('click', function() {
              if (activePaneId === 'right' && readerRightFavId) loadRightNote(f);
              else loadNote(f);
            });
            item.querySelector('.bm-list-split-btn').addEventListener('click', function(e) {
              e.stopPropagation();
              openRightPane(f);
            });
            listEl.appendChild(item);
          });
          if(typeof NiceScroll==='function'&&readerListOpen){listScroll829=new NiceScroll(listEl);}
        }
        function refreshListHighlight() {
          var items = document.querySelectorAll('.bm-reader-list-item');
          items.forEach(function(item) {
            item.classList.toggle('active', false);
          });
          var q = (document.getElementById('bmReaderSearch') || {}).value || '';
          buildListItems(q);
        }
        function toggleList() {
          readerListOpen = !readerListOpen;
          var listEl = document.getElementById('bmReaderList');
          var tabEl = document.getElementById('bmReaderListTab');
          listEl.classList.toggle('bm-list-hidden', !readerListOpen);
          if (tabEl) tabEl.classList.toggle('bm-tab-visible', !readerListOpen);
          if (!readerListOpen){listScroll829?.destroy();listScroll829=null;}
          if (readerListOpen) {
            buildListTabs();
            buildListItems(document.getElementById('bmReaderSearch').value);
            var si = document.getElementById('bmReaderSearch');
            if (si) si.focus();
          }
          var btn = document.getElementById('bmReaderListBtn');
          syncReaderListButton(btn);
          refreshReaderLayout();
          listEl.addEventListener('transitionend',()=>{refreshReaderLayout();listScroll829?.updateScrollbar();},{once:true});
          clearLegacyNavigationClass();
        }


        // ── Quick note picker ────────────────────────────────────────────
        const cmdBg = document.createElement('div');
        cmdBg.className = 'bm-reader-cmd-bg';
        cmdBg.style.display = 'none';
        cmdBg.innerHTML = `
          <section class="bm-reader-cmd" aria-label="快速開啟筆記">
            <label for="bmReaderCmdInput">快速開啟筆記</label>
            <input id="bmReaderCmdInput" type="search" role="combobox" aria-autocomplete="list"
              aria-expanded="false" aria-controls="bmReaderQuickResults" autocomplete="off" placeholder="搜尋筆記標題…">
            <p class="bm-reader-quick-status" role="status"></p>
            <ul id="bmReaderQuickResults" role="listbox" aria-label="筆記"></ul>
            <div class="bm-reader-cmd-hint">↑ ↓ 選取 · Enter 開啟 · Shift+Enter 並排 · Esc 關閉</div>
          </section>`;
        reader.appendChild(cmdBg);

        const cmdInput = cmdBg.querySelector('input');
        const quickList = cmdBg.querySelector('ul');
        const quickStatus = cmdBg.querySelector('.bm-reader-quick-status');
        let quickResults = [];
        let quickIndex = 0;
        let previousFocus = null;

        function selectQuickResult(index, reveal = false) {
          quickIndex = index;
          const rows = [...quickList.children];
          rows.forEach((row, i) => row.setAttribute('aria-selected', String(i === index)));
          const selected = rows[index];
          if (selected) {
            cmdInput.setAttribute('aria-activedescendant', selected.id);
            if (reveal) selected.scrollIntoView({ block: 'nearest' });
          } else {
            cmdInput.removeAttribute('aria-activedescendant');
          }
        }

        function renderQuickResults() {
          const terms = cmdInput.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
          const notes = bmData.favorites.filter(note => note.type==='note' || !note.url || !!note.content);
          if (terms.length) {
            quickResults = notes.filter(note => {
              const title = (note.title || '').toLocaleLowerCase();
              return terms.every(term => title.includes(term));
            });
            quickStatus.textContent = quickResults.length ? quickResults.length + ' 篇筆記' : '找不到符合的筆記';
          } else {
            const noteById = new Map(notes.map(note => [note.id, note]));
            quickResults = [...recentReaderNotes].reverse().map(id => noteById.get(id)).filter(Boolean);
            quickStatus.textContent = quickResults.length ? '最近閱讀' : '輸入標題搜尋筆記';
          }

          quickList.replaceChildren();
          quickResults.forEach((note, index) => {
            const row = document.createElement('li');
            row.id = 'bmReaderQuickOption-' + index;
            row.dataset.index = index;
            row.setAttribute('role', 'option');
            const title = document.createElement('span');
            title.textContent = note.title || '（無標題）';
            const themes = document.createElement('small');
            themes.textContent = (note.themeIds || []).map(getThemeName).filter(Boolean).join('、');
            row.append(title, themes);
            quickList.append(row);
          });
          quickList.scrollTop = 0;
          selectQuickResult(quickResults.length ? 0 : -1);
        }

        function openCmd() {
          previousFocus = document.activeElement;
          cmdBg.style.display = 'flex';
          cmdInput.setAttribute('aria-expanded', 'true');
          cmdInput.value = '';
          renderQuickResults();
          cmdInput.focus();
        }

        function closeCmd() {
          cmdBg.style.display = 'none';
          cmdInput.setAttribute('aria-expanded', 'false');
          if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
          previousFocus = null;
        }

        function openQuickResult(index, split) {
          const note = quickResults[index];
          if (!note) return;
          closeCmd();
          if (!readerNotes.some(item => item.id === note.id)) readerNotes = [...readerNotes, note];

          const rightActive = activePaneId === 'right' && readerRightFavId;
          if (split) {
            if (rightActive) {
              activePaneId = 'left';
              loadNote(note);
            } else if (readerRightFavId) {
              activePaneId = 'right';
              loadRightNote(note);
            } else {
              openRightPane(note);
            }
          } else if (rightActive) {
            loadRightNote(note);
          } else {
            loadNote(note);
          }
        }

        cmdInput.addEventListener('input', renderQuickResults);
        cmdInput.addEventListener('keydown', event => {
          if (event.isComposing || !['ArrowUp', 'ArrowDown', 'Enter', 'Escape'].includes(event.key)) return;
          event.preventDefault();
          event.stopPropagation();
          if (event.key === 'Escape') closeCmd();
          else if (event.key === 'Enter') openQuickResult(quickIndex, event.shiftKey);
          else if (quickResults.length) {
            const step = event.key === 'ArrowUp' ? -1 : 1;
            selectQuickResult((quickIndex + step + quickResults.length) % quickResults.length, true);
          }
        });
        quickList.addEventListener('click', event => {
          const option = event.target.closest('[data-index]');
          if (option) openQuickResult(Number(option.dataset.index), event.shiftKey);
        });
        cmdBg.addEventListener('click', event => { if (event.target === cmdBg) closeCmd(); });

        // ── Edit mode ────────────────────────────────────────────────────
        function enterEditMode(pane, targetLine, restorePane=null, restoreFocus=true) {
          const side=pane || (readerRightFavId ? activePaneId : 'left');
          if(edits17[side])return;
          const other=side==='left'?'right':'left';
          if(edits17[other] && currentReaderFavId===readerRightFavId){showToast('同一篇文章已在另一側編輯');return;}
          const session=edits17[side]={dirty:false,cm:null};
          isEditing=true; activePaneId=side;
          var isSplit=!!readerRightFavId;
          var isRight=side==='right';
          let cmEditor=null;
          var editContent = isRight ? readerRightContent : currentReaderContent;
          if(!isRight)beforeEdit828=readingMode82;
          const initialDraft=typeof restorePane?.draft==='string'?restorePane.draft:editContent;
          readerEdited=initialDraft!==editContent;
          var editFavId  = isRight ? readerRightFavId   : currentReaderFavId;
          var editInnerEl = isRight ? document.getElementById('bmReaderRightInner') : innerEl;
          var editLang = isRight ? readerRightEffectiveLang : currentReaderCodeLang;
          if (editLang === 'auto') {
            var ef = bmData.favorites.find(function(f){ return f.id === editFavId; });
            if (ef) editLang = detectLangFromTitle(ef.title) || detectLangFromContent(editContent);
          }
          session.dirty=initialDraft!==editContent;
          session.compare=()=>{
            if(!session.dirty || reader.querySelector('.bm-edit-diff149'))return;
            const before=editContent, after=session.value();
            const rows=window.SiteDiff.lines(before,after);
            if(!rows){showToast('內容超過差異比對上限');return;}
            const dialog=document.createElement('dialog');
            dialog.className='app-dialog bm-edit-diff149';
            dialog.innerHTML=`<section class="app-dialog-panel-medium viewer-text-diff-panel"><header class="app-modal-header"><span class="app-modal-header-icon">${resolveIcon('compare')}</span><div class="app-modal-header-info"><h2 class="app-modal-header-title">編輯差異比對</h2><p class="app-modal-header-subtitle">正式版本與目前編輯內容</p></div><button type="button" class="app-modal-header-close" aria-label="關閉">×</button></header><div class="app-dialog-body viewer-text-diff-body"><div class="viewer-text-diff-grid"><div><div class="viewer-text-diff-version">正式版本</div><pre></pre></div><div></div><div><div class="viewer-text-diff-version">目前編輯內容</div><pre></pre></div></div></div></section>`;
            const panes=dialog.querySelectorAll('pre');
            const fragments=[document.createDocumentFragment(),document.createDocumentFragment()];
            const numbers=[0,0];
            for(const row of rows){for(let i=0;i<2;i++){
              const line=document.createElement('span');const text=row[i];
              if(text===null){line.className='is-gap';}else{
                line.dataset.lineNumber=String(++numbers[i]);line.textContent=text;
                if(row[1-i]===null){line.className=i?'is-added':'is-removed';line.dataset.diffSign=i?'+':'−';}
              }fragments[i].append(line);
            }}
            panes.forEach((pane,i)=>pane.append(fragments[i]));
            dialog.querySelector('button').onclick=()=>dialog.close();
            dialog.addEventListener('keydown',e=>{if(e.key==='Escape'||((e.ctrlKey||e.metaKey)&&['s','f'].includes(e.key.toLowerCase())))e.stopPropagation();});
            dialog.addEventListener('close',()=>{dialog.remove();},{once:true});
            window.SiteTooltip?.hide();reader.append(dialog);dialog.showModal();
          };

          session.bind=()=>{
            const hd=reader.querySelector(isRight?'#bmReaderRightPaneHd':'#bmReaderLeftPaneHd');
            const actions=hd?.querySelector('.bm-reader-pane-hd-actions');if(!actions)return;
            const sw=actions.querySelector('.bm-mode-slide822');
            sw.setAttribute('aria-checked','true');sw.onclick=e=>{e.stopPropagation();if(e.target.closest('[data-mode]')?.dataset.mode==='view'||e.detail===0)session.cancel();};
            actions.querySelectorAll('button:not(.bm-mode-slide822):not(.bm-pane-find144)').forEach(b=>b.remove());
            const save=document.createElement('button');save.className='bm-reader-pane-hd-btn bm-save17';save.dataset.tooltip='儲存';save.setAttribute('aria-label','儲存');save.innerHTML=resolveIcon('save');save.onclick=()=>session.save();
            const cancel=document.createElement('button');cancel.className='bm-reader-pane-hd-btn';cancel.dataset.tooltip='取消';cancel.setAttribute('aria-label','取消');cancel.innerHTML=resolveIcon('cancel');cancel.onclick=()=>session.cancel();const compare=document.createElement('button');compare.className='bm-reader-pane-hd-btn';compare.dataset.tooltip='比對修改內容';compare.setAttribute('aria-label','比對修改內容');compare.innerHTML=resolveIcon('compare');compare.onclick=()=>session.compare();actions.append(compare,save,cancel);
            session.paint=()=>{
              compare.disabled=!session.dirty;compare.classList.toggle('bm-compare-empty153',!session.dirty);save.disabled=!session.dirty||!!session.saving;
              const group=hd.querySelector('.bm-title-group12');
              const main=reader.querySelector('.bm-reader-header .bm-header-titleline');
              const target=!readerRightFavId&&!isRight?main:group;
              if(!isRight){for(const el of [main,group])if(el&&el!==target)el.querySelector('.bm-dirty17')?.remove();}
              paintStatus();
              if(!target)return;
              let badge=target.querySelector('.bm-dirty17');
              const state=saveState();
              if(state==='saved'){if(badge){badge.classList.add('bm-save-fade152');}return;}
              if(!badge){badge=document.createElement('span');badge.className='bm-dirty17';badge.setAttribute('role','status');target.append(badge);}
              badge.classList.remove('bm-save-fade152');
              if(badge.dataset.state===state)return;
              badge.dataset.state=state;badge.textContent=saveLabels[state];
              const paths={saving:'<path d="M4 14v6h16v-6"/><path class="bm-save-arrow152" d="M12 2v12m-5-5 5 5 5-5"/>',manual:'<path class="bm-save-check152" d="m5 12 4 4 10-10"/>',failed:'<path d="m6 6 12 12M18 6 6 18"/>'};
              if(paths[state])badge.insertAdjacentHTML('beforeend',`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths[state]}</svg>`);
            };session.paint();
          };
          clearWorkScroll(editInnerEl);


          editInnerEl.classList.remove('bm-reading82'); editInnerEl.classList.add('bm-editing');
          editInnerEl.innerHTML = '';
          var editorWrap = document.createElement('div');
          editorWrap.className = 'bm-reader-editor';
          const work=document.createElement('div');work.className='bm-work82';const priorMode=isSplit?(editInnerEl.dataset.compareMode82||(isRight?'preview':readingMode82)):readingMode82;work.dataset.mode=priorMode==='preview'?'split':priorMode; if(restorePane?.mode)work.dataset.mode=restorePane.mode;
          const modes=document.createElement('div');modes.className='bm-modes82';modes.setAttribute('role','group');modes.setAttribute('aria-label','顯示內容');
          const divider=createEditorDivider(work,()=>cmEditor?.refresh(),editInnerEl);
          const preview=document.createElement('div');preview.className='bm-preview82 bm-reader-inner';
          const status=document.createElement('footer');status.className='bm-status82';
          editInnerEl._modes823=modes;mountDisplayModeControls(editInnerEl,modes);editInnerEl.append(work,status);work.append(editorWrap,divider,preview);
          let timer, savedTimer;const value=()=>cmEditor?cmEditor.getValue():editorWrap.querySelector('textarea')?.value??initialDraft;
          const saveLabels={saving:'儲存中',dirty:'已修改',failed:'儲存失敗',manual:'已手動儲存',saved:'已儲存'};
          const saveState=()=>session.saving?'saving':session.dirty?(session.saveFailed?'failed':'dirty'):session.manualSaved?'manual':'saved';
          const paintStatus=()=>{const v=value();status.textContent=getLangLabel(editLang)+' ｜ '+v.split('\n').length+' 行 ｜ '+v.length.toLocaleString()+' 字元 ｜ '+saveLabels[saveState()];};
          const update=()=>{const v=value();paintStatus();if(work.dataset.mode!=='edit'){renderAndHighlight(preview,v,editLang,editFavId);requestAnimationFrame(()=>editInnerEl._workScroll826?.forEach(n=>{if(!n.scrollbar.isConnected)n.container.append(n.scrollbar);n.updateScrollbar();}));}};
          session.value=value;const changed=()=>{clearTimeout(savedTimer);session.manualSaved=false;session.saveFailed=false;session.dirty=value()!==editContent;session.paint?.();persistReaderState();clearTimeout(timer);timer=setTimeout(()=>{update();(isRight?findR:findL)?.refresh();},180);};
          function syncEditorDisplayModes(){const source=work.dataset.mode!=='preview', shown=work.dataset.mode!=='edit'; const change=mode=>{work.dataset.mode=mode;syncEditorDisplayModes();persistReaderState();update();requestAnimationFrame(()=>cmEditor?.refresh());}; syncDisplayModeButtons(modes,createDisplayModeButton('原始碼',true,()=>{},true),createDisplayModeButton('預覽',shown,()=>change(shown?'edit':'split'),!source));}
          syncEditorDisplayModes();if(!isSplit&&readingMode82==='preview'&&!restorePane){work.dataset.mode='preview';work.getBoundingClientRect();requestAnimationFrame(()=>{if(work.isConnected){work.dataset.mode='split';syncEditorDisplayModes();update();}});}mountWorkScroll(editInnerEl,preview);work.addEventListener('transitionend',()=>{cmEditor?.refresh();editInnerEl._workScroll826?.forEach(n=>n.updateScrollbar());});
          editorWrap.addEventListener('input',changed);update();

          loadCodeMirror(editLang).catch(function() { return window.CodeMirror; }).then(function(CodeMirror) {
            if (edits17[side]!==session || !editorWrap.isConnected) return;
            if (!CodeMirror) {
              editorWrap.innerHTML = '<textarea style="width:100%;height:100%;background:#282c34;color:#abb2bf;border:none;padding:16px;font-family:monospace;font-size:14px;resize:none">' + AppUtils.escHtml(initialDraft) + '</textarea>';
              const ta=editorWrap.querySelector('textarea');if(typeof NiceScroll==='function')editInnerEl._workScroll826.push(new NiceScroll(ta,{smoothScroll:false}));mountScrollShadow(editInnerEl,ta,'left');if(restorePane)requestAnimationFrame(()=>{ta.scrollTo(restorePane.sourceX||0,restorePane.sourceScroll||0);preview.scrollTo(restorePane.previewX||0,restorePane.previewScroll||0);});return;
            }
            cmEditor = session.cm = CodeMirror(editorWrap, {
              value: initialDraft,
              mode: getCmMode(editLang),
              theme: isDarkMode() ? 'material-darker' : 'eclipse',
              lineNumbers: true, tabSize: 2, indentWithTabs: false, lineWrapping: true, scrollbarStyle: 'native'
            });
            if(restorePane?.history){cmEditor.setHistory(restorePane.history);if(restorePane.selections)cmEditor.setSelections(restorePane.selections);}
            if(restoreFocus)cmEditor.focus();
            if(Number.isInteger(targetLine)){const line=Math.max(0,Math.min(cmEditor.lineCount()-1,targetLine));cmEditor.setCursor(line,0);cmEditor.scrollIntoView({line,ch:0},80);}
            const sc=cmEditor.getScrollerElement(); if(typeof NiceScroll==='function'){editInnerEl._workScroll826.push(new NiceScroll(sc,{smoothScroll:false}));} const sync=mountScrollShadow(editInnerEl,sc,'left');cmEditor.on('update',()=>{sync?.();editInnerEl._workScroll826?.forEach(n=>n.updateScrollbar());});cmEditor.on('change',changed);
            update(); (isRight?findR:findL)?.refresh();
            if(restorePane)requestAnimationFrame(()=>{if(edits17[side]!==session)return;cmEditor.refresh();cmEditor.scrollTo(restorePane.sourceX||0,restorePane.sourceScroll||0);preview.scrollTo(restorePane.previewX||0,restorePane.previewScroll||0);});
          });

          session.cleanup=()=>{clearTimeout(timer);clearTimeout(savedTimer);if(!isRight)reader.querySelector('.bm-reader-header .bm-dirty17')?.remove();reader.querySelector(isRight?'#bmReaderRightPaneHd':'#bmReaderLeftPaneHd')?.querySelector('.bm-dirty17')?.remove();};
          session.save=async()=>{if(!session.dirty||session.saving)return;clearTimeout(savedTimer);session.manualSaved=false;session.saveFailed=false;session.saving=true;session.paint?.();const val=value();const fav=bmData.favorites.find(f=>f.id===editFavId);if(!fav){session.saveFailed=true;session.saving=false;session.paint?.();return;}fav.content=val;fav.updatedAt=Date.now();if(fav.autoSnapshot){try{Object.assign(fav,await noteSnapshotPair(val,editLang,fav.title));}catch(e){console.warn(e);showToast('快照更新失敗');}}if(currentReaderFavId===editFavId)currentReaderContent=val;if(readerRightFavId===editFavId)readerRightContent=val;try{saveBmData();editContent=val;session.dirty=value()!==editContent;if(edits17[side]===session){update();persistReaderState();}if(currentReaderFavId===readerRightFavId&&!edits17[isRight?'left':'right']){const el=isRight?innerEl:reader.querySelector('#bmReaderRightInner');if(el)renderReadingPane(el,val,editLang);}if(edits17[side]===session&&!session.dirty){session.manualSaved=true;savedTimer=setTimeout(()=>{session.manualSaved=false;if(edits17[side]===session&&reader.isConnected)session.paint?.();},3000);}}catch(e){session.saveFailed=true;console.warn(e);}finally{session.saving=false;if(edits17[side]===session)session.paint?.();}};
          session.cancel=()=>confirmLeave(session.dirty,()=>exitEditMode(side));
          session.bind();
        }
        function exitEditMode(side) {
          const session=edits17[side];if(!session)return;session.cleanup?.();delete edits17[side];isEditing=anyEdit17();
          const right=side==='right';const el=right?reader.querySelector('#bmReaderRightInner'):innerEl;
          if(!right){readingMode82=beforeEdit828;reader.querySelector('.bm-reader-header .bm-dirty17')?.remove();}
          el.classList.remove('bm-editing');renderReadingPane(el,right?readerRightContent:currentReaderContent,right?readerRightEffectiveLang:readerLeftEffectiveLang);refreshPaneHeaders();persistReaderState();
        }

        // ── Close reader ─────────────────────────────────────────────────
        function doClose() {
          confirmLeave(dirty17("left")||dirty17("right"), function() {
            findL.close(); findR.close();
            Object.values(edits17).forEach(e=>e.cleanup?.());
            readerEdited = false;
            listScroll829?.destroy();
            clearInterval(readerStateTimer);window.removeEventListener('pagehide',persistReaderState);queueReaderState(recoveryScope,null);
            document.removeEventListener('keydown', keyHandler);
            window.removeEventListener('resize', onWindowResize);
            reader.querySelectorAll("#bmReaderInner,#bmReaderRightInner").forEach(clearWorkScroll);
            readerScroll?.destroy();
            menuObserver16.disconnect();
            reader.remove();
            cmdBg.remove();
            readerScroll = null;
            if (readerRightScroll) { readerRightScroll.destroy(); readerRightScroll = null; }
          });
        }

        function doSwapPanes() {
          if (!readerRightFavId) return;
          if(Object.values(edits17).some(e=>e.saving || !e.cm || typeof e.cm.getHistory!=='function' || typeof e.cm.setHistory!=='function')){showToast('請等待儲存或編輯器載入完成');return;}
          const captureEdit=side=>{const e=edits17[side];if(!e)return null;const el=reader.querySelector(side==='left'?'#bmReaderInner':'#bmReaderRightInner');const sc=e.cm.getScrollInfo(), pv=el.querySelector('.bm-preview82');return {draft:e.value(),mode:el.querySelector('.bm-work82')?.dataset.mode,history:e.cm.getHistory(),selections:e.cm.listSelections(),sourceX:sc.left,sourceScroll:sc.top,previewX:pv?.scrollLeft||0,previewScroll:pv?.scrollTop||0};};
          const leftEdit=captureEdit('left'),rightEdit=captureEdit('right'),active=activePaneId;
          if(leftEdit)exitEditMode('left');if(rightEdit)exitEditMode('right');
          const ri12=reader.querySelector("#bmReaderRightInner"); const capture12=el=>({mode:el.dataset.compareMode82||el.querySelector(".bm-work82")?.dataset.mode,ratio:el.dataset.ratio12,scroll:[...el.querySelectorAll(".bm-reader-editor,.bm-preview82")].map(n=>[n.scrollLeft,n.scrollTop])});const l12=capture12(innerEl),r12=capture12(ri12); for(const [el,st] of [[innerEl,r12],[ri12,l12]]){el.dataset.compareMode82=st.mode||"preview";el.dataset.ratio12=st.ratio||50;}
          var tmpId = currentReaderFavId, tmpContent = currentReaderContent,
              tmpTitle = currentReaderTitle, tmpNotionId = currentReaderNotionId,
              tmpLang = currentReaderCodeLang, tmpEffLang = readerLeftEffectiveLang;
          currentReaderFavId = readerRightFavId;
          currentReaderContent = readerRightContent;
          var rightFav = readerNotes.find(function(f){ return f.id === readerRightFavId; }) ||
                         bmData.favorites.find(function(f){ return f.id === readerRightFavId; });
          currentReaderTitle = rightFav ? (rightFav.title || '') : '';
          currentReaderNotionId = rightFav ? (rightFav.notionId || null) : null;
          currentReaderCodeLang = rightFav ? (rightFav.codeLang || 'auto') : 'auto';
          readerLeftEffectiveLang = readerRightEffectiveLang;
          readerRightFavId = tmpId;
          readerRightContent = tmpContent;
          readerRightEffectiveLang = tmpEffLang;
          findL.close(); findR.close();
          innerEl.innerHTML = '';
          renderReadingPane(innerEl, currentReaderContent, readerLeftEffectiveLang);
          var rightInner = document.getElementById('bmReaderRightInner');
          if (rightInner) { rightInner.innerHTML = ''; renderReadingPane(rightInner, readerRightContent, readerRightEffectiveLang); }
          refreshHeader();
          refreshListHighlight();
          readingMode82=innerEl.dataset.compareMode82||'preview';ratio82=Number(innerEl.dataset.ratio12)||50;
          if(rightEdit)enterEditMode('left',undefined,rightEdit,active==='right');
          if(leftEdit)enterEditMode('right',undefined,leftEdit,active==='left');
          activePaneId=active==='left'?'right':'left';refreshHeader();persistReaderState();
          requestAnimationFrame(()=>{for(const [el,st] of [[innerEl,r12],[ri12,l12]])el.querySelectorAll(".bm-reader-editor,.bm-preview82").forEach((n,i)=>{if(st.scroll[i])n.scrollTo(...st.scroll[i]);});});
        }

        // ── Find in note (one instance per pane) ────────────────────────
        function makeFindInstance(pane) {
          const innerId = pane === 'right' ? 'bmReaderRightInner' : 'bmReaderInner';
          const getInner = () => reader.querySelector('#'+innerId);
          const bar = document.createElement('div');
          bar.className = 'bm-find-bar bm-find-inline';
          bar.innerHTML = '<input class="bm-find-input" placeholder="搜尋..." autocomplete="off" spellcheck="false">';
          const inp = bar.firstElementChild;
          const field=document.createElement('div');field.className='bm-quick-field';
          const wrap=document.createElement('div');wrap.className='bm-quick-search open bm-note-search64';wrap.append(field);bar.prepend(wrap);
          const tags=document.createElement('div');tags.className='bm-quick-tags';tags.append(inp);
          const caseBtn=document.createElement('button');caseBtn.className='bm-case-toggle';caseBtn.textContent='Aa';caseBtn.dataset.tooltip='區分大小寫';
          const logic=document.createElement('button');logic.className='bm-quick-logic';logic.innerHTML='<span class="bm-logic-words"><span>and</span><span>or</span></span>';
          const submit=document.createElement('button');submit.className='bm-note-submit64';submit.innerHTML=ICO_SEARCH;submit.dataset.tooltip='搜尋';
          field.append(caseBtn,tags,logic,submit);
          let words=[], matchCase=false, op='AND', loadedKey=null;
          const key=()=> 'bm-note-find64:'+ (pane==='right'?readerRightFavId:currentReaderFavId);
          const terms=()=>[...new Set([...words,inp.value.trim()].filter(Boolean))];
          function save(history=false){try{AccountStorage.setItem(key(),JSON.stringify({tags:words,draft:inp.value,logic:op,matchCase}));}catch(_){}if(history)window.bmSearchHistory?.save({tags:terms(),logic:op,matchCase,scopes:['content']});}
          function sync(){tags.querySelectorAll('.bm-quick-tag').forEach(n=>n.remove());words.forEach((w,i)=>{const b=document.createElement('button');b.className='bm-quick-tag bmsc-stag-c'+(i<10?i:'x');b.textContent=w+' ×';b.onclick=()=>{words.splice(i,1);change();};tags.insertBefore(b,inp);});logic.dataset.logic=op.toLowerCase();logic.dataset.tooltip=op==='AND'?'全部符合':'任一符合';caseBtn.setAttribute('aria-pressed',String(matchCase));}
          function load(){if(loadedKey===key())return;loadedKey=key();let v={};try{v=JSON.parse(AccountStorage.getItem(loadedKey)||'{}');}catch(_){}words=Array.isArray(v.tags)?v.tags:[];inp.value=v.draft||'';op=v.logic==='OR'?'OR':'AND';matchCase=!!v.matchCase;sync();}
          function change(history=false){sync();save(history);run(true);}
          function commit(){words=terms();inp.value='';change(true);inp.focus();}
          caseBtn.onclick=()=>{matchCase=!matchCase;change(true);};logic.onclick=()=>{op=op==='AND'?'OR':'AND';change(true);};submit.onclick=commit;
          window.bmSearchHistory?.attach(field,null,item=>{words=item.tags.slice();inp.value='';op=item.logic;matchCase=item.matchCase;change(true);});
          const controls=document.createElement('div');controls.className='bm-find-controls65';bar.append(controls);
          let opened = false, observer, work, active = 'source';
          const groups = ['source','preview'].map(kind => {
            const g = document.createElement('div'); g.className='bm-find-group';
            const label=kind==='source'?'原始碼':'預覽';
            g.innerHTML=`<span class="bm-find-kind" data-tooltip="${label}">${resolveIcon(kind==='source'?'ext-html':'bookmarkPreview')}</span><span class="bm-find-counter"></span><button class="bm-find-nav" data-tooltip="${label}：上一筆">↑</button><button class="bm-find-nav" data-tooltip="${label}：下一筆">↓</button><button class="bm-find-results-toggle" data-tooltip="${label}：搜尋結果"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M5 6H19M5 12H15M5 18H11"/></svg></button>`;
            controls.append(g);
            const results=document.createElement('section');results.className='bm-find-results8210';results.hidden=true;
            results.innerHTML=`<div class="bm-find-grip8210"></div><header>${label}搜尋結果 <span></span><button type="button" aria-label="收合搜尋結果" data-tooltip="收合搜尋結果">×</button></header><div class="bm-find-items8210"></div>`;
            const rows=results.lastElementChild, counter=g.querySelector('.bm-find-counter');
            let hits=[], idx=-1, cm=null, current=null, scroll;
            function clear(){current?.clear();current=null;hits.forEach(h=>{h.marker?.clear();if(h.node?.parentNode){const parent=h.node.parentNode;h.node.replaceWith(document.createTextNode(h.node.textContent));parent.normalize();}});hits=[];idx=-1;cm=null;}
            function select(i, move=true){if(!hits.length)return;idx=i;if(move)active=kind;current?.clear();current=null;hits.forEach((h,j)=>h.node?.classList.toggle('bm-find-current',i===j));const h=hits[i];if(h.ta&&move){h.ta.setSelectionRange(h.start,h.end);}if(cm){current=cm.markText(h.from,h.to,{className:'bm-find-current'});if(move)cm.scrollIntoView({from:h.from,to:h.to},60);}else if(move)h.node?.scrollIntoView({block:'center',inline:'nearest',behavior:'auto'});counter.textContent=(i+1)+'/'+hits.length;rows.querySelectorAll('button').forEach((b,j)=>b.classList.toggle('active',i===j));}
            function syncPanel(){if(!work)return;const on=!results.hidden;work.style.setProperty('--find-'+kind+'-height',on?results.getBoundingClientRect().height+'px':'0px');g.querySelector('.bm-find-results-toggle').classList.toggle('active',on);}
            function paint(){syncPanel();rows.replaceChildren();results.querySelector('header span').textContent=hits.length;hits.forEach((h,i)=>{const b=document.createElement('button');b.type='button';b.className='bm-find-hit8210';b.textContent=(i+1)+'  '+h.context;b.classList.toggle('active',i===idx);b.onclick=()=>select(i);rows.append(b);});scroll?.updateScrollbar();}
            function search(term,visible,move){clear();g.hidden=!visible;if(!visible){results.hidden=true;syncPanel();return;}const target=work?.querySelector(kind==='source'?'.bm-reader-editor':'.bm-preview82');const ts=terms();const esc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');const re=new RegExp(ts.slice().sort((a,b)=>b.length-a.length).map(esc).join('|'),matchCase?'g':'gi');
              if(ts.length&&target){cm=kind==='source'?edits17[pane]?.cm:null;const ta=kind==='source'?target.querySelector('textarea'):null;
                const all=cm?cm.getValue():ta?ta.value:target.textContent;const norm=x=>matchCase?x:x.toLowerCase();if(op==='AND'&&!ts.every(x=>norm(all).includes(norm(x)))){counter.textContent='0/0';g.querySelectorAll('.bm-find-nav').forEach(b=>b.disabled=true);paint();return;}
                if(cm||ta){const value=cm?cm.getValue():ta.value;for(const m of value.matchAll(re)){const h={context:value.slice(Math.max(0,m.index-45),m.index+m[0].length+45)};if(cm){h.from=cm.posFromIndex(m.index);h.to=cm.posFromIndex(m.index+m[0].length);h.marker=cm.markText(h.from,h.to,{className:'bm-find-match bmsc-stag-c'+(ts.findIndex(x=>norm(x)===norm(m[0]))<10?ts.findIndex(x=>norm(x)===norm(m[0])):'x')});}else{h.start=m.index;h.end=m.index+m[0].length;h.ta=ta;}hits.push(h);}}
                else {const walker=document.createTreeWalker(target,NodeFilter.SHOW_TEXT);const nodes=[];let n;while((n=walker.nextNode())){if(!n.parentElement.closest('script,style,button,.nice-scroll-bar,.hljs-ln-numbers,.bm-code-tools8211'))nodes.push(n);}nodes.forEach(n=>{const value=n.nodeValue;let last=0;const frag=document.createDocumentFragment();for(const m of value.matchAll(re)){frag.append(document.createTextNode(value.slice(last,m.index)));const mark=document.createElement('mark');mark.className='bm-find-match bmsc-stag-c'+(ts.findIndex(x=>norm(x)===norm(m[0]))<10?ts.findIndex(x=>norm(x)===norm(m[0])):'x');mark.textContent=m[0];frag.append(mark);hits.push({node:mark,context:value.slice(Math.max(0,m.index-45),m.index+m[0].length+45)});last=m.index+m[0].length;}if(last){frag.append(document.createTextNode(value.slice(last)));n.replaceWith(frag);}});}}
              counter.textContent=ts.length?'0/0':'';if(hits.length)select(0,move);g.querySelectorAll('.bm-find-nav').forEach(b=>b.disabled=!hits.length);paint();}
            function nav(d){if(!hits.length)return;select((idx+d+hits.length)%hits.length);const h=hits[idx];if(h.ta){h.ta.focus();h.ta.setSelectionRange(h.start,h.end);}}
            const buttons=g.querySelectorAll('.bm-find-nav');buttons[0].onclick=()=>nav(-1);buttons[1].onclick=()=>nav(1);
            g.querySelector('.bm-find-results-toggle').onclick=()=>{active=kind;const inner=getInner();if(!inner)return;work.append(results);results.dataset.kind=kind;syncPanel();results.hidden=!results.hidden;if(!results.hidden&&typeof NiceScroll==='function'){scroll?.destroy();scroll=new NiceScroll(rows);}paint();refreshReaderLayout();};
            results.querySelector('header button').onclick=()=>{results.hidden=true;syncPanel();refreshReaderLayout();};
            const grip=results.firstElementChild;let drag=null;
            grip.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();drag={id:e.pointerId,y:e.clientY,height:results.getBoundingClientRect().height};grip.setPointerCapture(e.pointerId);grip.classList.add('dragging');};
            grip.onpointermove=e=>{if(!drag||drag.id!==e.pointerId||!grip.hasPointerCapture(e.pointerId))return;const delta=drag.y-e.clientY;if(!delta)return;const inner=getInner();if(!inner)return;const max=Math.max(90,work.clientHeight-80);results.style.height=Math.max(90,Math.min(max,drag.height+delta))+'px';syncPanel();scroll?.updateScrollbar();};
            for(const event of ['pointerup','pointercancel','lostpointercapture'])grip.addEventListener(event,()=>{drag=null;grip.classList.remove('dragging');refreshReaderLayout();});
            return {kind,g,search,nav,clear,close(){clear();scroll?.destroy();scroll=null;results.hidden=true;syncPanel();results.remove();}};
          });
          const closeBtn=document.createElement('button');closeBtn.className='bm-find-close';closeBtn.dataset.tooltip='關閉 (Esc)';closeBtn.textContent='✕';controls.append(closeBtn);
          function run(move=false){if(!opened)return;const inner=getInner();const next=inner?.querySelector('.bm-work82');if(!next)return;observer?.disconnect();work=next;load();if(bar.parentNode!==inner)inner.insertBefore(bar,work);const mode=work.dataset.mode;const previousActive=active;groups.forEach(g=>g.search(inp.value,g.kind==='source'?mode!=='preview':mode!=='edit',move));active=previousActive;if(groups.find(g=>g.kind===active)?.g.hidden)active=mode==='preview'?'preview':'source';observer?.observe(inner,{childList:true});observer?.observe(work,{attributes:true,attributeFilter:['data-mode']});const preview=work.querySelector('.bm-preview82');if(preview)observer?.observe(preview,{childList:true,subtree:true,characterData:true});}
          function open(){const focused=document.activeElement;const el=getInner();if(el?.contains(focused)){if(focused.closest('.bm-preview82'))active='preview';else if(focused.closest('.bm-reader-editor'))active='source';}if(!opened){opened=true;syncFindButton(pane,true);observer=new MutationObserver(records=>{if(records.some(r=>r.type==='attributes'||r.type==='characterData'||r.target===getInner()||!r.target.closest?.('[class*=nice-scroll]')&& !Array.from(r.addedNodes).concat(Array.from(r.removedNodes)).every(n=>n.nodeType===1&&String(n.className).includes('nice-scroll'))))run(false);});run(true);refreshReaderLayout();}inp.select();inp.focus();}
          function close(){opened=false;syncFindButton(pane,false);observer?.disconnect();groups.forEach(g=>g.close());bar.remove();refreshReaderLayout();}
          inp.oninput=()=>change();inp.onkeydown=e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Backspace'&&!inp.value&&words.length){e.preventDefault();e.stopPropagation();words.pop();change();return;}if(e.key==='Enter'){e.preventDefault();e.stopPropagation();if(inp.value.trim())commit();else groups.find(g=>g.kind===active)?.nav(e.shiftKey?-1:1);}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}};closeBtn.onclick=close;
          return {open,close,clearHighlights:()=>groups.forEach(g=>g.clear()),reposition:()=>{},refresh:()=>run(false),isOpen:()=>opened};
        }

        var findL = makeFindInstance('left');
        var findR = makeFindInstance('right');

        function syncFindButton(side,opened){
          const button=reader.querySelector(side==='right'?'#bmPaneRFind':'#bmPaneLFind');
          if(!button)return;
          button.setAttribute('aria-pressed',String(opened));
          button.dataset.tooltip=opened?'關閉內文搜尋':'搜尋內文';
          button.setAttribute('aria-label',button.dataset.tooltip);
        }
        function openFindBar(side=activePaneId) {
          var isRight = readerRightFavId && side === 'right';
          if (isRight) findR.open(); else findL.open();
        }
        function closeFindBar() { findL.close(); findR.close(); }

        // ── Bind header buttons ──────────────────────────────────────────
        function bindHeaderBtns() {
          var focus82=reader.querySelector('#bmFocus82'); if(focus82){focus82.classList.toggle('active',reader.classList.contains('bm-focus82'));focus82.onclick=()=>{reader.classList.toggle('bm-focus82');focus82.classList.toggle('active');};}
          var backBtn = document.getElementById('bmReaderBack');
          if (backBtn) backBtn.onclick=doClose;
          const dialogClose=reader.querySelector("#bmReaderDialogClose");if(dialogClose)dialogClose.onclick=doClose;
          var listBtn = document.getElementById('bmReaderListBtn');
          if (listBtn) {syncReaderListButton(listBtn);listBtn.onclick=toggleList;}
          // List sidebar close btn
          var listCloseBtn = document.getElementById('bmReaderListClose');
          if (listCloseBtn) listCloseBtn.onclick=function() { if (readerListOpen) toggleList(); };
          // Edge tab to open list
          var tabEl = document.getElementById('bmReaderListTab');
          if (tabEl) {
            tabEl.classList.toggle('bm-tab-visible', !readerListOpen);
            tabEl.onclick=toggleList;
          }
		  // 主選單
		  
          var mainMenuBtn = document.getElementById('bmReaderMainMenu');
          if (mainMenuBtn) mainMenuBtn.addEventListener('click', function() {
            toggleMainMenu(null, function(name) {
                var readerBg = document.querySelector('.bm-reader-bg');
                if (readerBg && name !== 'bookmark') {
                    readerBg.style.display = 'none';
                }
            });
          });
          }
        bindHeaderBtns();
        bindPaneNavBtns();
        if(options?.edit) enterEditMode("left",options.line);

        // Pointer-based split and list resizing.
        function bindDividerDrag(node,move){node.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();node.setPointerCapture(e.pointerId);node.classList.add('dragging');});node.addEventListener('pointermove',e=>{if(node.hasPointerCapture(e.pointerId))move(e);});for(const event of ['pointerup','pointercancel','lostpointercapture'])node.addEventListener(event,()=>{node.classList.remove('dragging');refreshReaderLayout();});}
        const resizer12=reader.querySelector('#bmReaderResizer');
        bindDividerDrag(resizer12,e=>{const r=resizer12.parentElement.getBoundingClientRect();const v=direction12==='vertical'?(e.clientY-r.top)/r.height:(e.clientX-r.left)/r.width;ratios12[direction12]=Math.max(.2,Math.min(.8,v));save12('bmCompareRatios12',ratios12);reader.style.setProperty('--compare-ratio12',ratios12[direction12]*100+'%');refreshReaderLayout();});
        const list12=reader.querySelector('#bmReaderList');const grip12=document.createElement('div');grip12.className='bm-list-grip12';grip12.setAttribute('role','separator');grip12.setAttribute('aria-orientation','vertical');list12.after(grip12);
        function setReaderListWidth(w){w=Math.max(180,Math.min(450,reader.clientWidth*.45,w));reader.style.setProperty('--list-width12',w+'px');save12('bmListWidth12',w);refreshReaderLayout();}
        // Measure the actual occupied width, including the grip and transition frames.
        const main16=reader.querySelector('.bm-reader-main');
        const body16=reader.querySelector('.bm-reader-body');
        function syncReaderMenuWidth(){
          const width=Math.max(0,main16.getBoundingClientRect().left-body16.getBoundingClientRect().left);
          reader.style.setProperty('--bm-menu-width',width+'px');centerCompare14();
        }
        const menuObserver16=new ResizeObserver(syncReaderMenuWidth);
        [list12,grip12,main16,body16].forEach(el=>menuObserver16.observe(el));
        syncReaderMenuWidth();
        setReaderListWidth(pref12('bmListWidth12',250));bindDividerDrag(grip12,e=>setReaderListWidth(e.clientX-list12.getBoundingClientRect().left));grip12.ondblclick=()=>setReaderListWidth(250);
        // ── Search in list ───────────────────────────────────────────────
        {
          const input=document.getElementById('bmReaderSearch'), host=input.parentElement;
          const field=document.createElement('div');field.className='bm-quick-field bm-reader-search104';
          const tags=document.createElement('div');tags.className='bm-quick-tags';
          const button=(label,html,cls)=>{const b=document.createElement('button');b.type='button';b.className=cls;b.dataset.tooltip=label;b.setAttribute('aria-label',label);b.innerHTML=html;return b;};
          const aa=button('區分大小寫','Aa','bm-case-toggle'), logic=button('全部符合','<span class="bm-logic-words"><span>and</span><span>or</span></span>','bm-quick-logic'), submit=button('新增搜尋關鍵字',ICO_SEARCH,'bm-note-submit64');
          const clear=button('清除搜尋',resolveIcon('cancel'),'bm-reader-clear106'); clear.onclick=()=>{listTerms104.length=0;input.value='';refresh();input.focus();}; const syncClear=()=>{clear.style.visibility=(input.value||listTerms104.length)?'visible':'hidden';}; host.replaceChildren(field);tags.append(input);field.append(aa,tags,clear,logic,submit);
          function refresh(){tags.querySelectorAll('.bm-quick-tag').forEach(b=>b.remove());listTerms104.forEach((t,i)=>{const b=button('移除搜尋關鍵字','','bm-quick-tag bmsc-stag-c'+(i<10?i:'x'));b.textContent=t+' ×';b.onclick=()=>{listTerms104.splice(i,1);refresh();};tags.insertBefore(b,input);});aa.setAttribute('aria-pressed',String(listCase104));logic.dataset.logic=listLogic104.toLowerCase();logic.dataset.tooltip=listLogic104==='AND'?'全部符合':'任一符合';logic.setAttribute('aria-label',logic.dataset.tooltip);aa.dataset.tooltip=listCase104?'區分大小寫':'忽略大小寫';aa.setAttribute('aria-label',aa.dataset.tooltip);input.placeholder=listTerms104.length?'':'搜尋筆記…';syncClear();buildListItems(input.value);}
          function commit(){const t=input.value.trim();if(t&&!listTerms104.includes(t))listTerms104.push(t);input.value='';refresh();input.focus();}
          input.addEventListener('input',()=>{syncClear();buildListItems(input.value);});input.addEventListener('keydown',e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Enter'){e.preventDefault();e.stopPropagation();commit();}else if(e.key==='Backspace'&&!input.value&&listTerms104.length){e.preventDefault();listTerms104.pop();refresh();}});
          aa.onclick=()=>{listCase104=!listCase104;refresh();};logic.onclick=()=>{listLogic104=listLogic104==='AND'?'OR':'AND';refresh();};submit.onclick=commit;refresh();
        }

        // ── Keyboard shortcuts ───────────────────────────────────────────
        function keyHandler(e) {
          if (window.viewMode !== 'bookmark' || !reader.getClientRects().length) return;
          if (cmdBg.style.display !== 'none') return;
          // Ctrl+S: save only the focused editing pane, using its existing save action.
          if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's' && !e.isComposing && e.keyCode !== 229) {
            const session = edits17[readerRightFavId ? activePaneId : 'left'];
            if (!session) return;
            e.preventDefault();
            if (!e.repeat) session.save();
            return;
          }
          // Ctrl+F: open find bar
          if ((e.ctrlKey || e.metaKey) && e.key === 'f') { e.preventDefault(); openFindBar(); return; }
          var tag = document.activeElement && document.activeElement.tagName;
          var inInput = tag === 'INPUT' || tag === 'TEXTAREA' || (document.activeElement && document.activeElement.isContentEditable);
          if(e.key==='Escape'){const f=readerRightFavId&&activePaneId==='right'?findR:findL;if(f.isOpen()){e.preventDefault();f.close();return;}}
          if (isEditing) {
            if (e.key === 'Escape') {
              e.preventDefault();
              edits17[activePaneId]?.cancel();
            }
            return;
          }

          // Shift+; → command palette
          if (!inInput && !e.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey &&
              (e.key === ':' || (e.shiftKey && e.code === 'Semicolon'))) {
            e.preventDefault();
            openCmd();
            return;
          }

          if (inInput) return;

          if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); navNote(1); return; }
          if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); navNote(-1); return; }
          if (e.key === 'Escape') {
            if (readerRightFavId) {
              // split: close active pane
              if (activePaneId === 'right') {
                closeRightPane();
              } else {
                var rightFav = readerNotes.find(function(f){ return f.id === readerRightFavId; }) ||
                               bmData.favorites.find(function(f){ return f.id === readerRightFavId; });
                if (rightFav) loadNote(rightFav);
                closeRightPane();
              }
            } else {
              doClose();
            }
            return;
          }
        }
        document.addEventListener('keydown', keyHandler);

        // ── Window resize: re-proportion split panes ─────────────────────
        var splitRatio = 0.5; // track left-pane fraction after manual drag
        function onWindowResize() {
          positionSwapBtn();
          if (findL.isOpen()) findL.reposition();
          if (findR.isOpen()) findR.reposition();
          refreshReaderLayout();
        }
        window.addEventListener('resize', onWindowResize);

        reader.addEventListener('bm-notion-open',e=>{const f=bmData.favorites.find(x=>x.id===e.detail);if(f){if(e.target.closest('#bmReaderRightInner')&&readerRightFavId)loadRightNote(f);else loadNote(f);}});
        // ── Inline note links (existing logic) ──────────────────────────
        innerEl.addEventListener('click', function(e) {
          var a = e.target.closest('a');
          if (!a) return;
          var href = a.getAttribute('href') || '';
          var match = null;
          if (href.indexOf('#bm:') === 0) {
            var bmId = href.substring(4);
            match = bmData.favorites.find(function(f) { return f.id === bmId && f.content; });
          }
          if (!match) {
            match = bmData.favorites.find(function(f) {
              return f.content && f.url && href.indexOf(f.url) !== -1;
            });
          }
          if (!match && href.indexOf('notion.so') !== -1) {
            match = bmData.favorites.find(function(f) {
              if (!f.content || !f.url) return false;
              var hrefId = href.replace(/.*[-/]([a-f0-9]{32}).*/, '$1');
              var favId2 = f.url.replace(/.*[-/]([a-f0-9]{32}).*/, '$1');
              return hrefId.length === 32 && hrefId === favId2;
            });
          }
          if (match) {
            e.preventDefault();
            loadNote(match);
          }
        });

        if(restoredReaderState){
          const st=restoredReaderState;
          const left=st.left||{editing:st.editing,draft:st.draft,mode:st.editMode||st.mode,readMode:st.mode,ratio:st.ratio,sourceScroll:st.sourceScroll,previewScroll:st.previewScroll};
          const right=st.right;
          const rightFav=right&&bmData.favorites.find(f=>f.id===right.id);
          if(['horizontal','vertical'].includes(st.direction))direction12=st.direction;
          if(st.ratios)Object.assign(ratios12,st.ratios);
          const active=rightFav&&st.active==='right'?'right':'left';
          const ri=reader.querySelector('#bmReaderRightInner');
          const prepare=(el,p)=>{if(p?.readMode)el.dataset.compareMode82=p.readMode;if(p?.ratio)el.dataset.ratio12=p.ratio;};
          prepare(innerEl,left);prepare(ri,right);
          if(rightFav)openRightPane(rightFav,true);
          if(st.list)toggleList();
          const restore=(side,el,p)=>{
            if(!p)return;
            if(p.editing){enterEditMode(side,undefined,p,active===side);return;}
            const w=el.querySelector('.bm-work82');if(!w)return;
            requestAnimationFrame(()=>{w.querySelector('.bm-reader-editor')?.scrollTo(p.sourceX||0,p.sourceScroll||0);w.querySelector('.bm-preview82')?.scrollTo(p.previewX||0,p.previewScroll||0);});
          };
          restore('left',innerEl,left);
          if(rightFav)restore('right',ri,right);
          beforeEdit828=st.before||readingMode82;
          activePaneId=active;refreshHeader();positionSwapBtn();refreshListHighlight();refreshReaderLayout();
          restoredReaderState=null;isRestoringReaderState=false;
        }
        persistReaderState();const readerStateTimer=setInterval(()=>{if(reader.isConnected)persistReaderState();else clearInterval(readerStateTimer);},250);window.addEventListener('pagehide',persistReaderState);
      });
      });
    }

    // ── Delete confirmation modal ────────────────────────────────────
    var confirmWrapper = document.createElement('div');
    confirmWrapper.innerHTML = '<div id="bmConfirmBg"><div class="bm-confirm"><div class="bm-confirm-msg">確定要刪除這個書籤？</div><div class="bm-confirm-card" id="bmConfirmCard"></div><div class="bm-confirm-actions"><button class="bm-confirm-cancel" id="bmConfirmCancel">取消</button><button class="bm-confirm-delete" id="bmConfirmDelete">刪除</button></div></div></div>';
    document.body.appendChild(confirmWrapper.firstElementChild);

    var bmConfirmBg = document.getElementById('bmConfirmBg');
    var pendingDeleteId = null;
    var pendingDeleteDone = null;

    function showDeleteConfirm(favId, onDone) {
      pendingDeleteDone = typeof onDone === "function" ? onDone : null;
      pendingDeleteId = favId;
      var fav = bmData.favorites.find(function (f) { return f.id === favId; });
      var cardEl = document.getElementById('bmConfirmCard');
      if (!fav) { cardEl.innerHTML = ''; bmConfirmBg.classList.add('open'); return; }
      cardEl.innerHTML = `
		  <div class="bm-confirm-card-name">${AppUtils.escHtml(fav.title)}</div>
		  <div class="bm-confirm-card-url">${AppUtils.escHtml(fav.url)}</div>
		  <div class="bm-confirm-card-theme">主題: ${AppUtils.escHtml((fav.themeIds || []).map(getThemeName).join(', ') || '無')}</div>
		`;

      bmConfirmBg.classList.add('open');
    }

    var closeBmConfirm = function() { bmConfirmBg.classList.remove('open'); pendingDeleteId = null; pendingDeleteDone = null; };
    bindPopup(bmConfirmBg, closeBmConfirm);
    document.getElementById('bmConfirmCancel').addEventListener('click', closeBmConfirm);
    document.getElementById('bmConfirmDelete').addEventListener('click', function () {
      bmConfirmBg.classList.remove('open');
      if (!pendingDeleteId) return;
      window.plugins['bookmark-data'].remove(pendingDeleteId);
      pendingDeleteId = null;
      var done = pendingDeleteDone; pendingDeleteDone = null; if (done) done();
      showToast('書籤已刪除');
    });

    // ── Theme delete confirmation ────────────────────────────────────
    var themeConfirmWrapper = document.createElement('div');
    themeConfirmWrapper.innerHTML = '<div id="bmThemeConfirmBg"><div class="bm-confirm"><div class="bm-confirm-msg" id="bmThemeConfirmMsg">確定要刪除這個主題？</div><div class="bm-confirm-actions"><button class="bm-confirm-cancel" id="bmThemeConfirmCancel">取消</button><button class="bm-confirm-delete" id="bmThemeConfirmDelete">刪除</button></div></div></div>';
    document.body.appendChild(themeConfirmWrapper.firstElementChild);

    var bmThemeConfirmBg = document.getElementById('bmThemeConfirmBg');
    var pendingDeleteThemeId = null;

    function showThemeDeleteConfirm(themeId) {
      pendingDeleteThemeId = themeId;
      var theme = bmData.themes.find(function (t) { return t.id === themeId; });
      var count = bmData.favorites.filter(function (f) { return f.themeIds && f.themeIds.indexOf(themeId) !== -1; }).length;
      var msg = document.getElementById('bmThemeConfirmMsg');
      msg.textContent = '確定要刪除主題「' + (theme ? theme.name : '') + '」？';
      if (count > 0) {
        msg.textContent += ' 該主題下有 ' + count + ' 個書籤將移除此主題標記。';
      }
      bmThemeConfirmBg.classList.add('open');
    }

    var closeBmThemeConfirm = function() { bmThemeConfirmBg.classList.remove('open'); pendingDeleteThemeId = null; };
    bindPopup(bmThemeConfirmBg, closeBmThemeConfirm);
    document.getElementById('bmThemeConfirmCancel').addEventListener('click', closeBmThemeConfirm);
    document.getElementById('bmThemeConfirmDelete').addEventListener('click', function () {
      bmThemeConfirmBg.classList.remove('open');
      if (!pendingDeleteThemeId) return;
      bmData.themes = bmData.themes.filter(function (t) { return t.id !== pendingDeleteThemeId; });
      bmData.favorites.forEach(function (f) {
        if (f.themeIds) {
          var idx = f.themeIds.indexOf(pendingDeleteThemeId);
          if (idx !== -1) f.themeIds.splice(idx, 1);
        }
      });
      pendingDeleteThemeId = null;
      if (!['all','__recent','__favorite'].includes(currentThemeId) && !bmData.themes.find(function (t) { return t.id === currentThemeId; })) {
        currentThemeId = 'all';
        self.saveData(currentThemeId, 'bookmarkTheme');
      }
      saveBmData();
      renderBookmarks();
      showToast('主題已刪除');
    });

    // ── Link open confirmation ────────────────────────────────────
    var linkConfirmEl = document.createElement('div');
    linkConfirmEl.innerHTML = '<div id="bmLinkConfirmBg"><div class="bm-link-confirm"><div class="bm-confirm-msg">即將另開以下網址</div><div class="bm-link-confirm-url" id="bmLinkConfirmUrl"></div><div class="bm-confirm-actions"><button class="bm-confirm-cancel" id="bmLinkConfirmCancel">取消</button><button id="bmLinkConfirmOpen" style="flex:1;padding:10px;border-radius:8px;font-size:13px;cursor:pointer;border:none;background:var(--accent);color:#fff">開啟</button></div></div></div>';
    document.body.appendChild(linkConfirmEl.firstElementChild);
    var bmLinkConfirmBg = document.getElementById('bmLinkConfirmBg');
    var pendingLinkUrl = null;

    window.bmShowLinkConfirm = function(url) {
      pendingLinkUrl = url;
      document.getElementById('bmLinkConfirmUrl').textContent = url;
      bmLinkConfirmBg.classList.add('open');
    };
    var closeBmLinkConfirm = function() { bmLinkConfirmBg.classList.remove('open'); pendingLinkUrl = null; };
    bindPopup(bmLinkConfirmBg, closeBmLinkConfirm);
    document.getElementById('bmLinkConfirmCancel').addEventListener('click', closeBmLinkConfirm);
    document.getElementById('bmLinkConfirmOpen').addEventListener('click', function() {
      bmLinkConfirmBg.classList.remove('open');
      if (pendingLinkUrl) window.open(pendingLinkUrl, '_blank', 'noopener,noreferrer');
      pendingLinkUrl = null;
    });

    // ── Theme rename modal ───────────────────────────────────────────
    var renameWrapper = document.createElement('div');
    renameWrapper.innerHTML = '<div id="bmThemeRenameBg"><div class="bm-theme-modal"><div class="modal-header"><h2>重新命名主題</h2><button class="close-btn" id="bmRenameCloseBtn">✕</button></div><div class="bm-field"><label>主題名稱</label><input id="bmRenameInput" type="text" placeholder="輸入新名稱"></div><div class="bm-field"><label>Icon (emoji)</label><input id="bmRenameIconInput" type="text" placeholder="例如: 📁" readonly></div><button class="bm-btn-save" id="bmRenameSaveBtn">儲存</button></div></div>';
    document.body.appendChild(renameWrapper.firstElementChild);

    window.BmIcons.bindInput(document.getElementById('bmRenameIconInput'));
    var bmThemeRenameBg = document.getElementById('bmThemeRenameBg');
    var renamingThemeId = null;

    function openRenameTheme(themeId) {
      renamingThemeId = themeId;
      var theme = bmData.themes.find(function (t) { return t.id === themeId; });
      document.getElementById('bmRenameInput').value = theme ? theme.name : '';
      document.getElementById('bmRenameIconInput').value = theme ? (theme.icon || '') : '';
      window.BmIcons.refreshInput(document.getElementById('bmRenameIconInput'));bmThemeRenameBg.classList.add('open');
    }

    bindPopup(bmThemeRenameBg, function() { bmThemeRenameBg.classList.remove('open'); });
    document.getElementById('bmRenameSaveBtn').addEventListener('click', function () {
      if (!renamingThemeId) return;
      var newName = document.getElementById('bmRenameInput').value.trim();
      var newIcon = document.getElementById('bmRenameIconInput').value.trim();
      if (!newName) { showToast('請輸入主題名稱'); return; }
      var theme = bmData.themes.find(function (t) { return t.id === renamingThemeId; });
      if (theme) {
        theme.name = newName;
        theme.icon = newIcon;
      }
      bmThemeRenameBg.classList.remove('open');
      renamingThemeId = null;
      saveBmData();
      renderBookmarks();
      showToast('主題已更新');
    });

    var renderMarkdown;
    function prepareMarkdown(cb) {
      loadMarkdown().then(function(render) {
        renderMarkdown = render;
      }).then(cb, cb);
    }

    function isDarkMode() {
      var t = document.documentElement.getAttribute('data-theme');
      if (t === 'dark') return true;
      if (t === 'light') return false;
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }

    function loadHljs(cb) {
      loadHighlightWithLineNumbers().then(cb, cb);
    }

    function getMermaidConfig() {
      var s = getComputedStyle(document.documentElement);
      var get = function(v) { return s.getPropertyValue(v).trim(); };
      var dark = isDarkMode();
      return {
        startOnLoad: false,
        theme: 'base',
        themeVariables: {
          background:          get('--bg'),
          mainBkg:             get('--surface2'),
          nodeBorder:          get('--border'),
          clusterBkg:          get('--surface'),
          clusterBorder:       get('--border'),
          primaryColor:        get('--surface2'),
          primaryTextColor:    get('--text-dim'),
          primaryBorderColor:  get('--border'),
          secondaryColor:      get('--surface3'),
          secondaryTextColor:  get('--text-dim'),
          tertiaryColor:       get('--surface'),
          tertiaryTextColor:   get('--text-dim'),
          lineColor:           get('--accent'),
          edgeLabelBackground: get('--surface2'),
          titleColor:          get('--text'),
          textColor:           get('--text-dim'),
          labelColor:          get('--text-dim'),
          fontFamily:          'Consolas,"Microsoft JhengHei",monospace',
          fontSize:            '14px',
          actorBkg:            get('--surface2'),
          actorBorder:         get('--accent'),
          actorTextColor:      get('--text-dim'),
          actorLineColor:      get('--border'),
          signalColor:         get('--accent'),
          signalTextColor:     get('--text-dim'),
          activationBkgColor:  get('--surface3'),
          activationBorderColor: get('--accent'),
          labelBoxBkgColor:    get('--surface2'),
          labelBoxBorderColor: get('--border'),
          labelTextColor:      get('--text-dim'),
          loopTextColor:       get('--text-dim'),
          noteBkgColor:        dark ? '#3a3010' : '#fffbe6',
          noteTextColor:       dark ? '#fff143' : '#5a4a00',
          noteBorderColor:     get('--accent3'),
          fillType0: get('--surface2'), fillType1: get('--surface3'),
          fillType2: get('--surface'),  fillType3: get('--surface2'),
          fillType4: get('--surface3'), fillType5: get('--surface'),
          fillType6: get('--surface2'), fillType7: get('--surface3'),
          pie1: get('--accent'),  pie2: get('--accent2'), pie3: get('--accent3'),
          pie4: get('--success'), pie5: get('--danger'),
          pie6: get('--accent'),  pie7: get('--accent2'),
          pie8: get('--accent3')
        }
      };
    }
    function collectMermaidJobs(container) {
      var mermaidJobs = [];
      container.querySelectorAll('pre code.language-mermaid').forEach(function(code) {
        var pre = code.parentElement;
        var source = code.textContent;
        var wrapper = document.createElement('div');
        wrapper.className = 'bm-mermaid-block';
        pre.parentNode.replaceChild(wrapper, pre);
        mermaidJobs.push({ wrapper: wrapper, source: source });
      });
      return mermaidJobs;
    }

    var _mermaidId = 0;
    async function renderMermaidJobs(jobs) {
      const mermaid = await library('mermaid').catch(() => null);
      if (mermaid) mermaid.initialize({ ...getMermaidConfig(), securityLevel: 'strict' });
      await Promise.all(jobs.map(async ({ wrapper, source }) => {
        if (mermaid) {
          try {
            const result = await mermaid.render('bm-mermaid-' + (++_mermaidId), source);
            wrapper.innerHTML = result.svg;
            return;
          } catch (_) {}
        }
        const pre = document.createElement('pre');
        const code = document.createElement('code');
        code.textContent = source;
        pre.append(code);
        wrapper.replaceChildren(pre);
      }));
    }

    async function buildBookmarkHtml(fav) {
      const title = AppUtils.escHtml(fav.title || '未命名書籤');
      const container = document.createElement('div');
      if (fav.type==='note' || (fav.type!=='url' && (fav.content || !fav.url))) {
        const content = fav.content || '';
        const lang = !fav.codeLang || fav.codeLang === 'auto'
          ? detectLangFromTitle(fav.title) || detectLangFromContent(content)
          : fav.codeLang;
        if (lang === 'markdown' || lang === 'auto') {
          const render = await loadMarkdown();
          const notionId = fav.notionId || extractNotionId(String(fav.url || ''));
          container.append(render(replaceNotionLinks(content, notionId, false), {
            headingId: slugify, allowMedia: true
          }));
          const jobs = collectMermaidJobs(container);
          if (jobs.length) await renderMermaidJobs(jobs);
        } else {
          const code = document.createElement('code');
          code.textContent = content;
          code.className = 'language-' + lang;
          const pre = document.createElement('pre');
          pre.append(code);
          container.append(pre);
        }
      } else {
        const url = String(fav.url).trim();
        const line = document.createElement('p');
        if (/^https?:\/\//i.test(url)) {
          const link = document.createElement('a');
          link.href = url;
          link.textContent = url;
          line.append(link);
        } else {
          line.textContent = url;
        }
        container.append(line);
      }

      return `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: https: http:; media-src data: https: http:; base-uri 'none'; form-action 'none'">
<title>${title}</title>
<style>
:root { color-scheme: light dark; font-family: system-ui, sans-serif; }
body { max-width: 54rem; margin: 0 auto; padding: clamp(1rem, 5vw, 3rem); line-height: 1.65; overflow-wrap: anywhere; }
pre { overflow: auto; padding: 1rem; background: color-mix(in srgb, CanvasText 7%, Canvas); border-radius: .5rem; }
img, video, svg { max-width: 100%; height: auto; }
table { border-collapse: collapse; display: block; overflow: auto; }
td, th { border: 1px solid GrayText; padding: .4rem .65rem; }
blockquote { margin-inline-start: 0; padding-inline-start: 1rem; border-inline-start: .25rem solid GrayText; }
</style></head><body><main><h1>${title}</h1>${container.innerHTML}</main></body></html>`;
    }

    self.exportHtml = async function(favorites, signal) {
      if (!favorites.length) return;
      const entries = Object.create(null);
      const multiple = favorites.length > 1;
      const encoder = new TextEncoder();
      let fileName;
      for (const [index, fav] of favorites.entries()) {
        if (signal?.aborted) return;
        const stem = String(fav.title || '').replace(/[\x00-\x1f/\\:*?"<>|]/g, '_')
          .trim().slice(0, 90).replace(/^[.]+|[. ]+$/g, '') || '書籤';
        const safeStem = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem) ? '_' + stem : stem;
        fileName = (multiple ? (index + 1) + '_' : '') + safeStem + '.html';
        entries[fileName] = encoder.encode(await buildBookmarkHtml(fav));
      }
      let blob;
      if (multiple) {
        const fflate = await library('fflate');
        blob = new Blob([fflate.zipSync(entries)], { type: 'application/zip' });
        fileName = '書籤_HTML.zip';
      } else {
        blob = new Blob([entries[fileName]], { type: 'text/html;charset=utf-8' });
      }
      if (signal?.aborted) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = fileName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    };

    function getCmMode(codeLang) {
      var map = {
        javascript: 'javascript',
        typescript: {name:'javascript', typescript:true},
        json: {name:'javascript', json:true},
        css: 'css',
        csharp: 'text/x-csharp',
        bash: 'shell',
        python: 'python',
        markdown: 'markdown',
        html: 'htmlmixed',
        sql: 'sql',
        xml: 'xml',
        yaml: 'yaml',
        ini: 'properties'
      };
      return map[codeLang] || null;
    }

    // ── Add theme modal ──────────────────────────────────────────────
    var themeWrapper = document.createElement('div');
    themeWrapper.innerHTML = `
      <div id="bmThemeModalBg">
        <div class="bm-theme-modal">
          <div class="modal-header">
          <h2>` + resolveIcon('add') + `新增主題</h2><button class="close-btn" id="bmThemeCloseBtn">✕</button>
          </div>
          <div class="bm-field">
            <label>主題名稱</label>
            <input id="bmThemeNameInput" type="text" placeholder="例如: 工作、學習">
          </div>
          <div class="bm-field"><label>分類圖示</label><input id="bmThemeIconInput" value="📌" readonly></div><button class="bm-btn-save" id="bmThemeSaveBtn">新增</button>
        </div>
      </div>
    `;
    document.body.appendChild(themeWrapper.firstElementChild);

    window.BmIcons.bindInput(document.getElementById('bmThemeIconInput'));
    var bmThemeModalBg = document.getElementById('bmThemeModalBg');

    function openAddTheme() {
      document.getElementById('bmThemeNameInput').value = ''; document.getElementById('bmThemeIconInput').value='📌';
      window.BmIcons.refreshInput(document.getElementById('bmThemeIconInput'));bmThemeModalBg.classList.add('open');
    }

    document.getElementById('bmThemeCloseBtn').addEventListener('click', function () {
      bmThemeModalBg.classList.remove('open');
    });
    bmThemeModalBg.addEventListener('click', function (e) {
      if (e.target === bmThemeModalBg) bmThemeModalBg.classList.remove('open');
    });
    document.getElementById('bmThemeSaveBtn').addEventListener('click', function () {
      var name = document.getElementById('bmThemeNameInput').value.trim();
      if (!name) { showToast('請輸入主題名稱'); return; }
      bmData.themes.push({
        id: 'theme_' + Date.now(),
        name: name,
        icon: document.getElementById('bmThemeIconInput').value.trim() || '📌'
      });
      saveBmData();
      bmThemeModalBg.classList.remove('open');
      renderBookmarks();
      showToast('主題已新增');
    });

    /* Sort/Export/Import code moved to bookmark-sort.js, bookmark-export.js, bookmark-import.js */
	registerPlugin('bookmark-search-menu', {
		mode: 'bookmark',
		label: '搜尋',
		order: 5,
		icon: 'search',
		hideToolbar: false,
		children: [
			{
				label: '書籤詳細搜尋',
				icon: resolveIcon('seachbookmark'),
				open: function() {
					window.plugins['bookmark-search']?.open?.();
				}
			},
			{
				label: '內文詳細搜尋',
				icon: resolveIcon('searchcontent'),
				open: function() {
					window.plugins['bookmark-searchcontent']?.open?.();
				}
			}
		]
	});
	
    // ── Expose globals for sub-plugins ────────────────────────────
    window.renderBookmarks = renderBookmarks;
    window.bmGetData = function() { return bmData; };
    window.bmSaveData = saveBmData;
    window.bmSetSort = setSort;
    window.bmLoadData = loadBmData;

    window.bmGetVisibleFavorites = getVisibleFavorites;
    window.bmGetCurrentThemeId = function() { return currentThemeId; };
    window.bmSetCurrentThemeId = function(id) { currentThemeId = id; self.saveData(id, 'bookmarkTheme'); };
    window.bmOpenReader = openReader;
    window.addEventListener('site-data-ready',async()=>{
      try{
        if(window.viewMode!=='bookmark')return;
        const scope=readerStateScope();
        const saved=await accessReaderState(scope,'get');
        const legacy=sessionStorage.getItem('bm-reader828');
        const st=saved?(saved.encrypted?await AccountStorage.readViewerText(saved.value):saved.value):JSON.parse(legacy||'null');
        if(readerStateScope()!==scope||window.viewMode!=='bookmark'||document.querySelector('.bm-reader-bg'))return;
        if(!st)return;
        const f=bmData.favorites.find(x=>x.id===st.id);
        if(!f){await queueReaderState(scope,null);sessionStorage.removeItem('bm-reader828');return;}
        if(!saved&&legacy)await queueReaderState(scope,st);
        if(legacy)sessionStorage.removeItem('bm-reader828');
        if(readerStateScope()!==scope||window.viewMode!=='bookmark'||document.querySelector('.bm-reader-bg'))return;
        const notes=(st.ids||[]).map(id=>bmData.favorites.find(x=>x.id===id)).filter(Boolean);
        openReader(f.title,f.content,f.notionId,f.codeLang,f.id,notes.length?notes:undefined,{restore828:st});
      }catch(e){console.warn('Bookmark restore',e);}
    },{once:true});
    window.bmBookmarkType = bookmarkType;
    window.bmGetThemeName = getThemeName;
    window.bmReplaceNotionLinks = replaceNotionLinks;
    window.bmExtractNotionId = extractNotionId;
    window.bmRenderContent = function(container, content, onDone) {
      prepareMarkdown(function() {
        loadHljs(function() {
          renderAndHighlight(container, content, 'auto');
          if (typeof onDone === 'function') onDone();
        });
      });
    };
  }
});
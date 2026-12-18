/* Two-step add/edit wizard; shares bookmark-data and original data format. */
registerPlugin('bookmark-editor', {
  mode: 'bookmark', hideToolbar: true,
  load() {
    if (this.root) return;
    const el = document.createElement('dialog');
    el.id = 'bmEditModalBg';
    el.className = 'app-dialog';
    el.innerHTML = `<div class="bm-edit-modal app-dialog-panel-medium" aria-labelledby="bmEditTitle">
      <header class="app-modal-header">
        <span class="app-modal-header-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4.5A2.5 2.5 0 0 1 8.5 2h7A2.5 2.5 0 0 1 18 4.5V22l-6-4-6 4V4.5Z"/><path d="M9 9h6M12 6v6"/></svg></span>
        <div class="app-modal-header-info">
          <h2 class="app-modal-header-title" id="bmEditTitle">新增書籤</h2>
          <div class="app-modal-header-subtitle" id="bmEditHeaderSubtitle">選擇主題並建立書籤</div>
        </div>
        <button type="button" class="app-modal-header-close" id="bmEditCloseBtn" aria-label="關閉">✕</button>
      </header>
      <div class="bm-wizard-body app-dialog-body" id="bmWizardBody">
        <button type="button" id="bmWizardSummary" class="bm-wizard-summary" hidden></button><div class="bm-progress22"><span id="bmProgress1"><b>1</b> 基本設定</span><i></i><span id="bmProgress2"><b>2</b> 內容設定</span></div><section id="bmWizardStep1" class="bm-wizard-cols"><div class="bm-basic22"><div class="bm-type-row23"><label>書籤類型</label><div class="bm-type-toggle"><button type="button" id="bmTypeUrl">${resolveIcon('link')}<strong>網址</strong></button><button type="button" id="bmTypeNote">${resolveIcon('book')}<strong>筆記</strong></button></div></div><div class="bm-field"><label for="bmEditTitleInput">標題</label><input id="bmEditTitleInput" placeholder="輸入書籤標題"></div></div>
          <div class="bm-wizard-panel"><div class="bm-wizard-label">選擇主題 <small>可多選</small></div><div class="bm-theme-summary37"><div id="bmThemeSelected" aria-live="polite"></div><button type="button" id="bmThemeSettings" aria-label="選擇主題" aria-expanded="false" aria-haspopup="dialog">⚙</button></div><div id="bmThemePicker" class="bm-icon-picker bm-theme-picker37" role="dialog" aria-label="選擇主題" hidden><div class="bm-theme-stage39"><section id="bmThemeSelectPage" class="bm-theme-page39"><header><strong>選擇主題</strong><small id="bmThemeCount"></small><button type="button" id="bmThemeClose" aria-label="關閉">✕</button></header><div class="bm-theme-tools"><input id="bmThemeQuery" placeholder="搜尋主題" aria-label="搜尋主題"><div id="bmThemeCols" class="bm-theme-cols"><button type="button" data-cols="1" data-tooltip="單欄配置" aria-label="單欄配置"><svg viewBox="0 0 24 24" width="18" height="18"><rect x="3.0" y="4" width="15.0" height="4" rx="1" fill="currentColor"/><rect x="3.0" y="10" width="15.0" height="4" rx="1" fill="currentColor"/><rect x="3.0" y="16" width="15.0" height="4" rx="1" fill="currentColor"/></svg></button><button type="button" data-cols="2" data-tooltip="雙欄配置" aria-label="雙欄配置"><svg viewBox="0 0 24 24" width="18" height="18"><rect x="3.0" y="4" width="7.5" height="4" rx="1" fill="currentColor"/><rect x="12.0" y="4" width="7.5" height="4" rx="1" fill="currentColor"/><rect x="3.0" y="10" width="7.5" height="4" rx="1" fill="currentColor"/><rect x="12.0" y="10" width="7.5" height="4" rx="1" fill="currentColor"/><rect x="3.0" y="16" width="7.5" height="4" rx="1" fill="currentColor"/><rect x="12.0" y="16" width="7.5" height="4" rx="1" fill="currentColor"/></svg></button><button type="button" data-cols="3" data-tooltip="三欄配置" aria-label="三欄配置"><svg viewBox="0 0 24 24" width="18" height="18"><rect x="3.0" y="4" width="5.0" height="4" rx="1" fill="currentColor"/><rect x="9.0" y="4" width="5.0" height="4" rx="1" fill="currentColor"/><rect x="15.0" y="4" width="5.0" height="4" rx="1" fill="currentColor"/><rect x="3.0" y="10" width="5.0" height="4" rx="1" fill="currentColor"/><rect x="9.0" y="10" width="5.0" height="4" rx="1" fill="currentColor"/><rect x="15.0" y="10" width="5.0" height="4" rx="1" fill="currentColor"/><rect x="3.0" y="16" width="5.0" height="4" rx="1" fill="currentColor"/><rect x="9.0" y="16" width="5.0" height="4" rx="1" fill="currentColor"/><rect x="15.0" y="16" width="5.0" height="4" rx="1" fill="currentColor"/></svg></button></div></div><div id="bmEditThemeList" class="bm-theme-checklist"></div><div id="bmThemeWarning" class="bm-theme-warning" role="status" aria-live="polite" hidden>⚠ 尚未選擇主題。請至少勾選一個主題，或在下方建立新主題。</div>
            <button type="button" id="bmThemeCreateOpen">＋ 建立新主題</button></section><section id="bmThemeCreatePage" class="bm-theme-page39" inert><header><strong>建立新主題</strong></header><label for="bmNewThemeName">主題名稱</label><input id="bmNewThemeName" placeholder="輸入新主題名稱"><small>建立後自動勾選；儲存書籤時才會寫入。</small><div class="bm-theme-create-actions39"><button type="button" id="bmThemeCreateCancel">取消</button><button type="button" id="bmNewThemeBtn">建立</button></div></section></div></div></div>
          <div class="bm-type-demo23"><div class="bm-type-demo-track23"><div><img src="image/illustration/bookmark/type-url.svg" alt="網頁轉為書籤卡片"><strong>收藏網站，保留網頁快照</strong><small>輸入網址，可擷取網頁畫面，日後開啟原始網站。</small></div><div><img src="image/illustration/bookmark/type-note.svg" alt="筆記編輯器轉為書籤卡片"><strong>收藏內容，建立自己的筆記</strong><small>貼上文字、Markdown 或 HTML，可自動產生筆記快照。</small></div></div></div>
        </section>
        <section id="bmWizardStep2" hidden>
          <div class="bm-field" id="bmUrlField"><label for="bmEditUrl">網址 <small>URL</small></label><div class="bm-url-row"><input id="bmEditUrl" placeholder="https://example.com"><button type="button" id="bmOpenUrl" data-tooltip="開啟網頁">${resolveIcon('link')}</button><button type="button" id="bmCapture" data-tooltip="擷取網頁畫面">${resolveIcon('bmCamera')}</button></div>
          <div class="bm-wizard-label">網頁快照 <small>（選填）</small></div><div id="bmPasteArea" class="bm-paste-area" role="button" tabindex="0"></div><input id="bmThumbFile" type="file" accept="image/*" hidden></div>
          <div id="bmNoteField"><div class="bm-format22"><label>筆記格式</label><div id="bmFormatGrid" class="bm-format-grid41" role="group" aria-label="筆記格式"></div></div><div class="bm-snapshot-row42"><label class="bm-auto22"><span class="bm-auto-label25">自動產生快照</span><input id="bmAutoSnapshot" type="checkbox" role="switch"><span></span></label><button type="button" id="bmNotePreview42" hidden aria-label="預覽快照" data-tooltip="預覽快照">${resolveIcon('bookmarkPreview')}<span>預覽快照</span></button></div><small class="bm-snapshot-hint42">每次儲存筆記內容時，自動產生或更新快照。</small><div class="bm-note-guide42"><img src="image/illustration/bookmark/type-note.svg" alt="筆記編輯與預覽"><div><strong>自由撰寫，即時預覽</strong><small>建立後可在筆記編輯器撰寫或貼入內容。</small></div></div></div>
        </section>
      </div><footer class="app-dialog-footer"><button type="button" class="btn-reset" id="bmWizardBack">取消</button><button type="button" class="btn-reset" id="bmWizardCancel" hidden>取消</button><button type="button" class="btn-reset" id="bmWizardSave" hidden>儲存</button><button type="button" class="btn-confirm" id="bmWizardNext">下一步 →</button></footer>
    </div>`;
    document.body.appendChild(el);
    this.root = el;
    this.$ = id => el.querySelector('#' + id);
    this.step = 1; this.pendingThemes = []; this.thumbnail = null; this.thumbnailDark=null; this.id = null; this.type = 'note'; this.dirty = false;
    this.$('bmEditCloseBtn').onclick = () => this.close();
    el.addEventListener('click', e => { if (e.target === el) this.close(); });
    el.addEventListener('cancel', e => { e.preventDefault(); if (!this.$('bmThemePicker').hidden) { if(this.$('bmThemePicker').classList.contains('creating39')) this.showThemeCreate(false); else this.toggleThemePicker(false); } else this.close(); });
    el.addEventListener('input', () => { this.dirty = true; });
    el.addEventListener('change', () => { this.dirty = true; });
    this.$('bmWizardBack').onclick = () => this.step===2?this.showStep(1):this.close();
    this.$('bmWizardSummary').onclick = () => this.showStep(1);
    this.$('bmThemeQuery').oninput = () => this.filterThemes();
    this.$('bmThemeCols').onclick = e => { const b=e.target.closest('[data-cols]'); if(b)this.setColumns(Number(b.dataset.cols)); };
    this.setColumns(Number(localStorage.getItem('bm-editor-theme-cols-v37'))||3);
    this.$('bmThemeSettings').parentElement.onclick=()=>this.toggleThemePicker(this.$('bmThemePicker').hidden);
    this.$('bmThemeCreateOpen').onclick=()=>this.showThemeCreate(true);
    this.$('bmThemeCreateCancel').onclick=()=>this.showThemeCreate(false);
    this.$('bmThemeClose').onclick=()=>this.toggleThemePicker(false);
    el.addEventListener('pointerdown',e=>{if(!this.$('bmThemePicker').hidden&&!this.$('bmThemePicker').contains(e.target)&&!this.$('bmThemeSettings').parentElement.contains(e.target)&&!e.target.closest('.bm-icon-picker'))this.toggleThemePicker(false,false);},true);
    el.addEventListener('close',()=>this.toggleThemePicker(false,false));
    window.addEventListener('resize',()=>this.placeThemePicker());
    this.$('bmWizardBody').addEventListener('scroll',()=>this.placeThemePicker());
    this.$('bmWizardNext').onclick = () => { if (this.step === 1) { if (!this.updateThemeWarning(false)) return; this.showStep(2); } else this.save(this.type==='note'); };
    this.$('bmWizardSave').onclick=()=>this.save(false);this.$('bmWizardCancel').onclick=()=>this.close();
    this.$('bmTypeUrl').onclick = () => this.setType('url');
    this.$('bmTypeNote').onclick = () => this.setType('note');
    this.$('bmNewThemeBtn').onclick = () => this.addTheme();
    this.$('bmEditThemeList').addEventListener('change', () => this.updateThemeWarning(false));
    this.$('bmNewThemeName').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); this.addTheme(); } });
    this.$('bmPasteArea').onclick = () => this.$('bmThumbFile').click();
    this.$('bmPasteArea').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.$('bmThumbFile').click(); } };
    this.$('bmCapture').onclick=()=>this.guideCapture();
    this.$('bmOpenUrl').onclick=()=>{const u=this.validUrl();if(u)window.open(u,'_blank','noopener,noreferrer');};
    this.$('bmEditUrl').oninput=()=>this.updateUrl();
    this.$('bmAutoSnapshot').onchange=()=>this.refreshNoteShot();
    this.$('bmNotePreview42').onclick=()=>{if(this.originalType==='note'&&(this.thumbnail||this.thumbnailDark))window.bmShowThumbnail?.({id:this.id,type:'note',title:this.$('bmEditTitleInput').value,codeLang:this.originalLang,themeIds:this.checkedThemes(),thumbnail:this.thumbnail,thumbnailDark:this.thumbnailDark});};
    this.$('bmPasteArea').ondragover=e=>e.preventDefault();
    this.$('bmPasteArea').ondrop=e=>{e.preventDefault();this.readFile(e.dataTransfer.files[0]);};
    this.$('bmThumbFile').onchange = e => { this.readFile(e.target.files[0]); e.target.value = ''; };
    this.$('bmPasteArea').addEventListener('paste', e => this.handlePaste(e));
    el.addEventListener('paste', e => { if (this.step === 2 && this.type==='url') this.handlePaste(e); });

  },
  toast(msg) { if (typeof showToast === 'function') showToast(msg); else alert(msg); },
  showStep(n) {
    this.toggleThemePicker(false,false);
    const previous = this.step;
    this.step = n;
    this.renderWizardHeader();
    this.$('bmWizardStep1').hidden = n !== 1;
    this.$('bmWizardStep2').hidden = n !== 2;
    this.$('bmWizardSummary').hidden = true;
    this.$('bmProgress1').querySelector('b').textContent=n===2?'✓':'1';
    if(n===2) this.renderSummary();
    this.$('bmWizardBody').scrollTop = 0;
    this.$('bmWizardBack').textContent = n===2?'上一步':'取消';
    this.$('bmWizardNext').textContent = n === 1 ? '下一步 →' : (this.type==='note'?'編輯':'儲存');
    this.$('bmWizardSave').hidden=!(n===2&&this.type==='note');this.$('bmWizardCancel').hidden=n!==2; if(n===2&&this.type==='note')this.refreshNoteShot();
    this.root.classList.toggle('bm-step-two', n === 2);
    this.updateThemeWarning(false);
    const page = this.$('bmWizardStep'+n);
    for (const id of ['bmWizardStep1','bmWizardStep2']) this.$(id).getAnimations().forEach(a=>a.cancel());
    if(previous!==n && this.root.open && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      page.animate([{transform:`translateX(${n>previous?'100%':'-100%'})`},{transform:'translateX(0)'}],{duration:200,easing:'ease-out'});
    }

  },
  setColumns(n) { n=[1,2,3].includes(n)?n:3; this.$('bmEditThemeList').style.setProperty('--theme-cols',n); this.$('bmThemeCols').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.cols)===n))); localStorage.setItem('bm-editor-theme-cols-v37',n); },
  placeThemePicker() {
    const p=this.$('bmThemePicker'); if(p.hidden)return;
    const r=this.$('bmThemeSettings').getBoundingClientRect(), w=p.offsetWidth,h=p.offsetHeight;
    p.style.left=Math.max(8,Math.min(innerWidth-w-8,r.right-w))+'px';
    p.style.top=Math.max(8,Math.min(innerHeight-h-8,r.bottom+6+h>innerHeight?r.top-h-6:r.bottom+6))+'px';
  },
  toggleThemePicker(open,focus=true) {
    const p=this.$('bmThemePicker'), b=this.$('bmThemeSettings'); if(!p||!b)return;
    if(open){p.hidden=false;this.placeThemePicker();if(focus)this.$('bmThemeQuery').focus();}
    else if(!p.hidden){p.hidden=true;this.showThemeCreate(false,false);if(focus)b.focus();}
    b.setAttribute('aria-expanded',String(open));
  },
  showThemeCreate(open,focus=true) {
    const p=this.$('bmThemePicker');
    p.classList.toggle('creating39',open);
    this.$('bmThemeSelectPage').inert=open;
    this.$('bmThemeCreatePage').inert=!open;
    if(!open)this.$('bmNewThemeName').value='';
    if(focus)(open?this.$('bmNewThemeName'):this.$('bmThemeCreateOpen')).focus({preventScroll:true});
  },
  renderThemeSelection() {
    const ids=this.checkedThemes(), box=this.$('bmThemeSelected');box.replaceChildren();
    for(const t of [...window.plugins['bookmark-data'].get().themes,...this.pendingThemes].filter(t=>ids.includes(t.id))){
      const chip=document.createElement('span');chip.className='bm-summary-chip';chip.innerHTML=window.BmIcons.html(t.icon);chip.append(document.createTextNode(t.name));
      const remove=document.createElement('button');remove.type='button';remove.className='bm-theme-remove39';remove.textContent='×';remove.setAttribute('aria-label','移除 '+t.name);remove.onclick=e=>{e.stopPropagation();const cb=[...this.$('bmEditThemeList').querySelectorAll('input')].find(c=>c.value===t.id);if(cb)cb.checked=false;this.dirty=true;this.updateThemeWarning(false);};chip.append(remove);box.append(chip);
    }
    if(!ids.length)box.textContent='尚未選擇主題';
    this.$('bmThemeCount').textContent=`已選擇 ${ids.length} 個`;
  },
  filterThemes() { const q=this.$('bmThemeQuery').value.trim().toLowerCase(); this.$('bmEditThemeList').querySelectorAll('.bm-theme-check-item').forEach(el=>el.hidden=!el.dataset.name.toLowerCase().includes(q)); },
  renderSummary() { const b=this.$('bmWizardSummary'); b.replaceChildren(); const names=document.createElement('span'); names.className='bm-summary-names'; const ids=this.checkedThemes(); const all=[...window.plugins['bookmark-data'].get().themes,...this.pendingThemes]; for(const t of all.filter(t=>ids.includes(t.id))){const chip=document.createElement('span');chip.className='bm-summary-chip';chip.innerHTML=window.BmIcons.html(t.icon);chip.append(document.createTextNode(t.name));names.append(chip);} b.append(names); if(this.thumbnail){const img=document.createElement('img');img.src=this.thumbnail;img.alt='自訂圖案';b.append(img);} const pencil=document.createElement('span');pencil.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="m15 5 4 4M4 20l4-1 12-12-4-4L4 15z"/></svg>';b.append(pencil);b.dataset.tooltip='修改主題與自訂圖案'; },
  renderWizardHeader() {
    const title = this.$('bmEditTitle');
    title.textContent = this.id ? '編輯書籤' : '新增書籤';
    if (this.step === 2) {
      const suffix = document.createElement('span');
      suffix.className = 'bm-header-type36';
      suffix.textContent = this.type === 'note' ? ' - 筆記' : ' - 網址';
      title.append(suffix);
    }
    this.$('bmEditHeaderSubtitle').textContent = this.step === 1 ? (this.id ? '修改書籤內容與所屬主題' : '選擇主題並建立書籤') : (this.type === 'note' ? '設定筆記格式與快照' : '輸入網址並設定網頁快照');
  },
  setType(type) {
    this.type = type;
    this.renderWizardHeader();
    this.$('bmTypeUrl').classList.toggle('active', type === 'url');
    this.$('bmTypeNote').classList.toggle('active', type === 'note');
    this.$('bmUrlField').hidden = type !== 'url';
    this.$('bmNoteField').hidden = type !== 'note';
    this.$('bmTypeUrl').setAttribute('aria-pressed',String(type==='url')); this.$('bmTypeNote').setAttribute('aria-pressed',String(type==='note')); this.root.classList.toggle('bm-note-type',type==='note'); if(this.step===2)this.$('bmWizardNext').textContent=this.id?'儲存變更':type==='note'?'建立並開啟筆記':'建立書籤';
    this.dirty = true;
  },
  renderThemes(checked) {
    const list = this.$('bmEditThemeList'); list.replaceChildren();
    const themes = [...window.plugins['bookmark-data'].get().themes, ...this.pendingThemes];
    themes.filter(t => t.id !== 'all').forEach(t => {
      const label = document.createElement('label'); label.className = 'bm-theme-check-item'; label.dataset.name=t.name;
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.value = t.id; cb.checked = checked.includes(t.id);
      const ico=document.createElement('button');ico.type='button';ico.className='bm-editor-category-icon';ico.innerHTML=window.BmIcons.html(t.icon);ico.onclick=e=>{e.preventDefault();e.stopPropagation();window.BmIcons.open(ico,t.icon,v=>{t.icon=v;if(!this.pendingThemes.includes(t))window.bmSaveData();ico.innerHTML=window.BmIcons.html(v);this.renderThemeSelection();});};const name=document.createElement("span");name.className="bm-theme-name";name.textContent=t.name;name.dataset.tooltip=t.name;label.append(cb,ico,name); list.append(label);
    });
    if (!list.children.length) { const p = document.createElement('small'); p.textContent = '尚無主題，可在下方建立'; list.append(p); }
    this.filterThemes();
  },
  updateThemeWarning(showIfEmpty) {
    this.renderThemeSelection();
    const hasTheme = this.checkedThemes().length > 0;
    // No warning is necessary: the disabled Next button conveys the requirement.
    this.$('bmThemeWarning').hidden = true;
    this.$('bmEditThemeList').classList.remove('bm-theme-required');
    const next = this.$('bmWizardNext');
    next.disabled = this.step === 1 && !hasTheme;
    next.title = next.disabled ? '請先選擇或新增至少一個主題' : '';
    return hasTheme;
  },
  addTheme() {
    const name = this.$('bmNewThemeName').value.trim(); if (!name) return;
    const data = window.plugins['bookmark-data'].get();
    if ([...data.themes, ...this.pendingThemes].some(t => t.name === name)) { this.toast('主題名稱已存在'); return; }
    const selected = this.checkedThemes();
    const t = { id: 'theme_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), name, icon: '📌' };
    const list=this.$('bmEditThemeList'), scroll=list.scrollTop; this.pendingThemes.push(t); this.renderThemes([...selected, t.id]); list.scrollTop=scroll; this.updateThemeWarning(false); this.$('bmNewThemeName').value = ''; this.dirty = true; this.showThemeCreate(false);
  },
  checkedThemes() { return [...this.$('bmEditThemeList').querySelectorAll('input:checked')].map(c => c.value); },
  showThumb() {
    const area = this.$('bmPasteArea'); area.replaceChildren();
    if (!this.thumbnail) { area.innerHTML = `${resolveIcon('img')}<span>拖曳圖片至此，或使用 Ctrl + V 貼上</span><small>也可點擊選擇檔案</small>`; return; }
    const img = document.createElement('img'); img.src = this.thumbnail; img.alt = '縮圖預覽';
    img.onerror = () => { area.textContent = '圖片無法預覽，點擊可重新選擇'; }; area.append(img);
  },
  readFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader(); reader.onload = () => {
      const img = new Image(); img.onload = () => {
        const canvas = document.createElement('canvas'); const scale = Math.min(1, 2560 / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        this.thumbnail = canvas.toDataURL('image/jpeg', .82);  this.showThumb(); this.dirty = true;
      }; img.src = reader.result;
    }; reader.readAsDataURL(file);
  },
  guideCapture(raw=this.validUrl(), onImage=null, owner=this.root) {
    if(!raw)return;
    const dlg=document.createElement('dialog');dlg.className='app-dialog bm-capture-guide';
    dlg.innerHTML=`<div class="app-dialog-panel-medium" aria-labelledby="bmCaptureGuideTitle">
      <header class="app-modal-header"><span class="app-modal-header-icon" aria-hidden="true">${resolveIcon('bmCamera')}</span><div class="app-modal-header-info"><h2 class="app-modal-header-title" id="bmCaptureGuideTitle">擷取網頁畫面</h2><div class="app-modal-header-subtitle">依照以下步驟擷取指定網頁</div></div><button type="button" class="app-modal-header-close" aria-label="關閉">✕</button></header>
      <div class="app-dialog-body"><div class="bm-guide-target"><label for="bmCaptureTarget">目標網頁網址</label><input id="bmCaptureTarget" type="url" placeholder="https://example.com"><button type="button" class="btn-reset bm-guide-open">開啟網頁 ↗</button></div>
      <ol class="bm-guide-steps bm-guide-visual23"><li><strong>開啟目標網頁</strong><img src="image/illustration/bookmark/open.svg" alt="瀏覽器新分頁開啟目標網站"><p>點擊上方「開啟網頁」，等待載入完成，必要時登入並捲動至想擷取的位置。</p></li><li><strong>返回頁面，開始截圖</strong><img src="image/illustration/bookmark/return.svg" alt="從目標分頁切回原本的頁面"><p>不要關閉目標網頁。返回原本的頁面，點擊右下角 <span class="btn-confirm bm-guide-example25">開始截圖</span> 按鈕。</p></li><li><strong>選擇剛才開啟的分頁</strong><img src="image/illustration/bookmark/share.svg" alt="瀏覽器分享視窗選擇 Chrome 分頁、目標網頁，再按分享"><p>選擇「Chrome 分頁」（Edge 可能顯示其他名稱），找到剛才開啟的網頁標題，選取後按「分享」。不要選原本的頁面。</p><p>擷取完成後自動停止分享，並進入圖片裁切。</p></li></ol>
      <small class="bm-guide-note">只擷取所選來源當下可見的畫面，不會自動擷取整頁或驗證網址；圖片在本機處理，不需第三方截圖服務。</small><div class="bm-guide-status" role="status" aria-live="polite"></div></div>
      <footer class="app-dialog-footer"><button type="button" class="btn-reset bm-guide-cancel">取消</button><button type="button" class="btn-confirm bm-guide-start">開始截圖</button></footer></div>`;
    const target=dlg.querySelector('input');target.value=raw;target.readOnly=true;
    const status=dlg.querySelector('.bm-guide-status');const start=dlg.querySelector('.bm-guide-start');
    const close=()=>dlg.close();dlg.querySelector('.app-modal-header-close').onclick=close;dlg.querySelector('.bm-guide-cancel').onclick=close;
    dlg.querySelector('.bm-guide-open').onclick=()=>{try{const v=target.value.trim();if(!v)throw Error();const u=new URL(/^https?:\/\//i.test(v)?v:'https://'+v);if(!['http:','https:'].includes(u.protocol)||/^[a-z][a-z0-9+.-]*:/i.test(v)&&!/^https?:\/\//i.test(v))throw Error();window.open(u.href,'_blank','noopener,noreferrer');status.textContent='請確認目標網頁已開啟，準備好後返回此處。';}catch(e){status.textContent='請輸入有效的 HTTP 或 HTTPS 網址。';}};
    start.onclick=async()=>{start.disabled=true;status.textContent='請在瀏覽器授權視窗選擇目標分頁或視窗。';const canvas=await this.captureScreen(owner);if(!dlg.open)return;if(canvas){dlg.close();if(owner.open)this.cropCapture(canvas,onImage);}else{start.disabled=false;status.textContent='未取得畫面，可重新開始截圖，或取消後使用上傳／貼上。';}};
    document.body.append(dlg);dlg.addEventListener('close',()=>dlg.remove(),{once:true});dlg.showModal();
  },
  async captureScreen(owner=this.root) {
    if(!window.isSecureContext || !navigator.mediaDevices?.getDisplayMedia){this.toast('瀏覽器不支援畫面擷取，請改用貼上或上傳');return;}
    const btn=this.$('bmCapture');btn.disabled=true;let stream,video;
    try {
      stream=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:"browser"},audio:false,preferCurrentTab:false,selfBrowserSurface:"exclude",monitorTypeSurfaces:"exclude",surfaceSwitching:"exclude"});
      video=document.createElement('video');video.muted=true;video.srcObject=stream;await video.play();
      if(video.requestVideoFrameCallback) await new Promise(resolve=>{const timer=setTimeout(resolve,700);video.requestVideoFrameCallback(()=>{clearTimeout(timer);resolve();});});
      if(!video.videoWidth)throw Error('無法取得畫面');
      const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;canvas.getContext('2d').drawImage(video,0,0);
      stream.getTracks().forEach(t=>t.stop());video.srcObject=null;
      if(!owner.open)return;
      return canvas;
    }catch(e){if(e.name!=='NotAllowedError')this.toast('擷取失敗，請改用貼上或上傳');}
    finally{stream?.getTracks().forEach(t=>t.stop());if(video)video.srcObject=null;btn.disabled=false;}
  },
  cropCapture(source,onImage=null){
    const dlg=document.createElement('dialog');dlg.className='bm-capture-dialog app-dialog';
    const panel=document.createElement('div');panel.className='bm-capture-panel app-dialog-panel-medium';
    const header=document.createElement('header');header.className='app-modal-header';header.innerHTML=`<span class="app-modal-header-icon" aria-hidden="true">${resolveIcon('bmCamera')}</span><div class="app-modal-header-info"><h2 class="app-modal-header-title">截圖裁切</h2><div class="app-modal-header-subtitle">拖曳選取範圍，未選取則保留全圖</div></div><button type="button" class="app-modal-header-close" aria-label="關閉">✕</button>`;header.querySelector('button').onclick=()=>dlg.close();
    const stage=document.createElement('canvas');stage.width=source.width;stage.height=source.height;stage.className='bm-capture-canvas';const ctx=stage.getContext('2d');let start=null,rect=null;
    const point=e=>{const r=stage.getBoundingClientRect();return {x:Math.max(0,Math.min(source.width,(e.clientX-r.left)*source.width/r.width)),y:Math.max(0,Math.min(source.height,(e.clientY-r.top)*source.height/r.height))};};
    function paint(){ctx.drawImage(source,0,0);if(rect){ctx.fillStyle='#0007';ctx.fillRect(0,0,stage.width,stage.height);ctx.drawImage(source,rect.x,rect.y,rect.w,rect.h,rect.x,rect.y,rect.w,rect.h);ctx.strokeStyle='#38bdf8';ctx.lineWidth=3;ctx.strokeRect(rect.x,rect.y,rect.w,rect.h);}}
    stage.onpointerdown=e=>{if(e.button!==0)return;start=point(e);stage.setPointerCapture(e.pointerId);};stage.onpointermove=e=>{if(!start)return;const p=point(e);rect={x:Math.min(p.x,start.x),y:Math.min(p.y,start.y),w:Math.abs(p.x-start.x),h:Math.abs(p.y-start.y)};if(rect.w>0&&rect.h>0)paint();};stage.onpointerup=stage.onpointercancel=()=>{start=null;if(rect&&(rect.w<3||rect.h<3)){rect=null;paint();}};
    const footer=document.createElement('footer');footer.className='app-dialog-footer';const button=(label,fn,cls='btn-reset')=>{const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=label;b.onclick=fn;return b;};
    footer.append(button('重設',()=>{rect=null;paint();}),button('取消',()=>dlg.close()),button('確認裁切',()=>{const r=rect||{x:0,y:0,w:source.width,h:source.height};const c=document.createElement('canvas');const scale=Math.min(1,2560/Math.max(r.w,r.h));c.width=Math.max(1,Math.round(r.w*scale));c.height=Math.max(1,Math.round(r.h*scale));c.getContext('2d').drawImage(source,r.x,r.y,r.w,r.h,0,0,c.width,c.height);const result=c.toDataURL('image/jpeg',.9);if(onImage)onImage(result);else{this.thumbnail=result;this.showThumb();this.dirty=true;}dlg.close();},'btn-confirm'));
    const body=document.createElement('div');body.className='app-dialog-body bm-capture-body';body.append(stage);panel.append(header,body,footer);dlg.append(panel);document.body.append(dlg);dlg.addEventListener('close',()=>dlg.remove(),{once:true});paint();dlg.showModal();
  },
  handlePaste(e) { if(e.defaultPrevented||document.querySelector('.bm-icon-picker'))return; const item = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/')); if (item) { e.preventDefault(); e.stopPropagation(); this.readFile(item.getAsFile()); } },
  validUrl(){try{const raw=this.$('bmEditUrl').value.trim();if(!raw||(/^[a-z][a-z0-9+.-]*:/i.test(raw)&&!/^https?:\/\//i.test(raw)))return '';const u=new URL(/^https?:\/\//i.test(raw)?raw:'https://'+raw);return u.href;}catch{return ''; }},
  updateUrl(){for(const id of ['bmCapture','bmOpenUrl'])this.$(id).disabled=!this.validUrl();},
  refreshNoteShot(){
    this.$('bmNotePreview42').hidden=!(this.originalType==='note'&&(this.thumbnail||this.thumbnailDark));
  },
  renderFormat(){const grid=this.$('bmFormatGrid');grid.replaceChildren();for(const [value,label,icon,tip] of window.BmIcons.formats){const b=document.createElement('button');b.type='button';b.classList.toggle('active',value===this.originalLang);b.setAttribute('aria-pressed',String(value===this.originalLang));b.setAttribute('aria-label',tip);b.dataset.tooltip=tip;b.innerHTML=resolveIcon(icon)+`<span>${label}</span>`;b.onclick=()=>{this.originalLang=value;this.dirty=true;this.renderFormat();grid.querySelector('.active')?.focus();this.refreshNoteShot();};grid.append(b);}},
  open(options = {}) {
    if (!this.root) this.load();
    const fav = options.id ? window.plugins['bookmark-data'].get().favorites.find(f => f.id === options.id) : null;
    if (options.id && !fav) return;
    this.id = fav?.id || null; this.pendingThemes = []; this.thumbnail = fav?.thumbnail || null; this.thumbnailDark=fav?.thumbnailDark||null;
    this.$('bmEditTitle').textContent = fav ? '編輯書籤' : '新增書籤';
    this.$('bmEditHeaderSubtitle').textContent = fav ? '修改書籤內容與所屬主題' : '選擇主題並建立書籤';
    this.$('bmEditTitleInput').value = fav?.title || '';
    this.$('bmEditUrl').value = fav?.url || '';
    this.originalContent = fav?.content ?? ''; this.originalType=fav ? (fav.type || (fav.content||!fav.url?'note':'url')) : null; this.originalLang = fav?.codeLang || 'auto'; this.$('bmThemeQuery').value='';
    this.originalNotionUrl = fav?.notionUrl; this.originalNotionId = fav?.notionId;

    this.$('bmAutoSnapshot').checked=!!fav?.autoSnapshot;this.renderFormat();this.updateUrl();
    const current = window.bmGetCurrentThemeId?.();
    this.renderThemes(fav?.themeIds || (current && current !== 'all' && window.plugins['bookmark-data'].get().themes.some(t=>t.id===current) ? [current] : []));
    this.updateThemeWarning(false);
    this.showThumb(); this.refreshNoteShot(); this.setType(!fav || fav.type==='note'||(!fav.type&&(!fav.url||fav.content)) ? 'note' : 'url'); this.showStep(1); this.dirty = false;
    this.root.showModal();
  },
  close() {
    if(this.noteShotPending)return;
    const done = () => { this.noteShotSeq=(this.noteShotSeq||0)+1;this.root.close(); this.dirty = false; };
    if (this.dirty && typeof confirmLeave === 'function') confirmLeave(true, done);
    else if (this.dirty && !confirm('放棄尚未儲存的修改？')) return;
    else done();
  },
  async save(edit=false) {
    if(this.noteShotPending)return;
    if (!this.updateThemeWarning(true)) {
      this.showStep(1);
      this.updateThemeWarning(true);
      this.toggleThemePicker(true);
      this.toast('請至少選擇一個主題，或建立新主題');
      return;
    }
    let title = this.$('bmEditTitleInput').value.trim(); let url = ''; let content = null;
    if (this.type === 'url') { url = this.validUrl(); if (!url) { this.toast('請輸入 URL'); return; } if (!/^https?:\/\//i.test(url)) url = 'https://' + url; if (!title) title = url; }
    else { content = this.originalContent; if (!title) { this.toast('請輸入筆記標題'); return; } if (!title) title = content.split('\n')[0].replace(/^#+\s*/, '').slice(0,30) || '未命名筆記'; }
    const notionUrl = this.type === 'note' ? window.bmNormalizeNotion?.(this.originalNotionUrl,this.originalNotionId) : undefined;
    const notionId = this.type === 'note' ? notionUrl?.sources[0]?.pageId : undefined;

    if(this.id && this.originalType==='note' && this.type==='url' && this.originalContent && !confirm('轉換成網址將移除原筆記內容，確定繼續？'))return;
    if(this.type==='note' && this.$('bmAutoSnapshot').checked && String(content??'').trim()){
      const seq=this.noteShotSeq=(this.noteShotSeq||0)+1;
      const controls=['bmWizardSave','bmWizardNext','bmWizardBack','bmAutoSnapshot'];
      this.noteShotPending=true;
      controls.forEach(id=>this.$(id).disabled=true);
      this.$('bmFormatGrid').inert=true;
      try{
        const shot=await window.bmNoteSnapshotPair(content,this.originalLang,title);
        if(seq!==this.noteShotSeq)return;
        if(!shot.thumbnail||!shot.thumbnailDark)throw Error('empty snapshot');
        this.thumbnail=shot.thumbnail;this.thumbnailDark=shot.thumbnailDark;
        this.refreshNoteShot();
      }catch(e){if(seq===this.noteShotSeq){console.warn(e);this.toast('快照產生失敗，請重試');}return;}
      finally{
        if(seq===this.noteShotSeq){this.noteShotPending=false;controls.forEach(id=>this.$(id).disabled=false);this.$('bmFormatGrid').inert=false;}
      }
    }
    const isNew=!this.id; const fav=window.plugins['bookmark-data'].save({ type:this.type, id: this.id, title, url, content, thumbnail: this.thumbnail, thumbnailDark:this.type==='note'?this.thumbnailDark:null, autoSnapshot:this.type==='note'&&this.$('bmAutoSnapshot').checked, themeIds: this.checkedThemes(), notionUrl: notionUrl || undefined, notionId, codeLang: this.type === 'note' ? this.originalLang : undefined, newThemes: this.pendingThemes });
    this.dirty = false; this.root.close(); this.toast(this.id ? '書籤已更新' : '書籤已新增'); if(this.type==='note'&&edit) window.bmOpenReader?.(fav.title,fav.content,fav.notionId,fav.codeLang,fav.id,null,{edit:true});
  }
});

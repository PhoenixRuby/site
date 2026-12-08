registerModal('crypto', {
  init() {
    if (document.getElementById('cryptoModalBg')) return;
    const storageKey = 'site.crypto.settings';
    const enc = new TextEncoder();
    const bg = document.createElement('dialog');
    bg.id = 'cryptoModalBg';
    bg.className = 'app-dialog';
    bg.innerHTML = `<section class="crypto-panel" aria-label="加解密工具">
      <header class="app-modal-header"><span class="app-modal-header-icon" aria-hidden="true">${resolveIcon('crypto')}</span><div class="app-modal-header-info"><h2 class="app-modal-header-title">加解密工具</h2><p class="app-modal-header-subtitle">選擇設定卡片，執行明文加密或密文解密。</p></div><button class="app-modal-header-close" data-close aria-label="關閉">✕</button></header>
      <div class="app-dialog-body">
      <div class="crypto-tabs"><button data-mode="encrypt" class="active">加密</button><button data-mode="decrypt">解密</button></div>
      <div class="crypto-workspace"><div class="crypto-field"><label for="cryptoSource" data-source-label>明文</label><textarea id="cryptoSource" spellcheck="false"></textarea></div><div class="crypto-field"><label for="cryptoResult" data-result-label>加密結果</label><textarea id="cryptoResult" readonly spellcheck="false"></textarea></div></div>
      <div class="crypto-actions"><small data-status role="status"></small><button data-clear>清除</button><button data-copy disabled>複製內容</button><button data-run>執行加密</button></div>
      <div class="crypto-toolbar"><strong>設定卡片（右鍵或長按可編輯、複製或刪除）</strong><button data-add>＋ 新增設定</button></div>
      <div data-profiles class="crypto-profiles"></div>
      </div><footer class="app-dialog-footer crypto-footer"><strong data-selected></strong><div data-menu><button data-edit>編輯</button><button data-duplicate>複製</button><button data-delete>刪除</button><button data-dismiss hidden>取消</button></div></footer>
      <dialog data-editor class="app-dialog crypto-editor" aria-label="設定卡片"><form method="dialog" class="crypto-editor-panel">
        <header class="app-modal-header"><span class="app-modal-header-icon" aria-hidden="true">${resolveIcon('crypto')}</span><div class="app-modal-header-info"><h2 class="app-modal-header-title">設定卡片</h2><p class="app-modal-header-subtitle">設定此卡片的金鑰與 Nonce。</p></div><button type="button" class="app-modal-header-close" data-cancel>✕</button></header><div class="app-dialog-body"><label>設定名稱<input id="cryptoName" required></label>
        <label for="cryptoKey">金鑰（Key）</label><div class="crypto-key-wrap"><input id="cryptoKey" type="password" autocomplete="off" spellcheck="false"><button type="button" data-reveal aria-label="顯示金鑰" aria-pressed="false" title="顯示金鑰"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="crypto-eye-slash" d="M3 3l18 18"/></svg></button></div>
        <label>Nonce（12 bytes，選填）<input id="cryptoNonce" autocomplete="off" spellcheck="false" placeholder="留空自動產生"></label>
        <small>同一金鑰不可重複使用相同 Nonce；建議留空。</small>
        </div><footer class="app-dialog-footer"><button type="button" class="btn-reset" data-cancel>取消</button><button type="submit" class="btn-confirm">儲存</button></footer>
      </form></dialog>
      <dialog data-confirm-dialog class="app-dialog crypto-confirm" aria-labelledby="cryptoConfirmTitle"><section class="crypto-editor-panel">
        <header class="app-modal-header"><span class="app-modal-header-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3 2 21h20L12 3Z"/><path d="M12 9v5m0 3v1"/></svg></span><div class="app-modal-header-info"><h2 id="cryptoConfirmTitle" class="app-modal-header-title"></h2></div><button type="button" class="app-modal-header-close" data-confirm-cancel aria-label="關閉">✕</button></header>
        <div class="app-dialog-body"><p data-confirm-message></p></div><footer class="app-dialog-footer"><button type="button" class="btn-reset" data-confirm-cancel autofocus>取消</button><button type="button" class="btn-confirm" data-confirm-ok></button></footer>
      </section></dialog>
    </section>`;
    document.body.appendChild(bg);
    const $ = s => bg.querySelector(s);
    const key = $('#cryptoKey'), nonce = $('#cryptoNonce'), source = $('#cryptoSource'), result = $('#cryptoResult');
    const run = $('[data-run]'), copy = $('[data-copy]'), status = $('[data-status]');
    let mode = 'encrypt', revision = 0;
    let profiles = [], selectedId=null, menuId=null, editingId=null, busy=false;
    try {
      const saved=JSON.parse(AccountStorage.getItem(storageKey)||'{}');
      if(Array.isArray(saved.profiles)) {
        profiles=saved.profiles.filter(p=>!(p.id==='default' && p.name==='預設設定' && !p.key && !p.nonce));
        selectedId=saved.selectedId;
      } else if(saved.key || saved.nonce) {
        profiles=[{id:'default',name:'預設設定',key:saved.key||'',nonce:saved.nonce||''}];
      }
    } catch {}
    const selected=()=>profiles.find(p=>p.id===selectedId)||profiles[0];
    selectedId=selected()?.id??null;
    const editor=$('[data-editor]'), menu=$('[data-menu]');
    function resetResult() { revision++; result.value = ''; copy.disabled = true; status.textContent = ''; }
    function save(){try{AccountStorage.setItem(storageKey,JSON.stringify({selectedId,profiles}));}catch{status.textContent='設定無法儲存';}}
    const context = document.createElement('div');
    context.className = 'chat-context-menu card-ctx-menu crypto-context-menu';
    context.style.display = 'none';
    bg.appendChild(context);
    function closeMenu(){context.style.display='none';}
    context.addEventListener('click', e=>e.stopPropagation());
    document.addEventListener('click',closeMenu);
    document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu();});
    function openMenu(p,x,y){
      context.replaceChildren();
      for(const [name,cls,action] of [['編輯','edit',()=>edit(p)],['複製','',()=>duplicate(p.id)],['刪除','delete',()=>remove(p.id)]]){
        const b=document.createElement('button');b.type='button';b.textContent=name;b.className=cls;
        b.onclick=e=>{e.stopPropagation();closeMenu();action();};context.append(b);
      }
      context.style.display='block';const r=context.getBoundingClientRect();
      context.style.left=Math.max(4,Math.min(x,innerWidth-r.width-8))+'px';
      context.style.top=Math.max(4,Math.min(y,innerHeight-r.height-8))+'px';
    }
    function render(){
      const p=selected();$('[data-selected]').textContent=p?'目前選擇：'+p.name:'尚未建立設定';menuId=selectedId;menu.hidden=!p;run.disabled=busy||!p;
      for(const selector of ['[data-edit]','[data-duplicate]','[data-delete]']) $(selector).disabled=!p;
      const list=$('[data-profiles]');list.replaceChildren();
      for(const p of profiles){
        const b=document.createElement('button');b.type='button';b.textContent=p.name;b.dataset.profileId=p.id;b.title=p.name+'（雙擊編輯／右鍵選單）';b.classList.toggle('active',p.id===selectedId);
        let timer,held=false;
        b.onclick=e=>{if(held){held=false;e.stopPropagation();return;}closeMenu();if(selectedId===p.id)return;selectedId=p.id;menuId=p.id;resetResult();save();$('[data-selected]').textContent='目前選擇：'+p.name;for(const item of list.children)item.classList.toggle('active',item===b);};
        b.ondblclick=e=>{e.preventDefault();closeMenu();edit(p);};
        b.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();clearTimeout(timer);openMenu(p,e.clientX,e.clientY);};
        b.onpointerdown=e=>{held=false;if(e.pointerType==='touch'){const x=e.clientX,y=e.clientY;timer=setTimeout(()=>{held=true;openMenu(p,x,y);},550);}};
        for(const ev of ['pointerup','pointercancel','pointerleave'])b.addEventListener(ev,()=>clearTimeout(timer));list.append(b);
      }
    }
    function edit(p){closeMenu();editingId=p?.id||null;$('#cryptoName').value=p?.name||'';key.value=p?.key||'';nonce.value=p?.nonce||'';key.type='password';syncReveal();ModalManager.showDialog(editor,()=>ModalManager.closeDialog(editor));}
    const newId=()=>globalThis.crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
    $('[data-add]').onclick=()=>edit(null);
    $('[data-edit]').onclick=()=>edit(profiles.find(p=>p.id===menuId));
    function duplicate(id){const p=profiles.find(p=>p.id===id);if(!p)return;profiles.push({...p,id:newId(),name:p.name+' - 複製'});save();render();}
    const confirmDialog=$('[data-confirm-dialog]');
    let confirmResolve=null;
    function finishConfirm(ok){const resolve=confirmResolve;confirmResolve=null;ModalManager.closeDialog(confirmDialog);if(resolve)resolve(ok);}
    confirmDialog.querySelectorAll('[data-confirm-cancel]').forEach(b=>b.onclick=()=>finishConfirm(false));
    $('[data-confirm-ok]').onclick=()=>finishConfirm(true);
    confirmDialog.addEventListener('close',()=>{if(!confirmDialog.open&&confirmResolve){const resolve=confirmResolve;confirmResolve=null;resolve(false);}});
    function askConfirm(title,message,action,danger=false){
      if(confirmResolve)return Promise.resolve(false);
      $('#cryptoConfirmTitle').textContent=title;$('[data-confirm-message]').textContent=message;
      const b=$('[data-confirm-ok]');b.textContent=action;b.classList.toggle('crypto-danger',danger);
      return new Promise(resolve=>{confirmResolve=resolve;ModalManager.showDialog(confirmDialog,()=>finishConfirm(false));});
    }
    async function remove(id){const p=profiles.find(p=>p.id===id);if(!p)return;closeMenu();if(!await askConfirm('刪除設定卡片','確定刪除「'+p.name+'」？此操作無法復原。','刪除',true))return;profiles=profiles.filter(p=>p.id!==id);selectedId=selected()?.id??null;resetResult();save();render();}
    $('[data-duplicate]').onclick=()=>duplicate(menuId);
    $('[data-delete]').onclick=()=>remove(menuId);
    $('[data-dismiss]').onclick=()=>menu.hidden=true;
    bg.querySelectorAll('[data-cancel]').forEach(b=>b.onclick=()=>ModalManager.closeDialog(editor));
    editor.addEventListener('close',()=>{key.value='';nonce.value='';key.type='password';});
    editor.querySelector('form').onsubmit=e=>{e.preventDefault();const name=$('#cryptoName').value.trim();if(!name)return;if(nonce.value&&enc.encode(nonce.value).length!==12){alert('Nonce 必須剛好 12 bytes');return;}const p={id:editingId||newId(),name,key:key.value,nonce:nonce.value};if(editingId)profiles=profiles.map(x=>x.id===editingId?p:x);else profiles.push(p);selectedId=p.id;ModalManager.closeDialog(editor);resetResult();save();render();};
    source.addEventListener('input',resetResult);render();
    function clear() { source.value = ''; resetResult(); }
    function close() { if(confirmDialog.open)finishConfirm(false); closeMenu(); clear(); key.type = 'password'; syncReveal(); if(editor.open) ModalManager.closeDialog(editor); ModalManager.closeDialog(bg); }
    window.addEventListener('crypto-profiles-imported',()=>{
      const saved=JSON.parse(AccountStorage.getItem(storageKey)||'{}');
      profiles=Array.isArray(saved.profiles)?saved.profiles:[];
      selectedId=saved.selectedId;
      profiles=profiles.filter(p=>!(p.id==='default' && p.name==='預設設定' && !p.key && !p.nonce));
      selectedId=selected()?.id??null;
      resetResult();render();
    });
    this.open = () => { window.dispatchEvent(new CustomEvent('crypto-profiles-imported')); ModalManager.showDialog(bg, close); };
    $('[data-close]').onclick = close; bg.addEventListener('click', e => { if(e.target === bg) close(); });
    
    $('[data-clear]').onclick = clear;
    function syncReveal() { const b = $('[data-reveal]'); const visible = key.type === 'text'; b.setAttribute('aria-pressed', String(visible)); b.title = visible ? '隱藏金鑰' : '顯示金鑰'; b.setAttribute('aria-label', b.title); }
    $('[data-reveal]').onclick = () => { key.type = key.type === 'password' ? 'text' : 'password'; syncReveal(); };
    bg.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => {
      if(mode === b.dataset.mode) return; mode = b.dataset.mode; clear();
      bg.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('active', x === b));
      const encrypt = mode === 'encrypt'; $('[data-source-label]').textContent = encrypt ? '明文' : '密文'; $('[data-result-label]').textContent = encrypt ? '加密結果' : '解密結果'; run.textContent = encrypt ? '執行加密' : '執行解密';
    });
    run.onclick = async () => {
      if(busy||!selected())return; resetResult(); const rev = revision; busy=true; run.disabled = true;
      try {
        if(!globalThis.crypto?.subtle) throw Error('請使用 HTTPS 或 localhost');
        const profile=selected(); if(!profile?.key) throw Error('請先編輯設定卡片並輸入金鑰');
        const bytes = enc.encode(profile.key), adjusted = new Uint8Array(Math.min(32,Math.max(16,bytes.length)));
        adjusted.set(bytes.slice(0,adjusted.length));
        if(![16,24,32].includes(adjusted.length)) throw Error('調整後的 AES 金鑰必須為 16、24 或 32 bytes');
        const operation = mode, input = source.value, nonceInput = profile.nonce;
        const ck = await globalThis.crypto.subtle.importKey('raw',adjusted,{name:'AES-GCM'},false,[operation]);
        let output;
        if(operation === 'encrypt') {
          const iv = nonceInput ? enc.encode(nonceInput) : globalThis.crypto.getRandomValues(new Uint8Array(12));
          if(iv.length !== 12) throw Error('Nonce 必須剛好 12 bytes');
          if(nonceInput && !await askConfirm('固定 Nonce 安全提醒','固定 Nonce 只能用於相容性測試，請確認此金鑰未使用過相同 Nonce。','繼續加密')) return;
          if(rev!==revision)return;
          const encrypted = new Uint8Array(await globalThis.crypto.subtle.encrypt({name:'AES-GCM',iv},ck,enc.encode(input)));
          const combined = new Uint8Array(12+encrypted.length); combined.set(iv); combined.set(encrypted,12);
          let binary = ''; for(let i=0;i<combined.length;i+=8192) binary += String.fromCharCode(...combined.subarray(i,i+8192)); output = btoa(binary);
        } else {
          const combined = Uint8Array.from(atob(input),c=>c.charCodeAt(0));
          if(combined.length<28) throw Error('密文長度不足');
          output = new TextDecoder().decode(await globalThis.crypto.subtle.decrypt({name:'AES-GCM',iv:combined.slice(0,12)},ck,combined.slice(12)));
        }
        if(rev===revision){result.value=output;copy.disabled=false;status.textContent='完成';}
      } catch(e) { if(rev===revision) status.textContent=e.name==='OperationError'?'加解密失敗，請檢查金鑰及密文':e.message; }
      finally { busy=false; run.disabled=!selected(); }
    };
    copy.onclick = async () => { try { await navigator.clipboard.writeText(result.value); status.textContent='已複製'; } catch { result.select(); status.textContent='請按 Ctrl+C 複製'; } };
  },
  createTrigger(value, createSvgIcon) {
    const a = document.createElement('a'); a.href='#'; a.title='加解密工具';
    a.setAttribute('aria-haspopup', 'dialog');
    const icon = document.createElement('span');
    icon.className = 'copy-wrapper';
    icon.dataset.icon = 'crypto';
    icon.innerHTML = resolveIcon('crypto');
    a.appendChild(icon);
    a.addEventListener('click',e=>{e.preventDefault();this.open();});
    return a;
  }
});

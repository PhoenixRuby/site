registerPlugin('card-setting', {
  mode: 'card',
  label: '卡片設定',
  icon: 'setting',
  order: 98,
  storageKeys: ['card_show_preview', 'card_preview_open'],

  showPreview() {
    return AppStorage.load(this.storageKeys, 'card_show_preview') !== false;
  },

  openPreviewByDefault() {
    return AppStorage.load(this.storageKeys, 'card_preview_open') !== false;
  },

  open(category = 'general', addEnv = false) {
    const dialog = document.createElement('dialog');
    dialog.className = 'app-dialog';
    dialog.setAttribute('aria-labelledby', 'cardSettingTitle');
    dialog.innerHTML = `
      <div class="app-dialog-panel-medium cm-setting-panel">
        <header class="app-modal-header">
          <span class="app-modal-header-icon" aria-hidden="true">${resolveIcon('setting')}</span>
          <div class="app-modal-header-info">
            <h2 class="app-modal-header-title" id="cardSettingTitle">卡片設定</h2>
            <p class="app-modal-header-subtitle">管理卡片預覽、部署環境與資料清理。</p>
          </div>
          <button type="button" class="app-modal-header-close" aria-label="關閉">✕</button>
        </header>
        <div class="app-dialog-body cm-setting-body">
          <nav class="cm-setting-sidebar guest-settings-nav" aria-label="設定分類">
            <button type="button" data-setting-category="general" aria-current="true">
              ${resolveIcon('card', null, 16)}<span>卡片編輯</span>
            </button>
            <button type="button" data-setting-category="env"><svg class="cm-layer-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 2 10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5"/></svg><span>部署環境</span></button>
            <button type="button" data-setting-category="cleanup"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 10 6-7M10 9l6 5-5 8-9-7 8-6ZM7 12l7 6M6 18l3-4m1 7 3-5"/></svg><span>資料清理</span></button>
          </nav>
          <section class="cm-setting-group" data-setting-panel="general" aria-labelledby="cardEditSettingsTitle">
            <h3 id="cardEditSettingsTitle">卡片編輯</h3>
            <label class="cm-setting-option">
              <input type="checkbox" class="site-toggle" role="switch" name="showCardPreview" aria-describedby="cardPreviewSettingHint">
              <span>
                <strong>顯示卡片預覽</strong>
                <small id="cardPreviewSettingHint">在新增或編輯卡片時顯示預覽區。</small>
              </span>
            </label>
            <label class="cm-setting-option cm-setting-open-preview"><input type="checkbox" class="site-toggle" role="switch" name="cardPreviewState"><span><strong>打開預覽</strong><small>進入卡片編輯時，預設展開預覽區。</small></span></label>
          </section>
          <section class="cm-setting-group" data-setting-panel="env" hidden><h3>部署環境</h3><div class="cm-env-heading"><span class="cm-env-count"></span><button class="cm-btn cm-env-sort cm-icon-only" type="button" data-tooltip="排序項目" aria-label="排序項目">${resolveIcon('sort',null,16)}</button></div><div class="cm-env-list"></div><button class="cm-btn cm-env-add" type="button" data-tooltip="新增部署環境">＋</button></section>
          <div class="cm-setting-group" data-setting-panel="cleanup" hidden>
            ${GuestDiffPanel.cleanupSetting}
          </div>
        </div>
        <footer class="app-dialog-footer">
          <span class="cm-env-dirty" hidden>已修改</span><button type="button" class="btn-confirm" data-setting-footer-action="apply">套用設定 ✓</button>
        </footer>
      </div>`;
    GuestDiffPanel.bindCleanupSettings(dialog, target => window.plugins.card.openGuestCleanup(target));
    const checkbox = dialog.querySelector('[name="showCardPreview"]');
    const expanded = dialog.querySelector('[name="cardPreviewState"]');
    checkbox.checked = this.showPreview(); expanded.checked = this.openPreviewByDefault();
    const initialPreview = [checkbox.checked,expanded.checked];
    const card=window.plugins.card;
    let rows=card.getDeploymentEnvs(); const initial=JSON.stringify(rows);
    const list=dialog.querySelector('.cm-env-list');
    const dirty=()=>JSON.stringify(rows)!==initial || checkbox.checked!==initialPreview[0] || expanded.checked!==initialPreview[1];
    const mark=()=>{dialog.querySelector('.cm-env-dirty').hidden=!dirty();expanded.disabled=!checkbox.checked;};
    function draw(){
      list.replaceChildren(); dialog.querySelector('.cm-env-count').textContent=rows.length;
      for(const e of rows){
        const row=document.createElement('div');row.className='cm-env-row';row._env=e;
        const name=document.createElement('input');name.type='text';name.value=e.name;name.setAttribute('aria-label','部署環境名稱');name.oninput=()=>{e.name=name.value;mark();};
        const count=document.createElement('span');count.className='cm-env-count';count.textContent=e.count;count.dataset.tooltip=`已有 ${e.count} 張卡片使用`;
        const color=document.createElement('button');color.type='button';color.className='cm-btn cm-env-color';color.dataset.tooltip='配色';color.setAttribute('aria-label','配色');color.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 10 C8 2 14 3 10 10 S3 22 12 15 S23 3 19 12 S17 21 22 15" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';color.style.setProperty('--env-ink',SiteColorPicker.cssColor(e.color));
        const palette=document.createElement('div');palette.className='cm-env-palette';palette.hidden=true;
        const picker=SiteColorPicker.create(e.color,c=>{e.color=c;color.style.setProperty('--env-ink',SiteColorPicker.cssColor(c));mark();});palette.append(picker.element);
        color.onclick=()=>{const was=palette.hidden;list.querySelectorAll('.cm-env-palette').forEach(p=>p.hidden=true);palette.hidden=!was;if(was)picker.reset(e.color);};
        const del=document.createElement('button');del.type='button';del.className='cm-btn cm-btn-danger';del.dataset.tooltip='刪除部署環境';del.setAttribute('aria-label','刪除部署環境');del.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>';
        del.onclick=()=>{const remove=()=>{rows=rows.filter(x=>x!==e);draw();mark();};if(e.count)confirmAction({message:`目前有 ${e.count} 張卡片使用部署環境「${e.name}」。刪除後將變為未設定，確定刪除？`,confirmText:'確認刪除'},remove);else remove();};
        row.append(name,count,color,del,palette);list.append(row);
      }
    }
    dialog.querySelector('.cm-env-add').onclick=()=>{let n='NEW',i=1;while(rows.some(e=>e.name===n))n='NEW'+i++;rows.push({name:n,color:SiteColorPicker.colors()[0][7],original:null,count:0});draw();mark();list.lastElementChild.querySelector('input').select();};
    dialog.querySelector('.cm-env-sort').onclick=()=>card.sortDeploymentEnvs(list,()=>{rows=Array.from(list.children,r=>r._env);mark();});
    checkbox.onchange=mark;expanded.onchange=mark;draw();mark();
    function close(){ModalManager.closeDialog(dialog);dialog.remove();}
    function requestClose(){if(dirty())confirmAction({message:'設定尚未套用，確定放棄修改？',confirmText:'放棄修改'},close);else close();}
    dialog.querySelector('.app-modal-header-close').onclick=requestClose;
    const footerAction=dialog.querySelector('[data-setting-footer-action]');
    footerAction.onclick=()=>{
      if(footerAction.dataset.settingFooterAction==='close'){requestClose();return;}
      const names=rows.map(e=>e.name.trim());if(names.some(n=>!n)||new Set(names).size!==names.length){showToast('部署環境名稱不可空白或重複');return;}
      rows.forEach((e,i)=>e.name=names[i]);
      if(JSON.stringify(rows)!==initial)card.applyDeploymentEnvs(rows);
      AppStorage.save(this.storageKeys,checkbox.checked,'card_show_preview');AppStorage.save(this.storageKeys,expanded.checked,'card_preview_open');close();
    };
    dialog.addEventListener('click',e=>{if(e.target===dialog)requestClose();});
    document.body.append(dialog);ModalManager.showDialog(dialog,requestClose);
    if(category==='env'){dialog.querySelectorAll('[data-setting-category]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.settingCategory==='env')));dialog.querySelectorAll('[data-setting-panel]').forEach(p=>p.hidden=p.dataset.settingPanel!=='env');if(addEnv)dialog.querySelector('.cm-env-add').click();}
  }
});

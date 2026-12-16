/* Shared two-option switch. Consumers own the selected value and business logic. */
window.SiteSwitch = Object.freeze({
  bind(root, initialValue, onChange) {
    const buttons = Array.from(root.querySelectorAll(':scope > button[data-value]'));
    if (buttons.length < 2) throw new Error('SiteSwitch requires at least two options');
    root.style.setProperty("--switch-count", buttons.length);
    const thumb = document.createElement("span");
    thumb.className = "site-switch-thumb";
    thumb.setAttribute("aria-hidden", "true");
    root.prepend(thumb);
    let value;
    function setValue(next) {
      const index = buttons.findIndex(button => button.dataset.value === next);
      if (index < 0 && next !== null) return;
      if (next === null) { value = null; thumb.getAnimations().forEach(a=>a.cancel()); thumb.style.visibility="hidden"; buttons.forEach(b=>b.setAttribute("aria-pressed","false")); return; }
      thumb.style.visibility="visible";
      if (value === next) return;
      const previous=buttons.findIndex(button=>button.dataset.value===value);
      const from=thumb?getComputedStyle(thumb).transform:'none';
      thumb?.getAnimations().forEach(a=>a.cancel());
      value = next;
      root.style.setProperty('--switch-position', `${index * 100}%`);
      if(previous>=0&&thumb&&thumb.animate){const end=index*100;const start=previous*100;thumb.animate([{transform:from},{transform:`translateX(${start+(end-start)*.45}%) scaleX(1.22)`,offset:.45},{transform:`translateX(${end}%) scaleX(1)`}],{duration:400,easing:'cubic-bezier(.2,.8,.2,1)'});}
      buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    }
    setValue(initialValue);
    buttons.forEach(button => button.addEventListener('click', () => {
      if (button.dataset.value === value) return;
      setValue(button.dataset.value);
      onChange?.(value);
    }));
    return {setValue};
  }
});

/* Shared export controls; native inputs retain their selection semantics. */
window.SiteExportUI = Object.freeze({
  quick(button, selected, label) {
    button.classList.add('site-export-quick');
    button.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 6h11M10 12h11M10 18h11"/>${selected ? '<path d="m3 5 1.5 1.5L7 4m-4 7 1.5 1.5L7 10m-4 7 1.5 1.5L7 16"/>' : '<path d="m3 4 4 4m0-4L3 8m0 2 4 4m0-4-4 4m0 2 4 4m0-4-4 4"/>'}</svg>`;
    button.dataset.tooltip = label;
    button.setAttribute("aria-label", label);
  },
  render(button, {kind, count, format='json', encrypted=false, extras=[]}) {
    const names = {card:'卡片', bookmark:'書籤', img:'母片'};
    const unit = {card:'張', bookmark:'個', img:'組'}[kind];
    const parts = [[kind,names[kind]], ...extras, [format==='zip'?'ext-zip':'ext-json',format==='zip'?'HTML（ZIP）格式':'JSON 格式']];
    const signature = JSON.stringify([parts,encrypted,count]);
    if (button.dataset.exportSignature === signature) return;
    button.dataset.exportSignature = signature;
    button.classList.add('site-export-action');
    const icon = (name,tip) => `<span class="site-export-part" data-tooltip="${tip}" aria-hidden="true">${resolveIcon(name)}</span>`;
    button.innerHTML = parts.map(([name,tip])=>icon(name,tip)).join('') +
      (encrypted ? '<span class="site-export-part" data-tooltip="加密匯出" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg></span>' : '') +
      `<span class="site-export-count" data-tooltip="已選取 ${count} ${unit}${names[kind]}" aria-hidden="true">${count}</span><span class="site-export-divider" aria-hidden="true"></span>` +
      '<span class="site-export-part" data-tooltip="下載檔案" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg></span>';
    button.setAttribute('aria-label', `${encrypted?'加密匯出':'匯出'} ${count} ${unit}${names[kind]}，${parts.slice(1).map(p=>p[1]).join('，')}`);
  }
});

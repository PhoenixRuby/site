(() => {
  'use strict';

  const source = document.currentScript?.src || new URL('plugins/_base/about.js', document.baseURI);

  function splitAboutMarkdown(text) {
    const parts = text.replace(/\r\n?/g, '\n').split(/^##[ \t]+([^\n]+)$/m);
    const sections = [{title: '關於', text: parts[0].trim()}];
    for (let i = 1; i < parts.length; i += 2) sections.push({title: parts[i], heading: parts[i], text: parts[i+1]});
    return {sections};
  }

  function enhance(sections, data) {
    const section = sections[data.sections.findIndex(s => s.title === '版本與更新')];
    if (!section) return;
    const panel = document.createElement('div');
    panel.className = 'about-version-panel';
    panel.innerHTML = `<p data-current>目前版本：讀取中…</p><p data-cache></p><p data-server>伺服器版本：尚未檢查</p><p data-state></p><p data-time></p><div class="about-version-actions"><button class="btn-reset" type="button">檢查更新</button><button class="btn-confirm" type="button">強制刷新</button></div><p role="status"></p>`;
    section.append(panel);
    const put = (key, value) => panel.querySelector('[data-'+key+']').textContent = value;
    const [check, refresh] = panel.querySelectorAll('button');
    const status = panel.querySelector('[role=status]');
    const api = globalThis.SiteUpdate;
    async function current() {
      try { const info = await api.info(); put('current', '目前 SW 版本：'+info.version); put('cache', '快取名稱：'+info.cache); put('state', 'Service Worker：已接管'); }
      catch { put('current','目前 SW 版本：無法取得'); put('state','Service Worker：未接管或舊版不支援'); }
    }
    current();
    check.disabled = refresh.disabled = !api;
    check.onclick = async () => {
      check.disabled = refresh.disabled = true;
      try { const info = await api.check(); put('server','伺服器版本：'+info.version+'（'+info.cache+'）'); put('time','最後檢查：'+new Date().toLocaleString()); status.textContent = '已檢查更新；如有新版請依原有更新通知操作。'; await current(); }
      catch(e) { status.textContent = '檢查失敗：'+e.message; }
      finally { check.disabled = refresh.disabled = false; }
    };
    refresh.onclick = () => {
      if (typeof window.confirmAction !== 'function') { status.textContent = '確認視窗尚未載入，請稍後再試。'; return; }
      window.confirmAction({message: '強制刷新將重新取得程式資源並重新載入頁面，請先確認所有編輯已儲存。是否繼續？', confirmText: '強制刷新', cancelText: '取消'}, async () => {
      check.disabled = refresh.disabled = true;
      status.textContent = '正在重新取得程式資源…';
      try { await api.refresh(); status.textContent = '已取得程式資源，正在重新載入…'; } catch(e) { status.textContent = '刷新失敗：'+e.message; }
      finally { check.disabled = refresh.disabled = false; }
      });
    };
  }

  registerPlugin('about', {
    main: false,
    menuOrder: null,
    menuIcon: null,
    mode: null,
    icon: 'about',
    label: '關於',
    order: 20,
    toolbarPosition: 'bottom',
    initialized: false,
    open: null,
    close: null,
    render: null,
    async load() {
      if (this.initialized) return;
      await loadPluginCss('about');
      this.init();
      this.initialized = true;
    },
    init() {
      Object.assign(this, MdDialog.create({
        id: 'aboutBg',
        icon: this.icon,
        title: '關於此工具',
        subtitle: '查看工具介紹、使用指引與版本更新。',
        searchLabel: '搜尋關於內容',
        dataUrl: new URL('../../md/generated/about-data.js', source),
        dataKey: 'aboutMarkdown',
        headingClass: 'global-about-section-title',
        niceScroll: true,
        parse: splitAboutMarkdown, enhance
      }));
    }
  });
})();

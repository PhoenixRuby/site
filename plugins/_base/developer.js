(() => {
  'use strict';
  const source = document.currentScript.src;
  registerPlugin('developer', {
    main: false, menuOrder: null, mode: null, icon: 'ext-js', label: '開發文件', order: 21, toolbarPosition: 'bottom',
    async load() {
      await loadPluginCss('about');
      const url = new URL('../../md/generated/developer/bookmark-development-data.js', source);
      const script = document.createElement('script');
      script.src = url.href;
      await new Promise((resolve, reject) => { script.onload = resolve; script.onerror = reject; document.head.append(script); });
      Object.assign(this, MdDialog.create({
        id: 'developerBg', icon: this.icon, title: '開發文件', subtitle: '原始碼架構、開發指引與建置紀錄。',
        searchLabel: '搜尋開發文件', dataUrl: new URL('../../md/generated/developer/developer-data.js', source), dataKey: 'developerMarkdown',
        headingClass: 'global-about-section-title', niceScroll: true,
        parse(text) {
          const parts = text.replace(/\r\n?/g, '\n').split(/^---\s*\n# 架構藍圖\s*\n/m);
          return {sections: [
            {title:'Codex 指引', heading:'Codex 指引', text:parts[0].replace(/^# Codex 指引\s*/, '')},
            {title:'架構藍圖', heading:'架構藍圖', text:parts[1] || '', tocSubheadings:true},
            {title:'Bookmark 開發紀錄', heading:'Bookmark 開發紀錄', text:globalThis.bookmarkDevelopmentMarkdown || '', tocSubheadings:true}
          ]};
        }
      }));
    }
  });
})();

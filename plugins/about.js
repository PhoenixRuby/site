(() => {
  'use strict';

  const source = document.currentScript?.src || new URL('plugins/about.js', document.baseURI);

  function splitAboutMarkdown(text) {
    const documents = text.split(/^---[ \t]*\r?\n(?:[ \t]*\r?\n)*# (Codex 指引|架構藍圖)[ \t]*\r?\n/m);
    if (documents.length !== 5 || documents[1] !== 'Codex 指引' || documents[3] !== '架構藍圖') {
      throw new Error('about: about.md 缺少 Codex 指引或架構藍圖的文件標題');
    }
    const titles = ['關於', documents[1], documents[3]];
    return {
      sections: titles.map((title, index) => ({
        title,
        heading: index ? title : '',
        tocSubheadings: index === 2,
        text: documents[index * 2].trim()
      }))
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
        subtitle: '查看工具介紹、使用指引與架構藍圖。',
        searchLabel: '搜尋關於內容',
        dataUrl: new URL('../md/generated/about-data.js', source),
        dataKey: 'aboutMarkdown',
        headingClass: 'global-about-section-title',
        niceScroll: true,
        parse: splitAboutMarkdown
      }));
    }
  });
})();

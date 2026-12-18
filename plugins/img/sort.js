registerPlugin('img-sort', {
  icon: 'sort',
  label: '排序',
  mode: 'img',
  order: 15,
  requiresData: 'sort',
  open: null,

  load() {
    let stamps = [];
    this.open = createPrioritySortDialog({
      id: 'isSort',
      title: '排序母片',
      availableLabel: '可選母片',
      searchLabel: '搜尋母片',
      titleLabel: '名稱',
      secondaryLabel: '文字數',
      secondaryIcon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3H21 M3 7H15 M3 11H18 M3 17L5 15V22 M9 16Q12 13 14 16Q15 18 9 22H14 M17 15H21L18 18Q23 18 21 21Q19 23 17 21"/></svg>',
      emptySecondary: '無文字',
      insufficient: '母片不足，無需排序',
      getItems() {
        stamps = window.isLoadStamps();
        return stamps.map((stamp, id) => ({
          id,
          title: stamp.name,
          thumbnail: stamp.image,
          typeIcon: 'img',
          secondary: (stamp.texts || []).length + ' 個文字'
        }));
      },
      apply(ids) {
        window.isSaveStamps(ids.map(id => stamps[id]));
        window.isRenderGallery();
      }
    });
  }
});

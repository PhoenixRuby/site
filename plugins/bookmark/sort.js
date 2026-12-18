registerPlugin('bookmark-sort', {
  icon: 'sort',
  label: '排序',
  order: 50,
  mode: 'bookmark',
  hideToolbar: false,
  requiresData: 'sort',
  open: null,

  load() {
    this.open = createPrioritySortDialog({
      id: 'bmSort',
      title: '排序書籤',
      availableLabel: '可選書籤',
      searchLabel: '搜尋書籤',
      titleLabel: '標題',
      secondaryLabel: 'URL',
      formatLabel: '格式',
      ribbonLabel: '緞帶',
      secondaryIcon: 'link',
      getTitle: () => {const id=window.bmGetCurrentThemeId();return id&&id!=='all'?'排序書籤 — '+window.bmGetThemeName(id):'排序書籤';},
      emptySecondary: '無網址',
      insufficient: '書籤不足，無需排序',
      getItems() {
        return window.bmGetVisibleFavorites().map(function(fav) {
          const type=window.bmBookmarkType(fav);const current=window.bmGetCurrentThemeId();return {id:fav.id,title:fav.title,secondary:fav.url,typeIcon:type.shape,typeColor:type.color,typeLabel:type.label,format:type.label||'NOTE',ribbon:fav.isFavorite===true, ribbonColor:fav.favoriteRibbon||'yellow',tags:(fav.themeIds||[]).filter(id=>id!==current).map(id=>window.bmGetThemeName(id)).filter(Boolean)};
        });
      },
      apply(ids) {
        window.bmSetSort({mode:'manual',ids});
        window.renderBookmarks();
      }
    });
  }
});

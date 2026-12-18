// 1. 直接在這裡管理版號，每次更新網站只要改這裡即可
const CACHE_NAME = 'site3-e48066bbafbc0628'; 

const SITE_VERSION = '8.2.164';
const FILES = ['./', './index.htm', './manifest.json', './icon-192.png', './icon-512.png', './/css/_base/about.css', './/css/_base/setting.css', './/css/base-sort.css', './/css/base.css', './/css/bookmark/editor.css', './/css/bookmark/export.css', './/css/bookmark/guest.css', './/css/bookmark/import.css', './/css/bookmark/index.css', './/css/bookmark/search.css', './/css/bookmark/searchcontent.css', './/css/bookmark/setting.css', './/css/calculator.css', './/css/calendar.css', './/css/card/export.css', './/css/card/flipbook.css', './/css/card/import.css', './/css/card/index.css', './/css/card/totp.css', './/css/colorpicker.css', './/css/floating-panel.css', './/css/guard.css', './/css/guest-diff-collection.css', './/css/guest-diff.css', './/css/guest-upload.css', './/css/guide.css', './/css/icon.css', './/css/img/index.css', './/css/md.css', './/css/modules/card/chat.css', './/css/modules/card/crypto.css', './/css/network/help.css', './/css/network/index.css', './/css/qr/index.css', './/css/qr/scan.css', './/css/switch.css', './/css/tooltip.css', './/css/viewer/help.css', './/css/viewer/index.css', './/css/viewer/setting.css', './/image/icon/color/bmSystemFavorite.svg', './/image/icon/color/bmSystemRecent.svg', './/image/icon/color/icons.svg', './/image/icon/mono/about.svg', './/image/icon/mono/add.svg', './/image/icon/mono/arrowLeft.svg', './/image/icon/mono/arrowLeftRight.svg', './/image/icon/mono/arrowRight.svg', './/image/icon/mono/arrowUpDown.svg', './/image/icon/mono/bmCamera.svg', './/image/icon/mono/bmMaximize.svg', './/image/icon/mono/bmZoomIn.svg', './/image/icon/mono/bmZoomOut.svg', './/image/icon/mono/book.svg', './/image/icon/mono/bookmark.svg', './/image/icon/mono/bookmarkCheck.svg', './/image/icon/mono/bookmarkChevronLeft.svg', './/image/icon/mono/bookmarkChevronRight.svg', './/image/icon/mono/bookmarkCollapse.svg', './/image/icon/mono/bookmarkContent.svg', './/image/icon/mono/bookmarkDelete.svg', './/image/icon/mono/bookmarkExpand.svg', './/image/icon/mono/bookmarkList1.svg', './/image/icon/mono/bookmarkList2.svg', './/image/icon/mono/bookmarkList3.svg', './/image/icon/mono/bookmarkMatch.svg', './/image/icon/mono/bookmarkPin.svg', './/image/icon/mono/bookmarkPinned.svg', './/image/icon/mono/bookmarkPreview.svg', './/image/icon/mono/bookmarkSortCreated.svg', './/image/icon/mono/bookmarkSortCreatedUp.svg', './/image/icon/mono/bookmarkSortDown.svg', './/image/icon/mono/bookmarkSortFrequency.svg', './/image/icon/mono/bookmarkSortFrequencyUp.svg', './/image/icon/mono/bookmarkSortManual.svg', './/image/icon/mono/bookmarkSortName.svg', './/image/icon/mono/bookmarkSortNameUp.svg', './/image/icon/mono/bookmarkSortRecent.svg', './/image/icon/mono/bookmarkSortRecentUp.svg', './/image/icon/mono/bookmarkSortUp.svg', './/image/icon/mono/bookmarkSortUpdated.svg', './/image/icon/mono/bookmarkSortUpdatedUp.svg', './/image/icon/mono/bookmarkTitle.svg', './/image/icon/mono/bookmarkViewCard.svg', './/image/icon/mono/bookmarkViewList.svg', './/image/icon/mono/bookmarkViewSmall.svg', './/image/icon/mono/broken.svg', './/image/icon/mono/cancel.svg', './/image/icon/mono/card.svg', './/image/icon/mono/changeFilter.svg', './/image/icon/mono/changeMarkAll.svg', './/image/icon/mono/changeNext.svg', './/image/icon/mono/changePrevious.svg', './/image/icon/mono/chat.svg', './/image/icon/mono/cicd.svg', './/image/icon/mono/cloudOutline.svg', './/image/icon/mono/cloudfullupload.svg', './/image/icon/mono/columns2.svg', './/image/icon/mono/compare.svg', './/image/icon/mono/computer.svg', './/image/icon/mono/copy.svg', './/image/icon/mono/crypto.svg', './/image/icon/mono/db.svg', './/image/icon/mono/edit.svg', './/image/icon/mono/export.svg', './/image/icon/mono/ext-auto.svg', './/image/icon/mono/ext-cs.svg', './/image/icon/mono/ext-cshtml.svg', './/image/icon/mono/ext-css.svg', './/image/icon/mono/ext-csv.svg', './/image/icon/mono/ext-file.svg', './/image/icon/mono/ext-git.svg', './/image/icon/mono/ext-html.svg', './/image/icon/mono/ext-image.svg', './/image/icon/mono/ext-ini.svg', './/image/icon/mono/ext-java.svg', './/image/icon/mono/ext-js.svg', './/image/icon/mono/ext-json.svg', './/image/icon/mono/ext-md.svg', './/image/icon/mono/ext-music.svg', './/image/icon/mono/ext-network.svg', './/image/icon/mono/ext-palette.svg', './/image/icon/mono/ext-pdf.svg', './/image/icon/mono/ext-php.svg', './/image/icon/mono/ext-python.svg', './/image/icon/mono/ext-sql.svg', './/image/icon/mono/ext-terminal.svg', './/image/icon/mono/ext-ts.svg', './/image/icon/mono/ext-video.svg', './/image/icon/mono/ext-xml.svg', './/image/icon/mono/ext-yaml.svg', './/image/icon/mono/ext-zip.svg', './/image/icon/mono/fileArchive.svg', './/image/icon/mono/folder.svg', './/image/icon/mono/folderOpen.svg', './/image/icon/mono/help.svg', './/image/icon/mono/img.svg', './/image/icon/mono/import.svg', './/image/icon/mono/incognito.svg', './/image/icon/mono/key.svg', './/image/icon/mono/link.svg', './/image/icon/mono/locked-copy.svg', './/image/icon/mono/logout.svg', './/image/icon/mono/mainmenu.svg', './/image/icon/mono/menu.svg', './/image/icon/mono/network.svg', './/image/icon/mono/panelLeftClose.svg', './/image/icon/mono/panelLeftOpen.svg', './/image/icon/mono/pause.svg', './/image/icon/mono/play.svg', './/image/icon/mono/qr.svg', './/image/icon/mono/rows2.svg', './/image/icon/mono/save.svg', './/image/icon/mono/saveLocal.svg', './/image/icon/mono/scan.svg', './/image/icon/mono/seachbookmark.svg', './/image/icon/mono/search.svg', './/image/icon/mono/searchcontent.svg', './/image/icon/mono/setting.svg', './/image/icon/mono/share.svg', './/image/icon/mono/sort.svg', './/image/icon/mono/ssh.svg', './/image/icon/mono/user.svg', './/image/icon/mono/viewerHistory.svg', './/image/icon/mono/viewerHome.svg', './/image/icon/mono/viewerQuickOpen.svg', './/image/icon/mono/wsl.svg', './/image/illustration/bookmark/open.svg', './/image/illustration/bookmark/return.svg', './/image/illustration/bookmark/share.svg', './/image/illustration/bookmark/type-note.svg', './/image/illustration/bookmark/type-url.svg', './/js/account-storage.js', './/js/base.js', './/js/calculator.js', './/js/calendar.js', './/js/clipboard.js', './/js/colorpicker.js', './/js/counterup.js', './/js/crypto-export.js', './/js/diff.js', './/js/drive-share.js', './/js/floating-panel.js', './/js/guard.js', './/js/guest-diff-collection.js', './/js/guest-diff-data.js', './/js/guest-diff-panel.js', './/js/icon.js', './/js/md.js', './/js/nicescroll.js', './/js/priority-sort-dialog.js', './/js/sw.js', './/js/switch.js', './/js/theme.js', './/js/tooltip.js', './/libs/atom-one-dark.min.css', './/libs/atom-one-light.min.css', './/libs/codemirror.min.css', './/libs/codemirror.min.js', './/libs/fflate.umd.js', './/libs/highlight.11.9.0.min.js', './/libs/highlightjs-line-numbers.min.js', './/libs/jsQR.1.4.0.js', './/libs/marked.15.0.12.min.js', './/libs/mermaid.min.js', './/libs/mode/clike/clike.min.js', './/libs/mode/css/css.min.js', './/libs/mode/htmlmixed/htmlmixed.min.js', './/libs/mode/javascript/javascript.min.js', './/libs/mode/markdown/markdown.min.js', './/libs/mode/properties/properties.js', './/libs/mode/python/python.min.js', './/libs/mode/shell/shell.min.js', './/libs/mode/sql/sql.min.js', './/libs/mode/xml/xml.min.js', './/libs/mode/yaml/yaml.min.js', './/libs/purify.min.js', './/libs/qrcode.min.js', './/libs/theme/eclipse.min.css', './/libs/theme/material-darker.min.css', './/libs/zxing-wasm.js', './/libs/zxing.0.21.3.min.js', './/md/generated/about-data.js', './/md/generated/bookmark-help-data.js', './/md/generated/card-help-data.js', './/md/generated/img-help-data.js', './/md/generated/qr-help-data.js', './/md/generated/viewer-help-data.js', './/modules/card/chat.js', './/modules/card/crypto.js', './/modules/guide.js', './/plugins/_base/about.js', './/plugins/_base/developer.js', './/plugins/_base/google-drive.js', './/plugins/_base/setting.js', './/plugins/bookmark/add.js', './/plugins/bookmark/data.js', './/plugins/bookmark/editor.js', './/plugins/bookmark/export.js', './/plugins/bookmark/guest.js', './/plugins/bookmark/help.js', './/plugins/bookmark/icons.js', './/plugins/bookmark/import.js', './/plugins/bookmark/index.js', './/plugins/bookmark/quick-results.js', './/plugins/bookmark/search.js', './/plugins/bookmark/searchcontent.js', './/plugins/bookmark/setting.js', './/plugins/bookmark/sort.js', './/plugins/card/export.js', './/plugins/card/flipbook.js', './/plugins/card/help.js', './/plugins/card/import.js', './/plugins/card/index.js', './/plugins/card/setting.js', './/plugins/card/share.js', './/plugins/card/sort.js', './/plugins/card/totp.js', './/plugins/img/export.js', './/plugins/img/help.js', './/plugins/img/import.js', './/plugins/img/index.js', './/plugins/img/sort.js', './/plugins/network/help.js', './/plugins/network/index.js', './/plugins/qr/help.js', './/plugins/qr/index.js', './/plugins/qr/scan.js', './/plugins/qr/sort.js', './/plugins/viewer/archive.js', './/plugins/viewer/help.js', './/plugins/viewer/index.js', './/plugins/viewer/media.js', './/plugins/viewer/search.js', './/plugins/viewer/setting.js', './/plugins/viewer/text.js'];

// Older pages cannot display the waiting-worker prompt.
async function upgradeLegacyUpdateClient() {
  if (!self.registration.active) return;
  const bootstrapUrl = new URL('js/sw.js', self.registration.scope).href;
  for (const name of await caches.keys()) {
    if (name === CACHE_NAME) continue;
    const cache = await caches.open(name);
    const previous = await cache.match(bootstrapUrl);
    if (!previous) continue;
    if (!(await previous.text()).includes('site-update-notice')) await self.skipWaiting();
    return;
  }
}

// 安裝階段：快取核心檔案，等待使用者切換
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(FILES.map(url => new Request(url, { cache: 'reload' }))))
      .then(upgradeLegacyUpdateClient)
  );
});

self.addEventListener('message', event => {
  if (event.data?.type === 'SITE_INFO') event.ports[0]?.postMessage({version: SITE_VERSION, cache: CACHE_NAME});
  if (event.data?.type === 'SITE_REFRESH') {
    event.waitUntil((async () => {
      try {
        const cache = await caches.open(CACHE_NAME);
        await cache.addAll(FILES.map(url => new Request(url, {cache:'reload'})));
        event.ports[0]?.postMessage({ok:true});
      } catch (error) { event.ports[0]?.postMessage({error:String(error)}); }
    })());
  }
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});

// 啟動階段：清除非當前版號的所有舊快取
self.addEventListener('activate', event => {
  event.waitUntil(
    Promise.all([
      clients.claim(),
      caches.keys().then(keys =>
        Promise.all(
          keys.filter(key => key !== CACHE_NAME && key.startsWith('site3-'))
              .map(key => caches.delete(key))
        )
      )
    ])
  );
});

// 攔截請求：快取優先，沒有才走網路並寫入快取
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin ||
      request.cache === 'no-store' || request.headers.has('Authorization')) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(cache => cache.match(request)).then(res => {
      if (res) {
        return res;
      }
      return fetch(event.request).then(response => {
        if (!response || response.status !== 200) return response;
        
        const responseClone = response.clone();
        caches.open(CACHE_NAME).then(cache => {
          cache.put(event.request, responseClone);
        });
        return response;
      });
    })
  );
});

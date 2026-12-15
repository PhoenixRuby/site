{
  const serviceWorker = navigator.serviceWorker;
  const workerUrl = new URL('./service-worker.js', document.baseURI);
  const scopeUrl = new URL('./', workerUrl).href;
  function bounded(promise, ms, label) {
    let timer;
    return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(label + '逾時')), ms); })]).finally(() => clearTimeout(timer));
  }
  async function serverSource() {
    const response = await fetch(workerUrl, {cache:'no-store', signal: AbortSignal.timeout(15000)});
    if (!response.ok) throw new Error('HTTP '+response.status);
    return response.text();
  }
  async function fallbackRefresh() {
    // Verify connectivity before removing cached resources. Never touch user storage.
    const page = await fetch(location.href, {cache:'no-store', signal: AbortSignal.timeout(15000)});
    if (!page.ok) throw new Error('HTTP '+page.status);
    if (globalThis.caches) {
      for (const name of await caches.keys()) {
        if (!name.startsWith('site3-')) continue;
        const cache = await caches.open(name);
        for (const request of await cache.keys()) {
          if (request.url.startsWith(scopeUrl)) await cache.delete(request);
        }
      }
    }
    location.reload();
  }
  let controller = serviceWorker?.controller;
  let registration;
  let updateReady = false;
  let requestedUpdate = false;
  let notice;
  const initialWorker = controller;
  let pageVersion = initialWorker ? ask(initialWorker,'SITE_INFO',3000).then(info=>info.version).catch(()=>null) : null;
  let versionRequest = 0;
  async function updateNoticeVersions() {
    const request = ++versionRequest;
    const target = registration?.waiting || (updateReady ? controller : null);
    if (!target) return;
    const [oldVersion,newVersion] = await Promise.all([pageVersion,ask(target,'SITE_INFO',3000).then(info=>info.version).catch(()=>null)]);
    if (request !== versionRequest || !notice) return;
    const line = notice.querySelector('.site-update-versions');
    line.hidden = !newVersion;
    line.textContent = newVersion ? (oldVersion ? `v${oldVersion} → v${newVersion}` : `新版 v${newVersion}`) : '';
  }

  function showUpdate() {
    if (notice) { updateNoticeVersions(); return; }
    notice = document.createElement('aside');
    notice.className = 'site-update-notice';
    const message = document.createElement('span');
    message.setAttribute('role', 'status');
    message.textContent = '有新版本可用';
    const versions = document.createElement('small');
    versions.className = 'site-update-versions';
    versions.hidden = true;
    message.append(versions);
    const reload = document.createElement('button');
    reload.type = 'button';
    reload.textContent = '重新整理';
    reload.addEventListener('click', () => {
      if (updateReady) {
        location.reload();
      } else if (registration?.waiting) {
        requestedUpdate = true;
        reload.disabled = true;
        registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    });
    notice.append(message, reload);
    updateNoticeVersions();
    if (document.body) document.body.append(notice);
    else document.addEventListener('DOMContentLoaded', () => document.body.append(notice), { once: true });
  }

  serviceWorker?.addEventListener('controllerchange', () => {
    const previous = controller;
    controller = serviceWorker.controller;
    if (!previous && controller && !pageVersion) pageVersion = ask(controller,'SITE_INFO',3000).then(info=>info.version).catch(()=>null);
    if (!previous || !controller || previous === controller) return;
    if (requestedUpdate) {
      location.reload();
      return;
    }
    updateReady = true;
    showUpdate();
  });

  function ask(worker, type, timeout = 15000) {
    return new Promise((resolve, reject) => {
      if (!worker) return reject(new Error('SW 尚未接管'));
      const channel = new MessageChannel();
      const timer = setTimeout(() => { channel.port1.close(); reject(new Error('SW 回應逾時')); }, timeout);
      channel.port1.onmessage = ({data}) => { clearTimeout(timer); channel.port1.close(); data.error ? reject(new Error(data.error)) : resolve(data); };
      worker.postMessage({type}, [channel.port2]);
    });
  }
  async function check() {
    const source = await serverSource();
    const version = source.match(/const\s+SITE_VERSION\s*=\s*['"]([^'"]+)['"]/);
    const cache = source.match(/const\s+CACHE_NAME\s*=\s*['"]([^'"]+)['"]/);
    if (!cache) throw new Error('無法辨識伺服器版本');
    if (registration) await bounded(registration.update(), 20000, '檢查更新');
    return {version:version?.[1] || cache[1], cache:cache[1]};
  }
  globalThis.SiteUpdate = {
    info: () => ask(serviceWorker?.controller, 'SITE_INFO', 3000), check,
    async refresh() {
      // A legacy worker may never answer SITE_INFO/SITE_REFRESH.
      await serverSource();
      try {
        if (!registration && serviceWorker) registration = await bounded(serviceWorker.register(workerUrl, {updateViaCache:'none'}), 15000, '註冊更新服務');
        if (registration) await bounded(registration.update(), 20000, '檢查更新');
        const installing = registration?.installing;
        if (installing) await bounded(new Promise((resolve, reject) => {
          const state = () => {
            if (!['installed','activated','redundant'].includes(installing.state)) return;
            installing.removeEventListener('statechange', state);
            installing.state === 'redundant' ? reject(new Error('新版安裝失敗')) : resolve();
          };
          installing.addEventListener('statechange', state); state();
        }), 45000, '新版安裝');
        if (registration?.waiting) {
          const waiting = registration.waiting;
          await bounded(new Promise((resolve, reject) => {
            const state = () => {
              if (!['activated','redundant'].includes(waiting.state)) return;
              waiting.removeEventListener('statechange', state);
              waiting.state === 'activated' ? resolve() : reject(new Error('新版啟用失敗'));
            };
            waiting.addEventListener('statechange', state);
            waiting.postMessage({type:'SKIP_WAITING'}); state();
          }), 15000, '新版啟用');
        }
        const active = serviceWorker?.controller;
        await ask(active, 'SITE_INFO', 3000);
        await ask(active, 'SITE_REFRESH', 45000);
        location.reload();
      } catch (error) {
        console.warn('更新服務無法完成刷新，改用本站資源快取刷新。', error);
        await bounded(fallbackRefresh(), 20000, '替代刷新');
      }
    }
  };

  serviceWorker?.register('./service-worker.js', {updateViaCache: 'none'}).then(result => {
    registration = result;
    const checkWaiting = () => {
      if (registration.waiting && serviceWorker.controller) showUpdate();
    };
    const observeInstall = worker => {
      if (!worker) return;
      worker.addEventListener('statechange', checkWaiting);
      checkWaiting();
    };
    registration.addEventListener('updatefound', () => observeInstall(registration.installing));
    observeInstall(registration.installing);
    checkWaiting();
  }).catch(error => console.warn('無法註冊網站更新服務。', error));
}

if ('serviceWorker' in navigator) {
  const serviceWorker = navigator.serviceWorker;
  let controller = serviceWorker.controller;
  let registration;
  let updateReady = false;
  let requestedUpdate = false;
  let notice;

  function showUpdate() {
    if (notice) return;
    notice = document.createElement('aside');
    notice.className = 'site-update-notice';
    const message = document.createElement('span');
    message.setAttribute('role', 'status');
    message.textContent = '有新版本可用';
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
    if (document.body) document.body.append(notice);
    else document.addEventListener('DOMContentLoaded', () => document.body.append(notice), { once: true });
  }

  serviceWorker.addEventListener('controllerchange', () => {
    const previous = controller;
    controller = serviceWorker.controller;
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
    if (!registration) throw new Error('SW 尚未註冊');
    const response = await fetch(registration.active?.scriptURL || './service-worker.js', {cache:'no-store'});
    if (!response.ok) throw new Error('HTTP '+response.status);
    const source = await response.text();
    const version = source.match(/const\s+SITE_VERSION\s*=\s*['"]([^'"]+)['"]/);
    const cache = source.match(/const\s+CACHE_NAME\s*=\s*['"]([^'"]+)['"]/);
    if (!cache) throw new Error('無法辨識伺服器版本');
    await registration.update();
    return {version:version?.[1] || cache[1], cache:cache[1]};
  }
  globalThis.SiteUpdate = {
    info: () => ask(serviceWorker.controller, 'SITE_INFO'), check,
    async refresh() {
      await check();
      const installing = registration.installing;
      if (installing) await new Promise((resolve,reject) => {
        const timer = setTimeout(() => reject(new Error('新版安裝逾時')), 120000);
        const state = () => { if (['installed','activated','redundant'].includes(installing.state)) { clearTimeout(timer); installing.removeEventListener('statechange',state); installing.state === 'redundant' ? reject(new Error('新版安裝失敗')) : resolve(); } };
        installing.addEventListener('statechange',state); state();
      });
      if (registration.waiting) {
        requestedUpdate = true;
        registration.waiting.postMessage({type:'SKIP_WAITING'});
        return;
      }
      await ask(serviceWorker.controller, 'SITE_REFRESH', 120000);
      location.reload();
    }
  };

  serviceWorker.register('./service-worker.js', {updateViaCache: 'none'}).then(result => {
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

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

  serviceWorker.register('./service-worker.js').then(result => {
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

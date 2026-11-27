// Each module supplies its own snapshot projection and keeps its persisted data format.
function createDriveShare({
  storageKey, format, filePrefix, payloadKey, idKey,
  assignIds, findItem, snapshot, validateSnapshot
}) {
    const mime = 'application/json';
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const itemLabels = { link: '網址', user: '帳號', key: '金鑰', totp: 'TOTP 種子', db: 'DB', ssh: 'SSH' };
    const encode = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const decode = value => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const drive = () => window.plugins['google-drive'];
    const filePath = id => 'drive/v3/files/' + encodeURIComponent(id);
    const json = body => ({ headers: { 'Content-Type': mime }, body: JSON.stringify(body) });
    const checked = new Map();
    let checkedAccount;
    function receivedStatus(id) {
      return checkedAccount === drive().getShareAccount() ? checked.get(id) : undefined;
    }

    function rememberReceived(client, id, info) {
      client.assertAccount();
      const account = drive().getShareAccount();
      if (account !== checkedAccount) {
        checked.clear();
        checkedAccount = account;
      }
      const previous = checked.get(id);
      checked.set(id, info);
      if (!previous || previous.version !== info.version || previous.error !== info.error) {
        window.dispatchEvent(new Event(storageKey + ':received'));
      }
    }
    const pendingFallback = new Map();
    function pendingFiles() {
      const key = storageKey + ':' + drive().getShareAccount();
      try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')); }
      catch { return new Set(pendingFallback.get(key)); }
    }

    function setPending(fileIds, value) {
      const key = storageKey + ':' + drive().getShareAccount();
      const files = pendingFiles();
      for (const id of fileIds) {
        if (value) files.add(id);
        else files.delete(id);
      }
      pendingFallback.set(key, files);
      try { localStorage.setItem(key, JSON.stringify([...files])); }
      catch { /* Retry in this page when browser storage is unavailable. */ }
    }

    let localQueue = Promise.resolve();
    let refreshTimer;

    function registry() {
      const raw = AccountStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : { sent: [], received: [] };
    }

    async function changeRegistry(client, change) {
      await AccountStorage.updateEntries(() => {
        client.assertAccount();
        const state = registry();
        change(state);
        return [[storageKey, JSON.stringify(state)]];
      }, { deferDriveSync: true });
    }

    function run(client, work) {
      const account = drive().getShareAccount();
      const action = () => {
        client.assertAccount();
        return work();
      };
      const result = localQueue.then(() => navigator.locks
        ? navigator.locks.request('site-share:' + storageKey + ':' + account, action)
        : action());
      localQueue = result.catch(() => {});
      return result;
    }

    function authorized(action) {
      if (!AccountStorage.isActive() || !drive().getShareAccount()) {
        showToast('請先登入 Google Drive，再使用分享功能。');
        return;
      }
      const client = drive().getShareClient();
      if (client) return action(client);
      drive().authorizeShares(() => {
        const renewed = drive().getShareClient();
        if (renewed) return action(renewed);
        showToast('請允許 Google Drive 的檔案存取權限。');
      });
    }

    async function shareKey(secret) {
      if (!/^[A-Za-z0-9_-]{43}$/.test(secret)) throw new Error('解鎖碼格式不正確。');
      return crypto.subtle.importKey('raw', decode(secret), 'AES-GCM', false, ['encrypt', 'decrypt']);
    }

    async function seal(value, secret) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await shareKey(secret),
        encoder.encode(JSON.stringify(value)));
      // The ciphertext may contain a large snapshot, so encode it in chunks.
      const bytes = new Uint8Array(data);
      let binary = '';
      for (let offset = 0; offset < bytes.length; offset += 8192) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
      }
      return { format, iv: encode(iv), data: btoa(binary) };
    }

    async function load(client, id, secret) {
      const envelope = await client.request(filePath(id) + '?alt=media');
      if (envelope?.format !== format || typeof envelope.data !== 'string' ||
          typeof envelope.iv !== 'string') throw new Error('這個檔案不是目前模組的分享檔。');
      const key = await shareKey(secret);
      let plain;
      try {
        plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decode(envelope.iv) }, key,
          Uint8Array.from(atob(envelope.data), c => c.charCodeAt(0)));
      } catch {
        throw new Error('無法解密分享檔，請確認解鎖碼是否對應此檔案。');
      }
      try {
        const value = JSON.parse(decoder.decode(plain));
        if (!Number.isSafeInteger(value.version) || value.version < 1 ||
            !validateSnapshot(value[payloadKey])) throw new Error();
        return value;
      } catch {
        throw new Error('已解鎖，但分享檔的內容格式不正確。');
      }
    }

    async function createFile(client, envelope) {
      const boundary = 'site-share-' + crypto.randomUUID();
      const name = filePrefix + '-' + crypto.randomUUID().slice(0, 8) + '.json';
      const part = (type, value) => '--' + boundary + '\r\nContent-Type: ' + type +
        '\r\n\r\n' + JSON.stringify(value) + '\r\n';
      const file = await client.request('upload/drive/v3/files?uploadType=multipart&fields=id,name', {
        method: 'POST',
        headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
        body: part(mime, { name, mimeType: mime, appProperties: { siteShareFormat: format } }) +
          part(mime, envelope) + '--' + boundary + '--'
      });
      if (!file.id) throw new Error('Drive 未回傳分享檔識別碼。');
      return file;
    }

    async function permission(client, entry) {
      const result = await client.request(filePath(entry.fileId) +
        '/permissions?fields=nextPageToken,permissions(id,emailAddress,type,role)&pageSize=100');
      return result.permissions?.find(p => p.type === 'user' && p.role === 'reader' &&
        p.emailAddress?.toLowerCase() === entry.email);
    }

    async function listPages(client, path, params, key) {
      const query = new URLSearchParams(params);
      const rows = [];
      let pageToken;
      do {
        if (pageToken) query.set('pageToken', pageToken);
        const page = await client.request(path + '?' + query);
        rows.push(...(page[key] ?? []));
        pageToken = page.nextPageToken;
      } while (pageToken);
      return rows;
    }

    async function listReceivedFiles(client) {
      const prefix = (filePrefix + '-').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      const files = await listPages(client, 'drive/v3/files', {
        q: "trashed = false and sharedWithMe and mimeType = 'application/json' and (appProperties has { key='siteShareFormat' and value='" +
          format + "' } or name contains '" + prefix + "')",
        fields: 'nextPageToken,files(id,name,appProperties)', orderBy: 'modifiedTime desc', pageSize: '100'
      }, 'files');
      return files.filter(file => file.appProperties?.siteShareFormat === format ||
        (file.name?.startsWith(filePrefix + '-') && /^[a-f0-9]{8}\.json$/i.test(file.name.slice(filePrefix.length + 1))));
    }

    function sameRecipient(entry, access) {
      return Boolean((entry.permissionId && entry.permissionId === access.id) ||
        (entry.email && entry.email.toLowerCase() === access.emailAddress?.toLowerCase()));
    }

    async function listSent(client, cloudEntries = [], { reconcile = false } = {}) {
      const prefix = (filePrefix + '-').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      const files = await listPages(client, 'drive/v3/files', {
        q: "trashed = false and 'me' in owners and mimeType = 'application/json' and (appProperties has { key='siteShareFormat' and value='" +
          format + "' } or name contains '" + prefix + "')",
        fields: 'nextPageToken,files(id,name,appProperties)', pageSize: '100'
      }, 'files');
      const local = registry().sent;
      const checked = new Map();
      const entries = [];
      const isShareFile = file => file.appProperties?.siteShareFormat === format ||
        (file.name?.startsWith(filePrefix + '-') && /^[a-f0-9]{8}\.json$/i.test(file.name.slice(filePrefix.length + 1)));

      if (reconcile) {
        const listed = new Set(files.map(file => file.id));
        for (const id of new Set([...local, ...cloudEntries].filter(entry => !entry.revoked).map(entry => entry.fileId))) {
          if (!id || listed.has(id)) continue;
          // An omitted list result does not establish that access has been revoked.
          try {
            const file = await client.request(filePath(id) +
              '?fields=id,name,appProperties,trashed,ownedByMe');
            if (file.ownedByMe && isShareFile(file)) {
              if (file.trashed) checked.set(id, []);
              else files.push(file);
            }
          } catch (error) {
            if (error.status !== 404) throw error;
          }
        }
      }

      for (const file of files) {
        if (!isShareFile(file)) continue;
        const permissions = await listPages(client, filePath(file.id) + '/permissions', {
          fields: 'nextPageToken,permissions(id,emailAddress,type,role,deleted)', pageSize: '100'
        }, 'permissions');
        const recipients = permissions.filter(access => access.type === 'user' && access.role !== 'owner' && !access.deleted);
        checked.set(file.id, recipients);
        for (const access of recipients) {
          const onDevice = local.find(entry => !entry.revoked && entry.fileId === file.id && sameRecipient(entry, access));
          const inCloud = cloudEntries.find(entry => !entry.revoked && entry.fileId === file.id && sameRecipient(entry, access));
          const cloudIsNewer = (inCloud?.updatedAt ?? 0) > (onDevice?.updatedAt ?? 0);
          const saved = cloudIsNewer ? { ...onDevice, ...inCloud } : { ...inCloud, ...onDevice };
          entries.push({ ...saved, fileId: file.id, name: file.name,
            email: (access.emailAddress || saved.email)?.toLowerCase(), permissionId: access.id, role: access.role });
        }
        entries.push(...local.filter(entry => entry.fileId === file.id && !entry.permissionId &&
          !entry.revoked && !recipients.some(access => sameRecipient(entry, access))));
      }
      client.assertAccount();
      if (reconcile) {
        const changed = await AccountStorage.updateEntries(() => {
          client.assertAccount();
          const state = registry();
          const before = JSON.stringify(state);
          for (const entry of state.sent) {
            const recipients = checked.get(entry.fileId);
            if (!entry.revoked && entry.permissionId && recipients &&
                !recipients.some(access => sameRecipient(entry, access))) {
              entry.revoked = true;
              delete entry.secret;
            }
          }
          for (const { role, ...entry } of entries) {
            if (!role || !entry[idKey] || !entry.secret || !entry.email) continue;
            const index = state.sent.findIndex(row => row.fileId === entry.fileId &&
              sameRecipient(row, { id: entry.permissionId, emailAddress: entry.email }));
            if (index < 0) state.sent.push(entry);
            else if (!state.sent[index].revoked) state.sent[index] = entry;
          }
          const after = JSON.stringify(state);
          if (before !== after) return [[storageKey, after]];
        }, { deferDriveSync: true });
        if (changed) window.dispatchEvent(new Event(storageKey + ':sent'));
      }
      return entries;
    }

    async function grant(client, entry) {
      const existing = await permission(client, entry);
      const result = existing || await client.request(filePath(entry.fileId) +
        '/permissions?sendNotificationEmail=true&fields=id', {
        method: 'POST', ...json({ type: 'user', role: 'reader', emailAddress: entry.email })
      });
      if (!result.id) throw new Error('Drive 未回傳收件人權限識別碼。');
      await changeRegistry(client, state => {
        const current = state.sent.find(row => row.fileId === entry.fileId);
        if (current) {
          current.permissionId = result.id;
          if (!existing) {
            current.sharedAt ??= Date.now();
            current.updatedAt ??= current.sharedAt;
          }
        }
      });
      window.dispatchEvent(new Event(storageKey + ':sent'));
    }

    async function send(client, selection, email) {
      const ids = await assignIds(selection.map(row => row.item));
      const results = [];
      for (const [index, { item, fields }] of selection.entries()) {
        client.assertAccount();
        try {
          const existing = registry().sent.find(entry =>
            entry[idKey] === ids[index] && entry.email === email && !entry.revoked);
          if (existing) {
            await changeRegistry(client, state => {
              state.sent.find(entry => entry.fileId === existing.fileId).fields = fields;
            });
            if (await publish(client, ids[index], existing.fileId)) throw new Error('分享更新待重試。');
            await grant(client, existing);
            results.push({ title: item.title, [idKey]: ids[index] });
            continue;
          }
          const secret = encode(crypto.getRandomValues(new Uint8Array(32)));
          const envelope = await seal({ version: 1, [payloadKey]: snapshot(item, fields) }, secret);
          const file = await createFile(client, envelope);
          const entry = {
            [idKey]: ids[index], fileId: file.id, name: file.name, title: item.title, email, fields, secret
          };
          if (payloadKey === 'card') entry.iconChecked = true;
          try {
            await changeRegistry(client, state => state.sent.push(entry));
          } catch (error) {
            await client.request(filePath(file.id), { method: 'DELETE' }).catch(() => {});
            throw error;
          }
          await grant(client, entry);
          results.push({ title: item.title, [idKey]: ids[index] });
        } catch (error) {
          results.push({ title: item.title, [idKey]: ids[index], error: error.message });
        }
      }
      return results;
    }

    async function publish(client, id, fileId) {
      const item = findItem(id);
      if (!item) return;
      const entries = registry().sent.filter(entry => entry[idKey] === id && !entry.revoked &&
        (!fileId || entry.fileId === fileId));
      for (const entry of entries) {
        try {
          const next = snapshot(item, entry.fields);
          const current = await load(client, entry.fileId, entry.secret);
          if (JSON.stringify(current[payloadKey]) !== JSON.stringify(next)) {
            const envelope = await seal({ version: current.version + 1, [payloadKey]: next }, entry.secret);
            await client.request('upload/' + filePath(entry.fileId) + '?uploadType=media&fields=id', {
              method: 'PATCH', ...json(envelope)
            });
            await changeRegistry(client, state => {
              const saved = state.sent.find(row => row.fileId === entry.fileId);
              if (saved) saved.updatedAt = Date.now();
            });
          }
          setPending([entry.fileId], false);
        } catch {
          setPending([entry.fileId], true);
        }
      }
      const pending = pendingFiles();
      return entries.some(entry => pending.has(entry.fileId));
    }

    async function revoke(client, entry) {
      const path = filePath(entry.fileId);
      try {
        const id = entry.permissionId || (await permission(client, entry))?.id;
        if (id) await client.request(path + '/permissions/' + encodeURIComponent(id), { method: 'DELETE' });
        // This file belongs to a single item and recipient, so it can be trashed after revocation.
        if (!entry.role) await client.request(path + '?fields=id,trashed', { method: 'PATCH', ...json({ trashed: true }) });
      } catch (error) {
        if (error.status !== 404) throw error;
      }
      const matches = row => row.fileId === entry.fileId &&
        (!entry.role || sameRecipient(row, { id: entry.permissionId, emailAddress: entry.email }));
      if (!registry().sent.some(matches)) return;
      await changeRegistry(client, state => {
        for (const current of state.sent.filter(matches)) {
          current.revoked = true;
          delete current.secret;
        }
      });
      setPending([entry.fileId], false);
      window.dispatchEvent(new Event(storageKey + ':sent'));
    }

    function unreadCount() {
      if (!AccountStorage.isActive() || !drive().getShareAccount()) return 0;
      return registry().received.filter(entry => receivedStatus(entry.fileId)?.version > entry.seen).length;
    }

    async function refresh(client, fileId) {
      for (const entry of registry().received.filter(entry => !fileId || entry.fileId === fileId)) {
        try {
          const value = await load(client, entry.fileId, entry.secret);
          if (payloadKey === 'card' && entry.layoutVersion !== value.version) {
            await changeRegistry(client, state => {
              const saved = state.received.find(row => row.fileId === entry.fileId);
              if (saved) saveCardLayout(saved, value);
            });
          }
          rememberReceived(client, entry.fileId, { version: value.version, title: value[payloadKey].title,
            card: value[payloadKey] });
        } catch (error) {
          rememberReceived(client, entry.fileId, { error: error.status === 403 || error.status === 404
            ? '分享已停止或無法存取。' : error.message });
        }
      }
      renderToolbar();
    }

    async function backfillCardIcons(client) {
      if (payloadKey !== 'card') return;
      const completed = [];
      const updated = new Map();
      for (const entry of registry().sent) {
        if (entry.iconChecked || entry.revoked || !entry.permissionId || !entry.secret) continue;
        const card = findItem(entry[idKey]);
        if (!card) continue;
        try {
          const current = await load(client, entry.fileId, entry.secret);
          const icon = snapshot(card, entry.fields).icon;
          if (icon && !current.card.icon) {
            const envelope = await seal({
              ...current, version: current.version + 1, card: { ...current.card, icon }
            }, entry.secret);
            await client.request('upload/' + filePath(entry.fileId) + '?uploadType=media&fields=id', {
              method: 'PATCH', ...json(envelope)
            });
            updated.set(entry.fileId, Date.now());
          }
          completed.push(entry.fileId);
        } catch (error) {
          if (error.status === 404) completed.push(entry.fileId);
        }
      }
      if (!completed.length) return;
      const ids = new Set(completed);
      await changeRegistry(client, state => {
        for (const entry of state.sent) {
          if (ids.has(entry.fileId)) entry.iconChecked = true;
          if (updated.has(entry.fileId)) entry.updatedAt = updated.get(entry.fileId);
        }
      });
    }

    function scheduleRefresh() {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        const client = drive().getShareClient();
        if (!client || !AccountStorage.isActive()) return;
        run(client, async () => {
          const pending = pendingFiles();
          const ids = new Set(registry().sent.filter(entry => !entry.revoked && pending.has(entry.fileId))
            .map(entry => entry[idKey]));
          for (const id of ids) await publish(client, id);
          await refresh(client);
          await backfillCardIcons(client);
        }).catch(() => {});
      }, 300);
    }

    function itemSaved(id, onPending) {
      const entries = registry().sent.filter(entry => entry[idKey] === id && !entry.revoked);
      if (!entries.length) return;
      const client = drive().getShareClient();
      setPending(entries.map(entry => entry.fileId), true);
      if (!client) { onPending(); return; }
      run(client, () => publish(client, id)).then(failed => {
        if (failed) onPending();
      }).catch(onPending);
    }

    function start() {
      window.addEventListener('site-data-ready', scheduleRefresh);
      window.addEventListener('site-account-ready', scheduleRefresh);
      window.addEventListener('focus', scheduleRefresh);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') scheduleRefresh();
      });
      if (payloadKey === 'card') setInterval(() => {
        if (document.visibilityState === 'visible' && AccountStorage.isActive() &&
            (registry().received.length || pendingFiles().size)) scheduleRefresh();
      }, 30000);
      scheduleRefresh();
    }

    function saveCardLayout(entry, value) {
      const card = value[payloadKey];
      entry.layoutVersion = value.version;
      entry.layout = {
        title: card.title,
        type: typeof card.type === 'string' ? card.type : '',
        icon: typeof card.icon === 'string' ? card.icon : '',
        itemlist: card.itemlist.filter(group => Array.isArray(group?.item)).map(group => ({
          name: String(group.name ?? ''),
          item: group.item.map(item => Object.fromEntries(Object.keys(itemLabels)
            .filter(key => typeof item?.[key] === 'string' && item[key]).map(key => [key, '•'])))
        }))
      };
    }

    function saveReceived(client, fileId, secret, value) {
      const info = { title: value[payloadKey].title, version: value.version, card: value[payloadKey] };
      return changeRegistry(client, state => {
        const existing = state.received.find(entry => entry.fileId === fileId);
        if (existing) {
          existing.secret = secret;
          existing.title = info.title;
          existing.seen = info.version;
        } else {
          state.received.push({ fileId, secret, title: info.title, seen: info.version });
        }
        if (payloadKey === 'card') saveCardLayout(existing || state.received.at(-1), value);
      }).then(() => {
        rememberReceived(client, fileId, info);
        window.dispatchEvent(new Event(storageKey + ':received'));
      });
    }

    async function removeReceived(fileId, account, scope) {
      const assertAccount = () => {
        if (!AccountStorage.isActive() || account !== drive().getShareAccount() ||
            scope !== AccountStorage.localScope()) throw new Error('Google 帳號已切換。');
      };
      const client = { assertAccount };
      await run(client, async () => {
        await changeRegistry(client, state => {
          state.received = state.received.filter(entry => entry.fileId !== fileId);
        });
        assertAccount();
        if (checkedAccount === account) checked.delete(fileId);
        window.dispatchEvent(new Event(storageKey + ':received'));
        renderToolbar();
      });
    }

    return {
      registry, pendingFiles, run, authorized, grant, send, publish, revoke, listSent,
      load, unreadCount, refresh, receivedStatus,
      saveReceived, removeReceived, listReceivedFiles, itemSaved, start
    };
}

const DriveShareUI = (() => {
  function element(tag, text, parent) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    parent?.append(node);
    return node;
  }

  function button(parent, label, action, report) {
    const control = element('button', label, parent);
    control.type = 'button';
    control.className = 'btn-reset';
    control.onclick = async () => {
      control.disabled = true;
      try { await action(); }
      catch (error) { report.textContent = error.message; }
      finally { control.disabled = false; }
    };
    return control;
  }

  function createDialog(title, subtitle, fixedControls = false) {
    const dialog = element('dialog', '', document.body);
    dialog.className = 'app-dialog';
    dialog.setAttribute('aria-label', title);
    const panel = element('div', '', dialog);
    panel.className = 'app-dialog-panel-medium card-share-panel';
    const header = element('header', '', panel);
    header.className = 'app-modal-header';
    const icon = element('span', '', header);
    icon.className = 'app-modal-header-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = resolveIcon('share');
    const info = element('div', '', header);
    info.className = 'app-modal-header-info';
    const heading = element('h2', title, info);
    heading.className = 'app-modal-header-title';
    if (subtitle) element('p', subtitle, info).className = 'app-modal-header-subtitle';
    const close = () => ModalManager.closeDialog(dialog);
    const closeButton = element('button', '✕', header);
    closeButton.type = 'button';
    closeButton.className = 'app-modal-header-close';
    closeButton.setAttribute('aria-label', '關閉');
    closeButton.onclick = close;
    const controls = fixedControls ? element('div', '', panel) : null;
    if (controls) controls.className = 'card-share-fixed-controls';
    const content = element('div', '', panel);
    content.className = 'app-dialog-body card-share-content';
    dialog.addEventListener('wheel', event => {
      event.stopPropagation();
      if (!event.ctrlKey && !event.metaKey &&
          (event.target === dialog || !content.contains(event.target))) event.preventDefault();
    }, { passive: false });
    const status = element('p', '', controls || content);
    status.className = 'card-share-status';
    status.setAttribute('role', 'status');
    const body = element('div', '', content);
    const footer = element('footer', '', panel);
    footer.className = 'app-dialog-footer';
    button(footer, '關閉', close, status);
    dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
    let picking = false;
    let scrollbar;
    function show() {
      ModalManager.showDialog(dialog, close);
      if (scrollbar) scrollbar.updateScrollbar();
      else if (typeof NiceScroll === 'function') scrollbar = new NiceScroll(content);
    }
    dialog.addEventListener('close', () => {
      if (picking) return;
      scrollbar?.destroy();
      dialog.remove();
    });
    show();
    async function pick(client) {
      picking = true;
      try {
        const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
        ModalManager.closeDialog(dialog);
        await closed;
        return await client.pickFile();
      } finally {
        picking = false;
        show();
      }
    }
    return { body, controls, status, dialog, footer, pick };
  }

  function showReceived(service, { payloadKey, preview, initialId, updatedEvent }) {
    const { registry, run, authorized, refresh, receivedStatus, saveReceived, load } = service;
    const { body, status, dialog, footer, pick } = createDialog('收到的分享');
    dialog.classList.add('card-receive-dialog');
    const layout = element('div', '', body);
    layout.className = 'card-receive-layout';
    const sidebar = element('aside', '', layout);
    element('h3', '分享卡片', sidebar);
    const list = element('div', '', sidebar);
    list.className = 'card-receive-list';
    const detail = element('div', '', layout);
    detail.className = 'card-receive-detail';
    const previewArea = element('div', '', detail);
    const unlock = element('div', '', detail);
    unlock.className = 'card-receive-unlock';
    unlock.hidden = true;
    const account = window.plugins['google-drive'].getShareAccount();
    let selectedId = initialId || registry().received[0]?.fileId;
    const drafts = new Map();
    let pendingFile;
    const driveFiles = new Map();
    let shown;
    const loading = new Map();
    function closeUnlock() {
      pendingFile = undefined;
      unlock.hidden = true;
      unlock.replaceChildren();
      previewArea.hidden = false;
    }
    function action(work) {
      return authorized(client => run(client, async () => {
        if (dialog.open) await work(client);
      }).catch(error => { status.textContent = error.message; }));
    }
    async function openFile(client, id, name) {
      if (!id || !dialog.open) return;
      status.textContent = '';
      const accepted = registry().received.find(entry => entry.fileId === id);
      if (accepted) {
        selectedId = id;
        closeUnlock();
        beginView(accepted);
        await view(client, accepted);
        return;
      }
      client.assertAccount();
      pendingFile = { fileId: id, title: name || '分享檔' };
      driveFiles.set(id, pendingFile);
      selectedId = id;
      previewArea.replaceChildren();
      shown = undefined;
      previewArea.hidden = true;
      unlock.hidden = false;
      unlock.replaceChildren();
      element('h3', '解鎖分享卡片', unlock);
      element('p', '請輸入對應「' + pendingFile.title + '」的解鎖碼。', unlock);
      const form = element('form', '', unlock);
      const field = element('label', '分享解鎖碼', form);
      const secret = element('input', '', field);
      secret.type = 'password';
      secret.autocomplete = 'off';
      const actions = element('div', '', form);
      actions.className = 'card-receive-unlock-actions';
      const submit = button(actions, '解鎖並預覽', () => {
        const code = secret.value.trim();
        if (!/^[A-Za-z0-9_-]{43}$/.test(code)) throw new Error('請輸入有效的分享解鎖碼。');
        return action(async currentClient => {
          const value = await load(currentClient, id, code);
          if (!dialog.open || !secret.isConnected) return;
          status.textContent = '';
          drafts.set(id, { fileId: id, title: value[payloadKey].title, code, value });
          selectedId = id;
          closeUnlock();
          draw();
        });
      }, status);
      submit.className = 'btn-confirm';
      form.onsubmit = event => { event.preventDefault(); if (!submit.disabled) submit.click(); };
      const back = button(actions, '返回清單', () => {
        status.textContent = '';
        closeUnlock();
        draw();
      }, status);
      actions.insertBefore(back, submit);
      draw();
      secret.focus();
    }
    async function refreshFiles(client, refreshCards = true) {
      if (refreshCards) await refresh(client);
      const files = await service.listReceivedFiles(client);
      client.assertAccount();
      driveFiles.clear();
      for (const file of files) driveFiles.set(file.id, { fileId: file.id, title: file.name });
      if (pendingFile) driveFiles.set(pendingFile.fileId, pendingFile);
      draw();
    }
    const choose = button(footer, '授權其他分享檔（Google）', () =>
      action(async client => {
        const file = await pick(client);
        if (file) await openFile(client, file.id, file.name);
      }), status);
    const update = button(footer, '檢查更新', () => action(refreshFiles), status);
    update.className = 'btn-confirm';

    async function view(client, entry) {
      const id = entry.fileId;
      try {
        await refresh(client, id);
        const info = receivedStatus(id);
        if (info?.card && info.version > entry.seen && selectedId === id) {
          await saveReceived(client, id, entry.secret, { version: info.version, [payloadKey]: info.card });
        }
      } finally {
        const count = loading.get(id);
        if (count > 1) loading.set(id, count - 1);
        else loading.delete(id);
        if (dialog.open) draw();
      }
    }

    function beginView(entry) {
      const id = entry.fileId;
      loading.set(id, (loading.get(id) ?? 0) + 1);
      draw();
    }

    function draw() {
      if (!AccountStorage.isActive() || account !== window.plugins['google-drive'].getShareAccount()) {
        ModalManager.closeDialog(dialog);
        return;
      }
      list.replaceChildren();
      const entries = [...drafts.values(), ...registry().received.filter(entry => !drafts.has(entry.fileId))];
      const listed = new Set(entries.map(entry => entry.fileId));
      entries.push(...[...driveFiles.values()].filter(entry => !listed.has(entry.fileId)));
      if (!entries.length) element('p', '目前沒有收到的分享。', list);
      const selected = entries.find(entry => entry.fileId === selectedId) || entries[0];
      selectedId = selected?.fileId;
      for (const entry of entries) {
        const locked = driveFiles.get(entry.fileId) === entry;
        const draft = drafts.get(entry.fileId);
        const info = receivedStatus(entry.fileId);
        const tile = button(list, '', () => {
          if (entry === pendingFile) {
            unlock.querySelector('input')?.focus();
            return;
          }
          if (locked) return action(client => openFile(client, entry.fileId, entry.title));
          status.textContent = '';
          closeUnlock();
          selectedId = entry.fileId;
          if (entry === draft) return draw();
          if (!window.plugins['google-drive'].getShareClient()) {
            return action(client => {
              beginView(entry);
              return view(client, entry);
            });
          }
          beginView(entry);
          return action(client => view(client, entry));
        }, status);
        tile.className = 'card-received-tile';
        tile.setAttribute('aria-pressed', String(entry === selected));
        element('strong', info?.title || entry.title, tile);
        const type = (entry === draft ? draft.value[payloadKey] : info?.card)?.type;
        element('span', locked ? '尚未解鎖' : entry === draft ? '尚未加入' :
          info?.version > entry.seen ? '有更新' : type || '唯讀分享', tile);
      }
      if (!unlock.hidden) return;
      const draft = drafts.get(selectedId);
      const isDraft = selected && selected === draft;
      const waiting = loading.has(selectedId);
      const connected = Boolean(window.plugins['google-drive'].getShareClient());
      const info = !waiting && connected && selected && receivedStatus(selected.fileId);
      const value = isDraft ? draft.value[payloadKey] : info?.card;
      const key = JSON.stringify([selectedId, Boolean(isDraft), waiting, isDraft ? draft.value.version : info?.version, info?.error]);
      if (key === shown) return;
      shown = key;
      previewArea.replaceChildren();
      if (value) preview(previewArea, value);
      else element('p', info?.error || (driveFiles.get(selectedId) === selected && selected
        ? '點選左側分享檔以輸入解鎖碼。'
        : selected ? (connected ? '正在讀取分享卡片…' : '請按「檢查更新」重新連線。') : '按「檢查更新」載入左側清單。首次使用的檔案可按「授權其他分享檔（Google）」。'), previewArea);
      if (isDraft) button(previewArea, '加入收到的分享', () => action(async client => {
        if (drafts.get(selected.fileId) !== selected) return;
        await saveReceived(client, selected.fileId, selected.code, selected.value);
        drafts.delete(selected.fileId);
        status.textContent = '已加入收到的分享。';
        draw();
        renderToolbar();
      }), status).className = 'btn-confirm';
    }
    const controller = new AbortController();
    if (updatedEvent) window.addEventListener(updatedEvent, draw, { signal: controller.signal });
    window.addEventListener('site-account-ready', draw, { signal: controller.signal });
    dialog.addEventListener('close', () => {
      if (dialog.isConnected) return;
      controller.abort();
    });
    const initial = registry().received.find(entry => entry.fileId === selectedId);
    if (initial && window.plugins['google-drive'].getShareClient()) {
      beginView(initial);
      void action(async client => {
        await view(client, initial);
        if (dialog.open) await refreshFiles(client, false);
      });
    } else {
      draw();
      if (window.plugins['google-drive'].getShareClient()) void action(refreshFiles);
    }
  }

  return { element, button, createDialog, showReceived };
})();

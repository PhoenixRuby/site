(() => {
  'use strict';

  const itemLabels = { link: '網址', user: '帳號', key: '金鑰', totp: 'TOTP 種子', db: 'DB', ssh: 'SSH' };
  const entryLabels = { crypto: 'Crypto', chat: 'Chat', wsl: 'WSL Guide', cicd: 'CI/CD Guide' };

  function shareableFields(item) {
    const guide = item?.guide || (item?.modal === 'wsl' || item?.modal === 'cicd' ? item.modal : '');
    if (guide) return guide === 'wsl' || guide === 'cicd' ? { guide } : {};
    if (item?.modal) return ['chat','crypto'].includes(item.modal) ? { modal: item.modal } : {};
    return Object.fromEntries(Object.keys(itemLabels)
      .filter(field => typeof item?.[field] === 'string' && item[field])
      .map(field => [field, item[field]]));
  }

  const cards = () => window.plugins.card.getShareCards();
  const { element, button, createDialog, showReceived } = DriveShareUI;
  const share = createDriveShare({
    storageKey: 'card_share_registry_v1',
    format: 'site-card-share-v1',
    filePrefix: '卡片分享',
    payloadKey: 'card',
    idKey: 'cardId',
    assignIds: selected => window.plugins.card.assignShareIds(selected),
    findItem(id) {
      const matches = cards().filter(card => card._cardShareId === id);
      return matches.length === 1 ? matches[0] : null;
    },
    snapshot,
    validateSnapshot: card => typeof card?.title === 'string' && Array.isArray(card.itemlist)
  });
  const { registry, pendingFiles, run, authorized, grant, send, publish, revoke, listSent, unreadCount, itemSaved, start } = share;

  const draftIds = new WeakMap();

  function sharedIcon(icon) {
    if (typeof icon !== 'string') return '';
    return /^(?:[\p{L}\p{N}_ -]+|data:image\/(?:png|jpe?g|gif|webp|avif|bmp|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/]+={0,2})$/iu.test(icon)
      ? icon : '';
  }

  function shareItemId(item) {
    if (item._cardShareItemId) return item._cardShareItemId;
    if (!draftIds.has(item)) draftIds.set(item, crypto.randomUUID());
    return draftIds.get(item);
  }

  function snapshot(card, fields) {
    const selected = new Set(fields);
    const itemlist = (card.itemlist || []).map(group => ({
      name: String(group.name ?? ''),
      item: (group.item || []).flatMap(item => {
        const id = item._cardShareItemId || draftIds.get(item);
        return Object.entries(shareableFields(item)).flatMap(([field, value]) => {
          const chosen = selected.has(field) || (!item._hidden && id && selected.has(id + ':' + field));
          return chosen ? [{ [field]: value }] : [];
        });
      })
    })).filter(group => group.item.length);
    const icon = sharedIcon(card.icon);
    return { title: String(card.title ?? ''), type: String(card.type ?? ''), ...(icon && { icon }), itemlist };
  }

  function selectCardItems(card, parent) {
    const panel = element('div', '', parent);
    panel.className = 'list-container card-share-picker';
    const main = element('div', '', panel);
    main.className = 'list-main';
    const left = element('div', '', main);
    left.className = 'list-icon';
    const icon = window.resolveIconSrc?.(card.icon);
    if (icon) {
      const image = element('img', '', left);
      image.className = 'icon-pic';
      image.alt = '';
      image.src = icon;
    }
    element('div', card.title || '未命名卡片', left).className = 'icon-title';
    if (card.type) element('div', card.type, left).dataset.type = card.type;
    const content = element('div', '', main);
    content.className = 'list-content';
    const toggles = [];

    function addToggle(parent, item, group, field, value) {
      const groupName = group.name || '未命名群組';
      const label = element('label', '', parent);
      label.className = field === 'totp' ? 'card-share-pick card-share-pick-totp' : 'card-share-pick';
      label.classList.add('has-tooltip');
      label.dataset.tooltip = groupName + ' · ' + (itemLabels[field] || entryLabels[value]);
      const input = element('input', '', label);
      input.type = 'checkbox';
      input.setAttribute('aria-label', card.title + ' · ' + label.dataset.tooltip);
      const face = element('span', '', label);
      face.className = 'card-share-pick-face';
      face.setAttribute('aria-hidden', 'true');
      if (field === 'totp') {
        face.classList.add('cm-draft-totp');
        for (let index = 0; index < 6; index++) element('span', '•', face);
      } else {
        face.innerHTML = resolveIcon(field === 'modal' || field === 'guide' ? value : field);
      }
      element('i', '✓', face).className = 'card-share-pick-mark';
      toggles.push({ group, field, selector: shareItemId(item) + ':' + field, input });
    }

    const secrets = [];
    for (const group of card.itemlist || []) {
      const groupName = group.name || '未命名群組';
      const items = (group.item || []).flatMap(item => item._hidden ? [] :
        Object.entries(shareableFields(item)).map(([field, value]) => ({ item, field, value })));
      if (!items.length) continue;
      const list = element('ul', '', content);
      list.className = 'item-group';
      list.dataset.area = groupName;
      for (const { item, field, value } of items) {
        if (field === 'totp') {
          secrets.push({ item, group });
          continue;
        }
        addToggle(element('li', '', list), item, group, field, value);
      }
      if (!list.children.length) list.remove();
    }
    for (const { item, group } of secrets) addToggle(panel, item, group, 'totp');
    if (!toggles.length) element('p', '沒有可分享的項目。', content);
    return { card, toggles, panel };
  }

  function showSend(selectedCard, previousShare, refreshPreviousList) {
    const description = '勾選要分享的項目。對同一收件人再次分享時，本次勾選會更新原有分享的欄位。';
    const { body, controls, status, dialog, footer } = createDialog(
      previousShare ? '重新分享' : selectedCard ? '管理卡片分享' : '新增分享',
      description,
      true
    );
    let selectedId = selectedCard?._cardShareId;
    const submittedIds = new Set();
    const row = element('div', '', controls);
    row.className = 'card-share-controls-row';
    const field = element('label', '收件人 Gmail ', row);
    const gmail = element('span', '', field);
    gmail.className = 'card-share-gmail';
    const email = element('input', '', gmail);
    email.type = 'text';
    email.inputMode = 'email';
    email.required = true;
    email.autocomplete = 'off';
    email.autocapitalize = 'none';
    email.spellcheck = false;
    email.placeholder = 'name';
    const domain = '@gmail.com';
    if (previousShare) {
      email.value = previousShare.email.replace(/@gmail\.com$/i, '');
      email.readOnly = true;
    }
    const suffix = element('span', domain, gmail);
    suffix.setAttribute('aria-hidden', 'true');
    const normalizeGmail = () => {
      const account = email.value.trim().replace(/@gmail\.com$/i, '');
      email.setCustomValidity(account && !/^[a-z0-9]+(?:\.[a-z0-9]+)*(?:\+[a-z0-9._-]+)?$/i.test(account)
        ? '請輸入 Gmail 帳號或完整的 @gmail.com 地址。' : '');
      return account.toLowerCase();
    };
    let filter;
    if (!selectedCard) {
      filter = element('input', '', controls);
      filter.className = 'card-share-filter';
      filter.type = 'search';
      filter.placeholder = '搜尋名稱、環境、群組或模組…';
      filter.setAttribute('aria-label', filter.placeholder);
    }
    const cardList = element('div', '', body);
    cardList.className = selectedCard ? 'card-share-picker-stage' : 'card-share-picker-grid';
    if (!selectedCard) dialog.classList.add('card-share-batch-dialog');
    const choices = (selectedCard ? [selectedCard] : cards()).map(card => selectCardItems(card, cardList));
    if (selectedCard && previousShare?.fields) {
      const fields = new Set(previousShare.fields);
      for (const toggle of choices[0].toggles) {
        toggle.input.checked = fields.has(toggle.selector) || fields.has(toggle.field);
      }
    }
    if (filter) {
      const empty = element('p', '找不到符合的卡片。', body);
      const searchable = choices.map(({ card, panel }) => ({
        panel,
        text: [card.title, card.type, ...(card.itemlist || []).flatMap(group => [
          group.name, ...(group.item || []).filter(item => !item._hidden).flatMap(item => [item.modal, item.guide])
        ])].filter(Boolean).join(' ').toLowerCase()
      }));
      function applyFilter() {
        const words = filter.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
        let visible = 0;
        for (const { panel, text } of searchable) {
          panel.hidden = !words.every(word => text.includes(word));
          if (!panel.hidden) visible++;
        }
        empty.hidden = visible > 0;
      }
      filter.addEventListener('input', applyFilter);
      applyFilter();
    }
    controls.append(status);
    const showCounts = createSelectionCounts(row);
    const getSelection = () => choices.map(({ card, toggles }) => ({
      card, selected: toggles.filter(toggle => toggle.input.checked)
    })).filter(row => row.selected.length);
    function updateCounts() {
      const selection = getSelection();
      showCounts(selection);
    }
    email.addEventListener('input', () => {
      const account = normalizeGmail();
      if (/@gmail\.com$/i.test(email.value.trim())) email.value = account;
    });
    cardList.addEventListener('change', updateCounts);
    updateCounts();
    const submit = button(footer, '分享', () => {
      const account = normalizeGmail();
      if (!email.reportValidity() || !account) return;
      const recipient = account + domain;
      const selection = getSelection();
      if (!selection.length) throw new Error('請至少勾選一個要分享的項目。');
      const sendSelection = () => authorized(client => run(client, async () => {
        if (!dialog.open) return;
        submit.disabled = true;
        try {
          const results = await send(client, selection.map(({ card, selected }) => ({ item: card, fields: selected.map(toggle => toggle.selector) })), recipient);
          for (const [index, result] of results.entries()) {
            submittedIds.add(result.cardId);
            const choice = choices.find(row => row.card === selection[index].card);
            const current = cards().find(card => card._cardShareId === result.cardId);
            if (choice && current) choice.card = current;
          }
          if (selectedCard) selectedId = results[0]?.cardId || selectedId;
          const errors = results.filter(result => result.error);
          status.textContent = '已分享 ' + (results.length - errors.length) + ' 張。' +
            errors.map(result => ' ' + result.title + '：' + result.error).join('');
          renderSent();
          if (results.length > errors.length) refreshPreviousList?.();
        } catch (error) {
          status.textContent = error.message;
        } finally {
          submit.disabled = false;
        }
      }).catch(error => { status.textContent = error.message; }));
      showShareReview(recipient, selection, sendSelection);
    }, status);
    submit.className = 'btn-confirm';
    const list = element('div', '', body);
    const renderSent = () => drawSent(list, status, entry => selectedCard
      ? entry.cardId === selectedId : submittedIds.has(entry.cardId), undefined, undefined,
      Boolean(selectedCard));
    if (selectedCard && !previousShare) {
      renderSent();
      window.addEventListener('card_share_registry_v1:sent', renderSent);
      dialog.addEventListener('close', () => {
        window.removeEventListener('card_share_registry_v1:sent', renderSent);
      }, { once: true });
    }
  }

  function createSelectionCounts(parent) {
    const counts = element('span', '已選 ', parent);
    counts.className = 'card-share-selection-count';
    counts.setAttribute('role', 'status');
    const badges = ['張卡片', '組', '個項目'].map((label, index) => {
      if (index) counts.append(' · ');
      const badge = element('span', '', counts);
      badge.className = 'card-share-count-badge';
      counts.append(' ' + label);
      return badge;
    });
    return selection => {
      const groups = selection.reduce((total, row) => total + new Set(row.selected.map(toggle => toggle.group)).size, 0);
      const items = selection.reduce((total, row) => total + row.selected.length, 0);
      [selection.length, groups, items].forEach((total, index) => { badges[index].textContent = total; });
    };
  }

  function showShareReview(recipient, selection, sendSelection) {
    const { body, status, dialog, footer } = createDialog('確認分享', '請核對收件人及勾選的卡片項目，確認後即送出分享。');
    const details = element('div', '', body);
    details.className = 'card-share-controls-row card-share-review-details';
    element('span', '收件人 Gmail：' + recipient, details);
    createSelectionCounts(details)(selection);
    const previews = element('div', '', body);
    previews.className = selection.length === 1 ? 'card-share-picker-stage' : 'card-share-picker-grid';
    previews.classList.add('card-share-review-previews');
    if (selection.length > 1) dialog.classList.add('card-share-batch-dialog');
    for (const { card, selected } of selection) {
      const selectors = new Set(selected.map(toggle => toggle.selector));
      const { toggles } = selectCardItems(card, previews);
      for (const { input, selector } of toggles) {
        input.checked = selectors.has(selector);
        input.disabled = true;
      }
    }
    if (selection.some(row => row.selected.some(({ field }) => !['link', 'user'].includes(field)))) {
      const notice = element('div', '', body);
      notice.className = 'card-share-review-notice';
      const icon = element('span', '', notice);
      icon.setAttribute('aria-hidden', 'true');
      icon.innerHTML = resolveIcon('about');
      element('p', '選取的欄位含金鑰、TOTP 種子或連線資料。對方取得副本後仍可保留這些資料。', notice);
    }
    button(footer, '確認分享', () => {
      ModalManager.closeDialog(dialog);
      return sendSelection();
    }, status).className = 'btn-confirm';
  }

  function restoreSentOnSignIn() {
    const client = window.plugins['google-drive'].getShareClient();
    if (!client) return;
    void run(client, async () => {
      const cloud = await client.readSentCardShares();
      if (cloud.length || registry().sent.some(entry => !entry.revoked)) {
        await listSent(client, cloud, { reconcile: true });
      }
    }).catch(error => {
      try { client.assertAccount(); }
      catch { return; }
      showToast('無法同步本機分享紀錄，請到「已分享」重新整理。' + error.message);
    });
  }

  function showSent() {
    const { body, status, dialog, footer } = createDialog('已分享的卡片');
    const list = element('div', '', body);
    const refresh = () => authorized(client => run(client, async () => {
      if (!dialog.open) return;
      list.replaceChildren();
      status.textContent = '正在查詢 Google Drive…';
      try {
        let cloudEntries = [];
        let cloudError;
        try { cloudEntries = await client.readSentCardShares(); }
        catch (error) { cloudError = error; }
        const entries = await listSent(client, cloudEntries, { reconcile: true });
        if (!dialog.open) return;
        status.textContent = cloudError ? '無法讀取雲端分享紀錄：' + cloudError.message : '';
        drawSent(list, status, () => true, entries, refresh, false, client);
      } catch (error) {
        status.textContent = '無法查詢 Google Drive：' + error.message;
      }
    }).catch(error => { status.textContent = error.message; }));
    button(footer, '重新整理', refresh, status);
    status.textContent = '請授權 Google Drive 以查詢分享紀錄。';
    refresh();
  }

  const shareTimeFormat = new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });

  function addDisconnectedIcon(parent) {
    const icon = element('span', '', parent);
    icon.className = 'card-share-disconnected-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 15l-2 2a3 3 0 0 1-4-4l4-4a3 3 0 0 1 4 0m2 6a3 3 0 0 0 4 0l4-4a3 3 0 0 0-4-4l-2 2M3 3l4 4m10 10 4 4"/></svg>';
  }

  function drawSentPreview(row, entry, card, client) {
    const stage = element('div', '', row);
    stage.className = 'card-share-picker-stage';
    function render(sharedCard) {
      stage.replaceChildren();
      stage.classList.remove('card-share-disconnected-stage');
      const { toggles } = selectCardItems(projectReceivedCard(sharedCard), stage);
      for (const { input } of toggles) {
        input.checked = true;
        input.disabled = true;
      }
    }
    function showLocal(message) {
      if (card && Array.isArray(entry.fields)) {
        render(snapshot(card, entry.fields));
        element('p', '依本機卡片與分享設定預覽。', stage);
      } else {
        stage.replaceChildren();
        stage.classList.add('card-share-disconnected-stage');
        const warning = element('p', '', stage);
        warning.className = 'card-share-disconnected-label';
        addDisconnectedIcon(warning);
        element('span', message, warning);
      }
    }
    if (!client || !entry.secret) {
      showLocal('這筆分享的卡片對照尚未同步。這台裝置查得到分享檔與收件人，但無法辨識是哪張卡片。');
      return;
    }
    element('p', '正在載入卡片預覽…', stage);
    share.load(client, entry.fileId, entry.secret).then(({ card: sharedCard }) => {
      client.assertAccount();
      if (stage.isConnected) render(sharedCard);
    }).catch(error => {
      if (stage.isConnected) showLocal(error.message);
    });
  }

  function explainReshareRecovery(entry, hasLocalRecord, guideToStop) {
    const { body, dialog, status } = createDialog('如何處理這筆分享', entry.name);
    body.classList.add('card-share-recovery');
    const reason = element('div', '', body);
    reason.className = 'card-share-recovery-reason card-share-disconnected-stage';
    addDisconnectedIcon(reason);
    const explanation = element('div', '', reason);
    const title = entry.cardId
      ? hasLocalRecord ? '本機找不到原卡片' : '這台裝置缺少可更新分享的本機紀錄'
      : '舊分享的卡片對照尚未同步';
    element('strong', title, explanation);
    element('p', entry.cardId
      ? hasLocalRecord ? '請先還原原卡片，再更新分享。' : '這台裝置可讀取雲端分享紀錄。請使用保有原紀錄的裝置更新。'
      : '這台裝置查得到分享檔和收件人，但無法辨識是哪張卡片。', explanation);

    const options = [
      {
        condition: '原分享紀錄已找不到',
        title: '停止舊分享，再建立新分享',
        steps: ['回到「已分享」，按提示閃動的「停止分享」，再確認。', '開啟原卡片，建立新分享。'],
        result: '請把新連結和新解鎖碼交給收件人。'
      },
      {
        condition: '原裝置仍保有分享紀錄',
        title: '回原裝置更新舊分享',
        steps: ['在原裝置開啟並更新這筆分享。', '按「同步這張卡片」。'],
        result: '收件人可繼續使用原連結與解鎖碼。'
      }
    ];
    for (const option of options) {
      const section = element('section', '', body);
      section.className = 'card-share-recovery-option';
      element('p', option.condition, section).className = 'card-share-recovery-condition';
      element('h3', option.title, section);
      const steps = element('ol', '', section);
      for (const step of option.steps) element('li', step, steps);
      element('strong', option.result, section);
      if (option === options[0]) {
        const guide = button(section, '返回並指示停止分享', () => {
          dialog.addEventListener('close', guideToStop, { once: true });
          ModalManager.closeDialog(dialog);
        }, status);
        guide.classList.add('btn-confirm', 'card-share-stop-guide-action');
      }
    }
  }

  function drawSent(list, status, include, driveEntries, refresh, showFields, client) {
    const renderSent = refresh || (() => drawSent(list, status, include, undefined, undefined, showFields));
    list.replaceChildren();
    list.classList.add('card-share-sent-list');
    const entries = (driveEntries ?? registry().sent).filter(entry => !entry.revoked && include(entry));
    if (showFields && !entries.length) return;
    if (!entries.length) element('p', '目前沒有分享紀錄。', list);
    const pending = pendingFiles();
    for (const entry of entries) {
      const row = element('div', '', list);
      row.className = 'card-share-row';
      const card = entry.cardId ? cards().find(item => item._cardShareId === entry.cardId) : undefined;
      const title = card?.title || entry.title || entry.name;
      const recipient = entry.email || 'Drive 未提供電子郵件';
      const role = { reader: '檢視者', commenter: '加註者', writer: '編輯者' }[entry.role] || entry.role;
      const disconnected = !entry.secret && !(card && Array.isArray(entry.fields));
      if (!showFields) {
        const heading = element('strong', '', row);
        if (disconnected) {
          heading.className = 'card-share-disconnected-label';
          addDisconnectedIcon(heading);
        }
        element('span', title, heading);
      }
      const metadata = element('div', '', row);
      metadata.className = 'card-share-sent-meta';
      const recipientInfo = element('span', '', metadata);
      recipientInfo.className = 'card-share-sent-recipient';
      const mailIcon = element('span', '', recipientInfo);
      mailIcon.className = 'card-share-mail-icon';
      mailIcon.setAttribute('aria-hidden', 'true');
      element('span', recipient, recipientInfo);
      const fileInfo = element('span', '', metadata);
      fileInfo.className = 'card-share-sent-file';
      element('span', '', fileInfo).innerHTML = resolveIcon('share');
      element('span', entry.name, fileInfo);
      const timeInfo = element('div', '', row);
      timeInfo.className = 'card-share-sent-times';
      for (const [label, value] of [['首次分享', entry.sharedAt], ['最後更新', entry.updatedAt]]) {
        const field = element('span', label + ' ', timeInfo);
        const date = new Date(value);
        if (Number.isFinite(value) && Number.isFinite(date.getTime())) {
          element('time', shareTimeFormat.format(date), field).dateTime = date.toISOString();
        } else element('span', '未記錄', field);
      }
      if (!showFields || !entry.permissionId || pending.has(entry.fileId)) {
        element('p', !entry.permissionId ? '授權待重試' :
          pending.has(entry.fileId) ? '分享更新待重試' : role ? '分享中 · ' + role : '分享中', row);
      }
      if (!showFields) drawSentPreview(row, entry, card, client);
      let updateFields;
      if (showFields && Array.isArray(entry.fields)) {
        if (card) {
          const fields = new Set(entry.fields);
          const { toggles } = selectCardItems(card, row);
          for (const toggle of toggles) {
            toggle.input.checked = fields.has(toggle.selector) || fields.has(toggle.field);
            toggle.input.disabled = !entry.secret || !entry.permissionId;
          }
          if (entry.secret && entry.permissionId) updateFields = () => {
            const selected = toggles.filter(toggle => toggle.input.checked).map(toggle => toggle.selector);
            if (!selected.length) throw new Error('請至少勾選一個要分享的項目。');
            confirmAction({
              message: '要更新「' + title + '」分享給 ' + recipient + ' 的項目嗎？',
              confirmText: '更新分享'
            }, () => authorized(client => run(client, async () => {
              if (!row.closest('dialog')?.open) return;
              const active = registry().sent.find(record => record.fileId === entry.fileId && !record.revoked);
              const latest = cards().find(item => item._cardShareId === entry.cardId);
              if (!active || latest !== card) throw new Error('分享設定或卡片已變更，請重新開啟管理畫面。');
              const [result] = await send(client, [{ item: latest, fields: selected }], entry.email);
              if (result.error) throw new Error(result.error);
              status.textContent = '已更新這筆分享。';
              renderSent();
            }).catch(error => { status.textContent = error.message; })));
          };
        }
      }
      const actions = element('div', '', row);
      actions.className = 'card-share-sent-actions';
      const left = element('div', '', actions);
      if (!showFields && /@gmail\.com$/i.test(entry.email || '')) {
        button(left, '重新分享', () => {
          const current = entry.cardId && cards().find(item => item._cardShareId === entry.cardId);
          const local = registry().sent.find(saved => saved.fileId === entry.fileId && !saved.revoked && saved.secret);
          if (current && local) showSend(current, entry, renderSent);
          else explainReshareRecovery(entry, Boolean(local), () => {
            if (!stopShare.isConnected || !row.closest('dialog')?.open) return;
            status.textContent = '請確認這筆分享的檔名與收件人，再按「停止分享」。';
            stopShare.scrollIntoView({ block: 'nearest' });
            stopShare.focus({ preventScroll: true });
            stopShare.classList.remove('card-share-stop-highlight');
            requestAnimationFrame(() => requestAnimationFrame(() => {
              if (stopShare.isConnected) stopShare.classList.add('card-share-stop-highlight');
            }));
          });
        }, status).classList.add('btn-confirm');
      }
      if (card && entry.permissionId && registry().sent.some(saved => saved.fileId === entry.fileId && !saved.revoked)) {
        const syncHint = element('p', '這張卡片已分享。請同步此卡片與分享紀錄，讓其他電腦可直接查看。', left);
        button(left, '同步這張卡片', () => authorized(client => run(client, async () => {
          if (!row.isConnected) return;
          await client.syncSharedCard(entry.cardId);
          syncHint.textContent = '此卡片與分享紀錄已同步。';
        }).catch(error => { status.textContent = '同步未完成：' + error.message; })), status);
      }
      if (updateFields) button(left, '更新分享', updateFields, status).classList.add('btn-confirm');
      if (!entry.permissionId) button(left, '重試授權', () => authorized(client => run(client, async () => {
        await grant(client, entry);
        renderSent();
      }).catch(error => { status.textContent = error.message; })), status);
      if (entry.secret) {
        let codeRow;
        const toggle = button(left, '顯示解鎖碼', () => {
          if (codeRow) {
            codeRow.remove();
            codeRow = undefined;
            toggle.textContent = '顯示解鎖碼';
            toggle.setAttribute('aria-expanded', 'false');
            return;
          }
          codeRow = element('div', '', row);
          codeRow.className = 'card-share-code-row';
          const code = element('input', '', codeRow);
          code.readOnly = true;
          code.value = entry.secret;
          code.setAttribute('aria-label', '分享解鎖碼');
          const copy = button(codeRow, '複製', async () => {
            await navigator.clipboard.writeText(entry.secret);
            showToast('已複製分享解鎖碼。');
          }, status);
          copy.setAttribute('aria-label', '複製分享解鎖碼');
          toggle.textContent = '隱藏解鎖碼';
          toggle.setAttribute('aria-expanded', 'true');
          code.select();
        }, status);
        toggle.setAttribute('aria-expanded', 'false');
      }
      else element('span', '這台裝置沒有這份分享的解鎖碼。', left);
      if (entry.cardId && pending.has(entry.fileId)) button(left, '重試更新', () => authorized(client => run(client, async () => {
        const failed = await publish(client, entry.cardId);
        status.textContent = failed ? '分享更新仍未完成。' : '分享已更新。';
        renderSent();
      }).catch(error => { status.textContent = error.message; })), status);
      const stopShare = button(actions, '停止分享', () => {
        stopShare.classList.remove('card-share-stop-highlight');
        confirmAction({
        message: '停止分享「' + title + '」給 ' + recipient + '？',
        confirmText: '停止分享'
      }, () => authorized(client => run(client, async () => {
        if (!row.closest('dialog')?.open) return;
        await revoke(client, entry);
        status.textContent = '已停止分享。';
        renderSent();
      }).catch(error => { status.textContent = error.message; })));
      }, status);
    }
  }

  function preview(parent, card) {
    const box = element('section', '', parent);
    box.className = 'card-receive-card';
    element('h3', card.title, box);
    element('p', [card.type, '唯讀'].filter(Boolean).join(' · '), box);
    for (const group of card.itemlist) {
      const section = element('section', '', box);
      element('h4', String(group.name || '未命名群組'), section);
      for (const item of group.item || []) {
        for (const [key, fieldValue] of Object.entries(shareableFields(item))) {
          const label = itemLabels[key] || (key === 'guide' ? '操作指南' : '模組');
          const row = element('div', '', section);
          row.className = 'card-receive-field';
          element('span', label, row);
          const value = element('div', '', row);
          if (key === 'totp') {
            const codeOutput = element('output', '', value);
            button(value, '產生驗證碼', async () => {
              codeOutput.textContent = await window.plugins['card-totp'].generateCode(item[key]);
            }, codeOutput);
            continue;
          }
          let url;
          if (key === 'link') {
            try { url = new URL(item[key]); }
            catch { /* Relative URLs are displayed as text. */ }
          }
          if (url && ['https:', 'http:'].includes(url.protocol)) {
            const anchor = element('a', item[key], value);
            anchor.href = url.href;
            anchor.target = '_blank';
            anchor.rel = 'noopener noreferrer';
          } else value.append(key === 'modal' || key === 'guide' ? entryLabels[fieldValue] : fieldValue);
        }
      }
    }
    return box;
  }

  const receivedEvent = 'card_share_registry_v1:received';

  function openReceivedCard(initialId) {
    showReceived(share, { payloadKey: 'card', preview, initialId, updatedEvent: receivedEvent });
  }

  function projectReceivedCard(card, title) {
    return {
      title: card?.title || title || '',
      type: typeof card?.type === 'string' ? card.type : '',
      icon: sharedIcon(card?.icon),
      itemlist: (card?.itemlist || []).filter(group => Array.isArray(group?.item)).map(group => ({
        name: String(group.name ?? ''),
        item: group.item.map(shareableFields).filter(item => Object.keys(item).length)
      }))
    };
  }

  function receiveAction(entry, work) {
    return authorized(client => run(client, async () => {
      const saved = registry().received.find(row => row.fileId === entry.fileId);
      if (!saved) throw new Error('找不到收到的分享。');
      await work(client, saved);
    }).catch(error => showToast(error.message)));
  }

  function confirmRemoveReceived(entry) {
    const account = window.plugins['google-drive'].getShareAccount();
    const scope = AccountStorage.localScope();
    confirmAction({
      message: '要從自己的卡片清單移除「' + entry.title + '」嗎？',
      confirmText: '移除'
    }, async () => {
      try {
        await share.removeReceived(entry.fileId, account, scope);
        showToast('已移除收到的卡片。');
      } catch (error) {
        showToast(error.message);
      }
    });
  }

  let gridRefresh;

  function refreshReceivedGrid() {
    if (!AccountStorage.isActive() || !registry().received.length) return;
    const drive = window.plugins['google-drive'];
    const client = drive.getShareClient();
    if (!client) return;
    const account = drive.getShareAccount();
    if (gridRefresh?.account === account) return;
    const request = { account };
    gridRefresh = request;
    return run(client, () => share.refresh(client)).catch(error => {
      if (gridRefresh === request && drive.getShareAccount() === account) showToast(error.message);
    }).finally(() => {
      if (gridRefresh !== request) return;
      gridRefresh = undefined;
      window.dispatchEvent(new Event(receivedEvent));
    });
  }

  function renderReceivedCards(wrapper, renderCard, showMenu, saveCopy) {
    wrapper.querySelectorAll(':scope > .card-received-main').forEach(card => card.remove());
    if (!AccountStorage.isActive() || !window.plugins['google-drive'].getShareAccount()) return false;
    const entries = registry().received;
    if (!entries.length) return false;
    const loading = gridRefresh?.account === window.plugins['google-drive'].getShareAccount();
    for (const entry of entries) {
      const info = loading ? undefined : share.receivedStatus(entry.fileId);
      const card = info?.error ? null : info?.card || entry.layout;
      const tile = renderCard(projectReceivedCard(card, entry.title), Boolean(info?.card && !info.error));
      tile.classList.add('card-received-main');
      tile.dataset.fileId = entry.fileId;
      const title = tile.querySelector('.icon-title');
      title.setAttribute('role', 'button');
      title.tabIndex = 0;
      title.setAttribute('aria-label', '查看分享卡片：' + (info?.title || entry.title));
      if (loading) {
        tile.classList.add('card-received-loading');
        const content = tile.querySelector('.list-content');
        const overlay = element('div', '正在讀取分享卡片…', content);
        overlay.className = 'card-received-loading-overlay';
        overlay.setAttribute('role', 'status');
      } else if (!card) {
        element('p', info?.error || '點開以讀取分享項目', tile).className = 'card-received-status';
      }
      addShareRibbon(tile, 'received', '收到的分享');
      tile.onclick = event => {
        if (event.target.closest('a, [data-copy-content], .list-totp')) return;
        openReceivedCard(entry.fileId);
      };
      title.onkeydown = event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        openReceivedCard(entry.fileId);
      };
      bindContextMenu(tile, (x, y) => showMenu(x, y, [
        ['查看分享內容', () => openReceivedCard(entry.fileId)],
        ['檢查更新', () => receiveAction(entry, async client => {
          await share.refresh(client, entry.fileId);
          showToast(share.receivedStatus(entry.fileId)?.error || '已檢查分享更新。');
        })],
        ['另存為副本', () => receiveAction(entry, async (client, saved) => {
          const value = await share.load(client, saved.fileId, saved.secret);
          client.assertAccount();
          const copy = projectReceivedCard(value.card, saved.title);
          for (const group of copy.itemlist) {
            for (const item of group.item) {
              if (item.link && !/^https?:\/\//i.test(item.link.trim())) delete item.link;
            }
            group.item = group.item.filter(item => Object.keys(item).length > 0);
          }
          await saveCopy(copy, client);
        })],
        ['移除收到的卡片', () => confirmRemoveReceived(entry)]
      ]));
      wrapper.appendChild(tile);
    }
    return true;
  }

  function markSentCard(container, card) {
    const badge = container.querySelector('.card-share-ribbon--sent');
    const shared = card?._cardShareId && AccountStorage.isActive() &&
      registry().sent.some(entry => entry.cardId === card._cardShareId && entry.permissionId && !entry.revoked);
    if (!shared) {
      badge?.remove();
      return;
    }
    if (!badge) addShareRibbon(container, 'sent', '已分享 · 在卡片分享管理中可同步這張卡片');
  }

  function addShareRibbon(container, direction, label) {
    const ribbon = element('span', '', container);
    ribbon.className = 'has-tooltip to-bottom card-share-ribbon card-share-ribbon--' + direction;
    ribbon.dataset.tooltip = label;
    ribbon.setAttribute('role', 'img');
    ribbon.setAttribute('aria-label', label);
    const corner = element('span', '', ribbon);
    corner.className = 'card-share-corner';
    corner.innerHTML = resolveIcon('share');
  }

  registerPlugin('card-share', {
    mode: 'card',
    icon: 'share',
    label: '卡片分享',
    order: 7,
    showCount: unreadCount,
    children: [
      { label: '新增分享', icon: resolveIcon('add'), open: () => AccountStorage.isActive()
        ? showSend() : showToast('請先登入 Google Drive。') },
      { label: '已分享', icon: resolveIcon('export'), open: () => AccountStorage.isActive()
        ? showSent() : showToast('請先登入 Google Drive。') },
      { label: '收到的分享', icon: resolveIcon('import'), showCount: unreadCount, open: () => AccountStorage.isActive()
        ? openReceivedCard()
        : showToast('請先登入 Google Drive。') }
    ],
    openCard(card) {
      if (!card) return;
      if (AccountStorage.isActive()) showSend(card);
      else showToast('請先登入 Google Drive。');
    },
    shareItemId,
    renderReceivedCards,
    refreshReceivedGrid,
    markSentCard,
    cardSaved(id) {
      itemSaved(id, () => showToast('卡片已儲存，分享更新待重試。'));
    },
    load() {
      start();
      window.addEventListener('site-data-ready', restoreSentOnSignIn);
      window.addEventListener('site-drive-share-authorized', () => {
        if (window.viewMode === 'card') {
          void refreshReceivedGrid();
          window.dispatchEvent(new Event(receivedEvent));
        }
        restoreSentOnSignIn();
      });
    }
  });
})();

/* Shared clipboard transport. No global copy handler. */
(function (global) {
  'use strict';
  async function copyFormats(formats) {
    const entries = Object.entries(formats);
    if (!entries.length) return false;
    try {
      if (entries.length === 1 && entries[0][0] === 'text/plain') {
        await navigator.clipboard.writeText(entries[0][1]);
      } else {
        await navigator.clipboard.write([new ClipboardItem(Object.fromEntries(entries.map(([type, value]) => [type, value instanceof Blob ? value : new Blob([value], {type})])))]);
      }
      return true;
    } catch (_) { return false; }
  }
  const copyText = text => copyFormats({'text/plain': String(text ?? '')});
  const copyRichText = (text, html) => copyFormats({'text/html': String(html), 'text/plain': String(text ?? '')});
  const copyImage = blob => copyFormats({'image/png': blob});
  // Atom One Light token palette, independent of the current application theme.
  const palette = {
    '#a626a4': 'keyword selector-tag doctag template-tag template-variable type',
    '#50a14f': 'string regexp addition attribute meta-string',
    '#986801': 'number literal variable template-variable selector-attr selector-pseudo',
    '#e45649': 'name selector-id selector-class tag deletion symbol bullet',
    '#4078f2': 'title section function',
    '#c18401': 'built_in class attr',
    '#a0a1a7': 'comment quote',
    '#383a42': 'subst punctuation operator'
  };
  const colors = Object.create(null);
  for (const [color, names] of Object.entries(palette)) for (const name of names.split(' ')) colors['hljs-' + name] = color;
  function inlineStyles(element) {
    const clone = element.cloneNode(true);
    for (const node of [clone, ...clone.querySelectorAll('*')]) {
      const classes = [...node.classList];
      const color = classes.map(c => colors[c]).find(Boolean);
      node.removeAttribute('class');
      node.removeAttribute('style');
      if (color) node.style.color = color;
      if (classes.includes('hljs-comment') || classes.includes('hljs-quote') || classes.includes('hljs-emphasis')) node.style.fontStyle = 'italic';
      if (classes.includes('hljs-strong')) node.style.fontWeight = 'bold';
    }
    return clone;
  }
  function codeHtml(text, language, highlighter = global.hljs) {
    text = String(text ?? '');
    const code = document.createElement('code');
    code.textContent = text;
    if (highlighter && text.trim() && language !== 'plaintext') {
      try {
        const result = language && language !== 'auto' && highlighter.getLanguage(language)
          ? highlighter.highlight(text, {language, ignoreIllegals: true})
          : highlighter.highlightAuto(text);
        code.innerHTML = result.value;
      } catch (_) { code.textContent = text; }
    }
    const pre = document.createElement('pre');
    pre.style.cssText = "font-family:Consolas,'Courier New',monospace;font-size:11pt;color:#383a42;white-space:pre-wrap;";
    pre.append(inlineStyles(code));
    return pre.outerHTML;
  }
  // Called only by the owning preview's copy event; no listener is installed here.
  function copySelection(event, preview) {
    if (event.defaultPrevented || !event.clipboardData || !preview) return false;
    const selection = preview.ownerDocument.getSelection();
    if (!selection || selection.rangeCount !== 1 || selection.isCollapsed) return false;
    const range = selection.getRangeAt(0);
    if (!preview.contains(range.startContainer) || !preview.contains(range.endContainer)) return false;
    const excluded = 'button,.bm-code-tools8211,.hljs-ln-numbers,.nice-scroll-bar,input,textarea,[contenteditable="true"]';
    const elementOf = node => node.nodeType === 1 ? node : node.parentElement;
    if ([range.startContainer, range.endContainer].some(node => elementOf(node)?.closest(excluded))) return false;
    try {
      const box = document.createElement('div');
      let fragment = range.cloneContents();
      // cloneContents omits ancestors of the common ancestor (including token spans).
      for (let node = elementOf(range.commonAncestorContainer); node && node !== preview; node = node.parentElement) {
        const wrapper = node.cloneNode(false);
        wrapper.append(fragment);
        fragment = wrapper;
      }
      box.append(fragment);
      box.querySelectorAll(excluded + ',script,style').forEach(node => node.remove());
      // Highlight.js line numbers use a table; turn selected code cells back into lines.
      for (const table of box.querySelectorAll('table.hljs-ln')) {
        const lines = [...table.querySelectorAll('.hljs-ln-code')];
        if (!lines.length) continue;
        const code = document.createElement('span');
        lines.forEach((line, index) => {
          if (index) code.append(document.createTextNode('\n'));
          while (line.firstChild) code.append(line.firstChild);
        });
        table.replaceWith(code);
      }
      const codeOnly = !!elementOf(range.startContainer)?.closest('pre') && elementOf(range.startContainer)?.closest('pre') === elementOf(range.endContainer)?.closest('pre');
      const text = codeOnly ? box.textContent : selection.toString();
      if (!text) return false;
      const clean = inlineStyles(box);
      clean.style.cssText = 'color:#383a42;';
      for (const pre of clean.querySelectorAll('pre')) pre.style.cssText = "font-family:Consolas,'Courier New',monospace;font-size:11pt;color:#383a42;white-space:pre-wrap;";
      event.clipboardData.setData('text/html', clean.outerHTML);
      event.clipboardData.setData('text/plain', text);
      event.preventDefault();
      return true;
    } catch (_) { return false; }
  }
  global.SiteClipboard = Object.freeze({copyFormats, copyText, copyRichText, copyImage, inlineStyles, codeHtml, copySelection});
})(window);

(function () {
  'use strict';

  const api = window.typecraftAPI;

  // DOM References
  const editorFrame = document.getElementById('editorFrame');
  const toolbarTitle = document.getElementById('toolbarTitle');
  const tvStats = document.getElementById('tvStats');
  const tvCursorPos = document.getElementById('tvCursorPos');
  const tvSaveStatus = document.getElementById('tvSaveStatus');

  const btnMenu = document.getElementById('btnMenu');
  const actionNew = document.getElementById('actionNew');
  const actionOpen = document.getElementById('actionOpen');
  const actionSave = document.getElementById('actionSave');
  const actionSearch = document.getElementById('actionSearch');
  const actionOutline = document.getElementById('actionOutline');
  const actionOverflow = document.getElementById('actionOverflow');
  const overflowMenu = document.getElementById('overflowMenu');

  const menuFocusMode = document.getElementById('menuFocusMode');
  const menuTypewriterMode = document.getElementById('menuTypewriterMode');
  const menuFormattingToolbar = document.getElementById('menuFormattingToolbar');
  const formattingToolbar = document.getElementById('formattingToolbar');
  const menuSaveAs = document.getElementById('menuSaveAs');
  const menuExportHtml = document.getElementById('menuExportHtml');
  const menuExportPdf = document.getElementById('menuExportPdf');
  const menuAbout = document.getElementById('menuAbout');

  const searchBar = document.getElementById('searchBar');
  const etSearch = document.getElementById('etSearch');
  const btnSearchPrev = document.getElementById('btnSearchPrev');
  const btnSearchNext = document.getElementById('btnSearchNext');
  const btnSearchClose = document.getElementById('btnSearchClose');

  const sidebarDrawer = document.getElementById('sidebarDrawer');
  const drawerBackdrop = document.getElementById('drawerBackdrop');
  const btnDrawerNewFile = document.getElementById('btnDrawerNewFile');
  const rvOutline = document.getElementById('rvOutline');
  const tvEmptyOutline = document.getElementById('tvEmptyOutline');
  const rvRecentFiles = document.getElementById('rvRecentFiles');
  const tvEmptyRecents = document.getElementById('tvEmptyRecents');

  const linkDialogOverlay = document.getElementById('linkDialogOverlay');
  const etLinkText = document.getElementById('etLinkText');
  const etLinkUrl = document.getElementById('etLinkUrl');
  const btnLinkCancel = document.getElementById('btnLinkCancel');
  const btnLinkInsert = document.getElementById('btnLinkInsert');

  const toastEl = document.getElementById('toast');

  // Application State
  let currentDoc = {
    filePath: null,
    title: 'Welcome.md',
    content: '',
    isDirty: false
  };

  let state = {
    theme: 'default',
    font: 'sans',
    focusMode: false,
    typewriterMode: false,
    showFormattingToolbar: true,
    recentDocuments: []
  };

  let isEditorReady = false;
  let pendingContent = null;
  let autoSaveTimer = null;
  let toastTimer = null;

  // --- Helpers ---

  function getEditorApi() {
    try {
      return editorFrame.contentWindow && editorFrame.contentWindow.editor;
    } catch {
      return null;
    }
  }

  function showToast(message, duration = 2600) {
    toastEl.textContent = message;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add('hidden');
    }, duration);
  }

  function updateTitleAndStatus() {
    const dirtySuffix = currentDoc.isDirty ? ' *' : '';
    const displayTitle = `${currentDoc.title}${dirtySuffix}`;
    toolbarTitle.textContent = displayTitle;
    tvSaveStatus.textContent = currentDoc.isDirty ? 'Unsaved' : 'Saved';
    api.setDirty(currentDoc.isDirty);
    api.setWindowTitle(`${displayTitle} — Typecraft`);
  }

  function loadDocument(doc) {
    clearTimeout(autoSaveTimer);
    currentDoc = {
      filePath: doc.filePath || null,
      title: doc.title || 'Untitled.md',
      content: doc.content || '',
      isDirty: false
    };
    updateTitleAndStatus();
    if (isEditorReady) {
      const ed = getEditorApi();
      if (ed) ed.setContent(currentDoc.content);
    } else {
      pendingContent = currentDoc.content;
    }
  }

  // --- Theme / Font / Modes ---

  function applyTheme(themeName, persist = true) {
    state.theme = themeName || 'default';
    document.body.setAttribute('data-ui-theme', state.theme);
    document.documentElement.style.colorScheme = state.theme === 'dark' ? 'dark' : 'light';
    const ed = getEditorApi();
    if (ed) {
      ed.setTheme(state.theme);
      if (editorFrame.contentDocument && editorFrame.contentDocument.documentElement) {
        editorFrame.contentDocument.documentElement.style.colorScheme = state.theme === 'dark' ? 'dark' : 'light';
      }
    }

    document.querySelectorAll('#submenuTheme .radio-item').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.theme === state.theme);
    });

    if (persist) api.savePrefs({ theme: state.theme });
  }

  function applyFont(fontName, persist = true) {
    state.font = fontName || 'sans';
    const ed = getEditorApi();
    if (ed) ed.setFont(state.font);

    document.querySelectorAll('#submenuFont .radio-item').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.font === state.font);
    });

    if (persist) api.savePrefs({ font: state.font });
  }

  function applyFocusMode(enabled, persist = true) {
    state.focusMode = !!enabled;
    menuFocusMode.setAttribute('aria-checked', String(state.focusMode));
    const ed = getEditorApi();
    if (ed) ed.setFocusMode(state.focusMode);
    if (persist) api.savePrefs({ focusMode: state.focusMode });
  }

  function applyTypewriterMode(enabled, persist = true) {
    state.typewriterMode = !!enabled;
    menuTypewriterMode.setAttribute('aria-checked', String(state.typewriterMode));
    const ed = getEditorApi();
    if (ed) ed.setTypewriterMode(state.typewriterMode);
    if (persist) api.savePrefs({ typewriterMode: state.typewriterMode });
  }

  function applyFormattingToolbar(visible, persist = true) {
    state.showFormattingToolbar = visible !== false;
    formattingToolbar.classList.toggle('hidden', !state.showFormattingToolbar);
    menuFormattingToolbar.setAttribute('aria-checked', String(state.showFormattingToolbar));
    if (persist) api.savePrefs({ showFormattingToolbar: state.showFormattingToolbar });
  }

  // --- Outline & Recent Files Rendering ---

  function renderOutline(items) {
    rvOutline.innerHTML = '';
    if (!items || items.length === 0) {
      tvEmptyOutline.classList.remove('hidden');
      return;
    }
    tvEmptyOutline.classList.add('hidden');
    items.forEach((item) => {
      const btn = document.createElement('button');
      btn.className = 'outline-item';
      const level = Math.max(1, item.level || 1);
      const indentPx = 16 + (level - 1) * 14;
      btn.style.paddingLeft = `${indentPx}px`;
      btn.style.fontWeight = level === 1 ? '600' : '400';
      btn.textContent = item.text || '(Untitled heading)';
      btn.title = item.text || '';
      btn.addEventListener('click', () => {
        const ed = getEditorApi();
        if (ed) ed.scrollToHeading(item.id);
        closeDrawer();
      });
      rvOutline.appendChild(btn);
    });
  }

  function renderRecentFiles(recents) {
    state.recentDocuments = recents || [];
    rvRecentFiles.innerHTML = '';
    if (state.recentDocuments.length === 0) {
      tvEmptyRecents.classList.remove('hidden');
      return;
    }
    tvEmptyRecents.classList.add('hidden');
    state.recentDocuments.forEach((item) => {
      const btn = document.createElement('button');
      btn.className = 'recent-item';
      const nameDiv = document.createElement('div');
      nameDiv.className = 'recent-item-name';
      nameDiv.textContent = item.name;
      const pathDiv = document.createElement('div');
      pathDiv.className = 'recent-item-path';
      pathDiv.textContent = item.path;
      pathDiv.title = item.path;
      btn.appendChild(nameDiv);
      btn.appendChild(pathDiv);
      btn.addEventListener('click', async () => {
        await openFileByPath(item.path);
        closeDrawer();
      });
      rvRecentFiles.appendChild(btn);
    });
  }

  // --- File Operations ---

  function createNewDocument() {
    loadDocument({
      filePath: null,
      title: 'Untitled.md',
      content: '# Untitled\n\n'
    });
    focusEditor();
  }

  async function openDocumentPicker() {
    const res = await api.openDialog();
    if (!res || res.canceled) return;
    if (res.error) {
      showToast(res.error);
      return;
    }
    renderRecentFiles(res.recentDocuments);
    loadDocument({
      filePath: res.filePath,
      title: res.title,
      content: res.content
    });
    focusEditor();
  }

  async function openFileByPath(filePath) {
    const res = await api.openPath(filePath);
    if (!res || res.error) {
      showToast((res && res.error) || 'Could not open file');
      return;
    }
    renderRecentFiles(res.recentDocuments);
    loadDocument({
      filePath: res.filePath,
      title: res.title,
      content: res.content
    });
    focusEditor();
  }

  function sanitizeWindowsFileName(raw) {
    if (!raw) return '';
    let name = String(raw)
      .replace(/\u00A0/g, ' ')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/[<>:"/\\|?*\x00-\x1F]+/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[.\s]+|[.\s]+$/g, '');
    if (name.length > 100) {
      name = name.slice(0, 100).replace(/[.\s]+$/g, '');
    }
    if (!name || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name)) {
      return '';
    }
    return name;
  }

  function getTopH1FileName() {
    const edDoc = editorFrame.contentDocument;
    const editorEl = edDoc && edDoc.getElementById('editor');
    if (!editorEl) return null;

    for (const child of editorEl.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        if (child.nodeValue.replace(/\u00A0/g, ' ').trim()) {
          return null;
        }
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;

      const text = (child.textContent || '').replace(/\u00A0/g, ' ').trim();
      if (!text) continue;

      const tag = child.tagName.toLowerCase();
      if (tag === 'h1') {
        const safe = sanitizeWindowsFileName(text);
        return safe ? `${safe}.md` : null;
      }
      // First non-empty block at the top is not an H1
      return null;
    }
    return null;
  }

  async function saveCurrentDocument({ forceSaveAs = false, silent = false } = {}) {
    const ed = getEditorApi();
    if (!ed) return false;
    const markdown = ed.getContent();
    const suggestedTitle = !currentDoc.filePath
      ? (getTopH1FileName() || currentDoc.title)
      : currentDoc.title;

    const res = await api.saveFile({
      filePath: currentDoc.filePath,
      title: suggestedTitle,
      content: markdown,
      forceSaveAs
    });

    if (!res || res.canceled) return false;
    if (res.error) {
      showToast(res.error);
      return false;
    }

    currentDoc.filePath = res.filePath;
    currentDoc.title = res.title;
    currentDoc.content = markdown;
    currentDoc.isDirty = false;
    updateTitleAndStatus();
    if (res.recentDocuments) {
      renderRecentFiles(res.recentDocuments);
    }
    if (!silent) {
      showToast(res.savedAs ? `Saved as ${res.title}` : `Saved ${res.title}`);
    }
    return true;
  }

  function scheduleAutoSave() {
    clearTimeout(autoSaveTimer);
    if (!currentDoc.filePath) return;
    autoSaveTimer = setTimeout(() => {
      if (currentDoc.isDirty && currentDoc.filePath) {
        saveCurrentDocument({ silent: true });
      }
    }, 2500);
  }

  // --- Clean Semantic HTML Serializer (no divs, spans, classes, ids, or inline styles) ---

  const BLOCK_TAGS = new Set([
    'address', 'article', 'aside', 'blockquote', 'dd', 'details', 'dialog',
    'div', 'dl', 'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'li',
    'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'ul'
  ]);

  function escapeHtmlText(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function escapeHtmlAttr(str) {
    return escapeHtmlText(str).replace(/"/g, '&quot;');
  }

  function stripTrailingBrs(html) {
    return html.replace(/(?:\s*<br>\s*)+$/i, '').trim();
  }

  function serializeInlineNode(node) {
    if (!node) return '';
    if (node.nodeType === Node.TEXT_NODE) {
      return escapeHtmlText(node.nodeValue.replace(/\u00A0/g, ' '));
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const tag = node.tagName.toLowerCase();
    if (tag === 'input' || tag === 'script' || tag === 'style') return '';
    if (tag === 'br') return '<br>';
    if (tag === 'img') {
      const src = node.getAttribute('src') || '';
      if (!src) return '';
      const alt = node.getAttribute('alt') || '';
      return alt
        ? `<img src="${escapeHtmlAttr(src)}" alt="${escapeHtmlAttr(alt)}">`
        : `<img src="${escapeHtmlAttr(src)}">`;
    }

    let inner = '';
    node.childNodes.forEach((child) => {
      inner += serializeInlineNode(child);
    });

    switch (tag) {
      case 'strong':
      case 'b':
        return inner ? `<strong>${inner}</strong>` : '';
      case 'em':
      case 'i':
        return inner ? `<em>${inner}</em>` : '';
      case 'del':
      case 's':
      case 'strike':
        return inner ? `<del>${inner}</del>` : '';
      case 'mark':
        return inner ? `<mark>${inner}</mark>` : '';
      case 'code':
        return inner ? `<code>${inner}</code>` : '';
      case 'sub':
        return inner ? `<sub>${inner}</sub>` : '';
      case 'sup':
        return inner ? `<sup>${inner}</sup>` : '';
      case 'a': {
        const href = (node.getAttribute('href') || '').trim();
        if (!href) return inner;
        return `<a href="${escapeHtmlAttr(href)}">${inner || escapeHtmlText(href)}</a>`;
      }
      default:
        // Unwrap span, font, div, etc. cleanly without emitting wrapper tags
        return inner;
    }
  }

  function serializeInlineChildren(el) {
    let out = '';
    el.childNodes.forEach((child) => {
      out += serializeInlineNode(child);
    });
    return stripTrailingBrs(out);
  }

  function hasBlockChild(el) {
    for (const child of el.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE && BLOCK_TAGS.has(child.tagName.toLowerCase())) {
        return true;
      }
    }
    return false;
  }

  function serializeListItem(li, indent) {
    const checkbox = li.querySelector(':scope > input[type="checkbox"]');
    const inlineParts = [];
    const nestedBlocks = [];

    li.childNodes.forEach((child) => {
      if (child === checkbox) return;
      if (child.nodeType === Node.ELEMENT_NODE) {
        const ctag = child.tagName.toLowerCase();
        if (ctag === 'ul' || ctag === 'ol') {
          const nested = serializeBlockElement(child, indent + '  ');
          if (nested) nestedBlocks.push(nested);
          return;
        }
      }
      inlineParts.push(serializeInlineNode(child));
    });

    let inlineHtml = stripTrailingBrs(inlineParts.join(''));
    if (checkbox) {
      const cbTag = checkbox.checked
        ? '<input type="checkbox" checked disabled>'
        : '<input type="checkbox" disabled>';
      inlineHtml = inlineHtml ? `${cbTag} ${inlineHtml}` : cbTag;
    }

    if (!inlineHtml && nestedBlocks.length === 0) return '';
    if (nestedBlocks.length === 0) {
      return `${indent}<li>${inlineHtml}</li>`;
    }
    const innerLines = [];
    if (inlineHtml) innerLines.push(`${indent}  ${inlineHtml}`);
    innerLines.push(...nestedBlocks);
    return `${indent}<li>\n${innerLines.join('\n')}\n${indent}</li>`;
  }

  function serializeTable(table, indent) {
    const allRows = Array.from(table.querySelectorAll('tr'));
    if (allRows.length === 0) return '';

    const headRows = [];
    const bodyRows = [];

    allRows.forEach((tr, idx) => {
      const parentTag = tr.parentElement ? tr.parentElement.tagName.toLowerCase() : '';
      const hasTh = tr.querySelector('th') !== null;
      if (parentTag === 'thead' || (idx === 0 && hasTh)) {
        headRows.push(tr);
      } else {
        bodyRows.push(tr);
      }
    });

    const formatRow = (tr, rowIndent, defaultCellTag) => {
      const cells = Array.from(tr.querySelectorAll(':scope > th, :scope > td'));
      if (cells.length === 0) return '';
      const cellLines = cells.map((cell) => {
        const tag = cell.tagName.toLowerCase() === 'th' ? 'th' : defaultCellTag;
        return `${rowIndent}  <${tag}>${serializeInlineChildren(cell)}</${tag}>`;
      });
      return `${rowIndent}<tr>\n${cellLines.join('\n')}\n${rowIndent}</tr>`;
    };

    const parts = [`${indent}<table>`];
    if (headRows.length > 0) {
      const rowsHtml = headRows.map((tr) => formatRow(tr, indent + '    ', 'th')).filter(Boolean);
      if (rowsHtml.length > 0) {
        parts.push(`${indent}  <thead>\n${rowsHtml.join('\n')}\n${indent}  </thead>`);
      }
    }
    if (bodyRows.length > 0) {
      const rowsHtml = bodyRows.map((tr) => formatRow(tr, indent + '    ', 'td')).filter(Boolean);
      if (rowsHtml.length > 0) {
        parts.push(`${indent}  <tbody>\n${rowsHtml.join('\n')}\n${indent}  </tbody>`);
      }
    }
    parts.push(`${indent}</table>`);
    return parts.join('\n');
  }

  function serializeBlockElement(el, indent) {
    const tag = el.tagName.toLowerCase();

    if (tag === 'script' || tag === 'style' || el.classList.contains('code-header')) {
      return '';
    }

    if (/^h[1-6]$/.test(tag)) {
      const inner = serializeInlineChildren(el);
      return inner ? `${indent}<${tag}>${inner}</${tag}>` : '';
    }

    if (tag === 'p') {
      const inner = serializeInlineChildren(el);
      return inner ? `${indent}<p>${inner}</p>` : '';
    }

    if (tag === 'hr') {
      return `${indent}<hr>`;
    }

    if (tag === 'pre') {
      const codeEl = el.querySelector('code');
      let rawCode = '';
      if (codeEl) {
        rawCode = codeEl.textContent || '';
      } else {
        const clone = el.cloneNode(true);
        clone.querySelectorAll('.code-header').forEach((n) => n.remove());
        rawCode = clone.textContent || '';
      }
      rawCode = rawCode.replace(/\u00A0/g, ' ').replace(/\n+$/, '');
      return `${indent}<pre><code>${escapeHtmlText(rawCode)}</code></pre>`;
    }

    if (tag === 'blockquote') {
      const innerBlocks = serializeContainerBlocks(el, indent + '  ');
      if (!innerBlocks) return '';
      return `${indent}<blockquote>\n${innerBlocks}\n${indent}</blockquote>`;
    }

    if (tag === 'ul' || tag === 'ol') {
      const items = [];
      el.childNodes.forEach((child) => {
        if (child.nodeType === Node.ELEMENT_NODE && child.tagName.toLowerCase() === 'li') {
          const liHtml = serializeListItem(child, indent + '  ');
          if (liHtml) items.push(liHtml);
        }
      });
      if (items.length === 0) return '';
      return `${indent}<${tag}>\n${items.join('\n')}\n${indent}</${tag}>`;
    }

    if (tag === 'table') {
      return serializeTable(el, indent);
    }

    // Math block div -> clean paragraph without div/class/data attributes
    if (el.classList.contains('math-block')) {
      const text = (el.textContent || '').trim();
      return text ? `${indent}<p>${escapeHtmlText(text)}</p>` : '';
    }

    // Any div / section / article / wrapper: never emit extraneous wrapper tags
    if (hasBlockChild(el)) {
      return serializeContainerBlocks(el, indent);
    }

    const inline = serializeInlineChildren(el);
    return inline ? `${indent}<p>${inline}</p>` : '';
  }

  function serializeContainerBlocks(container, indent = '') {
    const blocks = [];
    let inlineBuffer = '';

    const flushInline = () => {
      const cleaned = stripTrailingBrs(inlineBuffer);
      if (cleaned) {
        blocks.push(`${indent}<p>${cleaned}</p>`);
      }
      inlineBuffer = '';
    };

    container.childNodes.forEach((child) => {
      if (child.nodeType === Node.ELEMENT_NODE && BLOCK_TAGS.has(child.tagName.toLowerCase())) {
        flushInline();
        const blockHtml = serializeBlockElement(child, indent);
        if (blockHtml) blocks.push(blockHtml);
      } else {
        inlineBuffer += serializeInlineNode(child);
      }
    });

    flushInline();
    return blocks.join('\n');
  }

  function getCleanExportHtml() {
    const edDoc = editorFrame.contentDocument;
    if (!edDoc) return '';
    const editorEl = edDoc.getElementById('editor');
    if (!editorEl) return '';
    return serializeContainerBlocks(editorEl, '');
  }

  function getCleanSelectedHtml() {
    const edWin = editorFrame.contentWindow;
    const edDoc = editorFrame.contentDocument;
    if (!edWin || !edDoc) return '';
    const editorEl = edDoc.getElementById('editor');
    if (!editorEl) return '';

    const sel = edWin.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return '';

    const range = sel.getRangeAt(0);
    if (!editorEl.contains(range.commonAncestorContainer)) return '';

    const fragment = range.cloneContents();
    const STRUCTURAL_TAGS = new Set([...BLOCK_TAGS, 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td']);
    const INLINE_SEMANTIC_TAGS = new Set(['strong', 'b', 'em', 'i', 'del', 's', 'strike', 'mark', 'code', 'a', 'sub', 'sup']);

    let fragHasBlocks = false;
    for (const child of fragment.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE && STRUCTURAL_TAGS.has(child.tagName.toLowerCase())) {
        fragHasBlocks = true;
        break;
      }
    }

    const wrapInTag = (node, tagName, copyAttrsFrom) => {
      const wrapper = edDoc.createElement(tagName);
      if (copyAttrsFrom && tagName === 'a') {
        const href = copyAttrsFrom.getAttribute('href');
        if (href) wrapper.setAttribute('href', href);
      }
      wrapper.appendChild(node);
      return wrapper;
    };

    let cur = range.commonAncestorContainer;
    if (cur.nodeType === Node.TEXT_NODE) cur = cur.parentElement;

    const ancestors = [];
    let p = cur;
    while (p && p !== editorEl) {
      if (p.nodeType === Node.ELEMENT_NODE) ancestors.push(p);
      p = p.parentElement;
    }

    // Selection inside a code block
    const preAncestor = ancestors.find((el) => el.tagName.toLowerCase() === 'pre');
    if (preAncestor) {
      const temp = edDoc.createElement('div');
      temp.appendChild(fragment);
      temp.querySelectorAll('.code-header').forEach((n) => n.remove());
      const rawCode = (temp.textContent || '').replace(/\u00A0/g, ' ').replace(/\n+$/, '');
      return rawCode ? `<pre><code>${escapeHtmlText(rawCode)}</code></pre>` : '';
    }

    let wrapped = fragment;

    if (!fragHasBlocks) {
      let nearestBlock = null;
      for (const anc of ancestors) {
        const tag = anc.tagName.toLowerCase();
        if (STRUCTURAL_TAGS.has(tag)) {
          nearestBlock = anc;
          break;
        }
        if (INLINE_SEMANTIC_TAGS.has(tag)) {
          wrapped = wrapInTag(wrapped, tag, anc);
        }
      }

      const tempInline = edDoc.createElement('div');
      tempInline.appendChild(wrapped);
      const cleanInlineHtml = serializeInlineChildren(tempInline);
      if (!cleanInlineHtml) return '';

      if (nearestBlock) {
        const btag = nearestBlock.tagName.toLowerCase();
        const selText = range.toString().replace(/\u00A0/g, ' ').trim();
        const blockText = (nearestBlock.textContent || '').replace(/\u00A0/g, ' ').trim();
        const coversWholeBlock = selText.length > 0 && selText === blockText;

        if (/^h[1-6]$/.test(btag)) {
          return `<${btag}>${cleanInlineHtml}</${btag}>`;
        }
        if (btag === 'blockquote') {
          return `<blockquote>\n  <p>${cleanInlineHtml}</p>\n</blockquote>`;
        }
        if (btag === 'li' && coversWholeBlock) {
          const listParent = nearestBlock.parentElement;
          const listTag = listParent && listParent.tagName.toLowerCase() === 'ol' ? 'ol' : 'ul';
          const cb = nearestBlock.querySelector(':scope > input[type="checkbox"]');
          if (cb) {
            const cbTag = cb.checked
              ? '<input type="checkbox" checked disabled>'
              : '<input type="checkbox" disabled>';
            return `<${listTag}>\n  <li>${cbTag} ${cleanInlineHtml}</li>\n</${listTag}>`;
          }
          return `<${listTag}>\n  <li>${cleanInlineHtml}</li>\n</${listTag}>`;
        }
        if ((btag === 'p' || btag === 'div') && coversWholeBlock) {
          if (nearestBlock.parentElement && nearestBlock.parentElement.tagName.toLowerCase() === 'blockquote') {
            return `<blockquote>\n  <p>${cleanInlineHtml}</p>\n</blockquote>`;
          }
          return `<p>${cleanInlineHtml}</p>`;
        }
      }

      return cleanInlineHtml;
    }

    // Multi-block or structural selection
    const container = edDoc.createElement('div');
    const commonTag = cur && cur.nodeType === Node.ELEMENT_NODE ? cur.tagName.toLowerCase() : '';
    if (commonTag === 'ul' || commonTag === 'ol' || commonTag === 'blockquote' || commonTag === 'table') {
      container.appendChild(wrapInTag(wrapped, commonTag));
    } else if (commonTag === 'tbody' || commonTag === 'thead' || commonTag === 'tfoot' || commonTag === 'tr') {
      const tbl = edDoc.createElement('table');
      if (commonTag === 'tr') {
        const tr = edDoc.createElement('tr');
        tr.appendChild(wrapped);
        tbl.appendChild(tr);
      } else {
        tbl.appendChild(wrapInTag(wrapped, commonTag));
      }
      container.appendChild(tbl);
    } else {
      container.appendChild(wrapped);
    }

    return serializeContainerBlocks(container, '');
  }

  async function copySelectedCleanHtml() {
    const cleanHtml = getCleanSelectedHtml();
    if (!cleanHtml) {
      showToast('No text selected');
      return;
    }
    await api.writeClipboard(cleanHtml);
    showToast('Copied clean HTML to clipboard');
  }

  async function exportHtml() {
    const bodyHtml = getCleanExportHtml();
    const res = await api.exportHtml({ title: currentDoc.title, bodyHtml });
    if (!res || res.canceled) return;
    if (res.error) {
      showToast(res.error);
    } else {
      showToast('Exported HTML successfully');
    }
  }

  async function exportPdf() {
    const bodyHtml = getCleanExportHtml();
    const res = await api.exportPdf({ title: currentDoc.title, bodyHtml });
    if (!res || res.canceled) return;
    if (res.error) {
      showToast(res.error);
    } else {
      showToast('Exported PDF successfully');
    }
  }

  // --- Drawer Controls ---

  function openDrawer() {
    sidebarDrawer.classList.remove('closed');
    drawerBackdrop.classList.remove('hidden');
  }

  function closeDrawer() {
    sidebarDrawer.classList.add('closed');
    drawerBackdrop.classList.add('hidden');
  }

  function toggleDrawer() {
    if (sidebarDrawer.classList.contains('closed')) {
      openDrawer();
    } else {
      closeDrawer();
    }
  }

  // --- Overflow Menu Controls ---

  function closeOverflowMenu() {
    overflowMenu.classList.add('hidden');
    actionOverflow.setAttribute('aria-expanded', 'false');
    document.querySelectorAll('.menu-submenu-trigger').forEach((el) => el.classList.remove('open'));
  }

  function toggleOverflowMenu() {
    const isHidden = overflowMenu.classList.contains('hidden');
    if (isHidden) {
      overflowMenu.classList.remove('hidden');
      actionOverflow.setAttribute('aria-expanded', 'true');
    } else {
      closeOverflowMenu();
    }
  }

  // --- Search Bar Controls ---

  function toggleSearchBar(forceOpen) {
    const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : searchBar.classList.contains('hidden');
    if (shouldOpen) {
      searchBar.classList.remove('hidden');
      etSearch.focus();
      etSearch.select();
    } else {
      searchBar.classList.add('hidden');
      etSearch.value = '';
      const ed = getEditorApi();
      if (ed) ed.clearFind();
      focusEditor();
    }
  }

  function performFind(forward) {
    const query = etSearch.value;
    const ed = getEditorApi();
    if (!ed) return;
    if (!query) {
      ed.clearFind();
      return;
    }
    ed.find(query, forward);
  }

  // --- Insert Link Dialog ---

  async function showInsertLinkDialog(prefilledText) {
    etLinkText.value = prefilledText || '';
    let initialUrl = 'https://';
    try {
      const clipText = (await api.readClipboard()).trim();
      if (/^https?:\/\//i.test(clipText)) {
        initialUrl = clipText;
      }
    } catch {
      // ignore clipboard errors
    }
    etLinkUrl.value = initialUrl;
    linkDialogOverlay.classList.remove('hidden');
    etLinkUrl.focus();
    etLinkUrl.select();
  }

  function closeInsertLinkDialog() {
    linkDialogOverlay.classList.add('hidden');
    focusEditor();
  }

  function confirmInsertLink() {
    let url = etLinkUrl.value.trim();
    const text = etLinkText.value.trim();
    if (!url || url === 'https://' || url === 'http://') {
      closeInsertLinkDialog();
      return;
    }
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url)) {
      url = `https://${url}`;
    }
    linkDialogOverlay.classList.add('hidden');
    editorFrame.focus();
    const ed = getEditorApi();
    if (ed) {
      ed.insertLink(url, text);
    }
  }

  function focusEditor() {
    try {
      editorFrame.focus();
      const edDoc = editorFrame.contentDocument;
      const el = edDoc && edDoc.getElementById('editor');
      if (el) el.focus();
    } catch {
      // ignore
    }
  }

  // --- Wire AndroidApp Bridge inside the Editor Iframe ---

  function attachEditorBridge() {
    const win = editorFrame.contentWindow;
    const doc = editorFrame.contentDocument;
    if (!win || !doc || !win.editor) return;
    if (win.__typecraftBridgeAttached) return;
    win.__typecraftBridgeAttached = true;

    win.AndroidApp = {
      onStatsUpdated(words, chars, readTimeMinutes, line, col) {
        tvStats.textContent = `${words} words  \u2022  ${chars} chars  \u2022  ${readTimeMinutes} min read`;
        tvCursorPos.textContent = `Ln ${line}, Col ${col}`;
      },

      onOutlineUpdated(jsonString) {
        try {
          const items = JSON.parse(jsonString);
          renderOutline(items);
        } catch (err) {
          console.error('Outline parse error:', err);
        }
      },

      onContentChanged() {
        if (!currentDoc.isDirty) {
          currentDoc.isDirty = true;
          updateTitleAndStatus();
        }
        scheduleAutoSave();
      },

      requestSave() {
        saveCurrentDocument();
      },

      requestOpen() {
        openDocumentPicker();
      },

      requestNew() {
        createNewDocument();
      },

      requestFind() {
        toggleSearchBar(true);
      },

      requestInsertLink(selectedText) {
        showInsertLinkDialog(selectedText);
      }
    };

    // Forward global shortcuts inside the iframe (Ctrl+Shift+S, Ctrl+Shift+C, Escape)
    doc.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveCurrentDocument({ forceSaveAs: true });
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        copySelectedCleanHtml();
      } else if (e.key === 'Escape') {
        if (!searchBar.classList.contains('hidden')) {
          toggleSearchBar(false);
        }
        closeOverflowMenu();
        closeDrawer();
      }
    });

    // Close overflow menu when clicking inside editor
    doc.addEventListener('mousedown', () => {
      closeOverflowMenu();
    });

    // Open links with Ctrl+Click in default Windows browser
    doc.addEventListener('click', (e) => {
      const anchor = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (anchor && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        const href = anchor.getAttribute('href');
        if (href && /^https?:\/\//i.test(href)) {
          api.openExternal(href);
        }
      }
    });

    // Support drag-and-drop .md files onto the editor iframe
    doc.addEventListener('dragover', (e) => {
      e.preventDefault();
    });
    doc.addEventListener('drop', (e) => {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        const filePath = api.getPathForFile(file);
        if (filePath) openFileByPath(filePath);
      }
    });

    isEditorReady = true;

    // Apply saved theme, font, focus/typewriter modes
    applyTheme(state.theme, false);
    applyFont(state.font, false);
    applyFocusMode(state.focusMode, false);
    applyTypewriterMode(state.typewriterMode, false);

    // Load pending document content
    if (pendingContent !== null && win.editor) {
      win.editor.setContent(pendingContent);
      pendingContent = null;
    }
  }

  editorFrame.addEventListener('load', attachEditorBridge);

  // --- Toolbar & Menu Event Listeners ---

  btnMenu.addEventListener('click', toggleDrawer);
  actionOutline.addEventListener('click', toggleDrawer);
  drawerBackdrop.addEventListener('click', closeDrawer);

  actionNew.addEventListener('click', createNewDocument);
  btnDrawerNewFile.addEventListener('click', () => {
    createNewDocument();
    closeDrawer();
  });
  actionOpen.addEventListener('click', openDocumentPicker);
  actionSave.addEventListener('click', () => saveCurrentDocument());
  actionSearch.addEventListener('click', () => toggleSearchBar());

  actionOverflow.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleOverflowMenu();
  });

  document.addEventListener('click', (e) => {
    if (!overflowMenu.contains(e.target) && !actionOverflow.contains(e.target)) {
      closeOverflowMenu();
    }
  });

  // Submenu click support in addition to hover
  document.querySelectorAll('.menu-submenu-trigger > .menu-item').forEach((triggerBtn) => {
    triggerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const parent = triggerBtn.parentElement;
      const wasOpen = parent.classList.contains('open');
      document.querySelectorAll('.menu-submenu-trigger').forEach((el) => el.classList.remove('open'));
      if (!wasOpen) parent.classList.add('open');
    });
  });

  menuFocusMode.addEventListener('click', () => {
    applyFocusMode(!state.focusMode);
    closeOverflowMenu();
  });

  menuTypewriterMode.addEventListener('click', () => {
    applyTypewriterMode(!state.typewriterMode);
    closeOverflowMenu();
  });

  menuFormattingToolbar.addEventListener('click', () => {
    applyFormattingToolbar(!state.showFormattingToolbar);
    closeOverflowMenu();
  });

  document.querySelectorAll('#submenuTheme .radio-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyTheme(btn.dataset.theme);
      closeOverflowMenu();
    });
  });

  document.querySelectorAll('#submenuFont .radio-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyFont(btn.dataset.font);
      closeOverflowMenu();
    });
  });

  menuSaveAs.addEventListener('click', () => {
    closeOverflowMenu();
    saveCurrentDocument({ forceSaveAs: true });
  });

  menuExportHtml.addEventListener('click', () => {
    closeOverflowMenu();
    exportHtml();
  });

  menuExportPdf.addEventListener('click', () => {
    closeOverflowMenu();
    exportPdf();
  });

  menuAbout.addEventListener('click', () => {
    closeOverflowMenu();
    showToast('Typecraft 1.0 - Desktop Markdown Editor', 3500);
  });

  // --- Formatting Toolbar Listeners (prevent stealing editor focus/selection!) ---

  const formattingActions = [
    ['btnP', (ed) => ed.setParagraph()],
    ['btnH1', (ed) => ed.setHeading(1)],
    ['btnH2', (ed) => ed.setHeading(2)],
    ['btnH3', (ed) => ed.setHeading(3)],
    ['btnBold', (ed) => ed.toggleBold()],
    ['btnItalic', (ed) => ed.toggleItalic()],
    ['btnLink', (ed) => ed.prepareInsertLink()],
    ['btnCode', (ed) => ed.insertCodeBlock('kotlin')],
    ['btnTable', (ed) => ed.insertTable(3, 3)],
    ['btnTaskList', (ed) => ed.insertTaskList()],
    ['btnBulletList', (ed) => ed.insertBulletList()],
    ['btnQuote', (ed) => ed.insertQuote()],
    ['btnMath', (ed) => ed.insertMathBlock()],
    ['btnUndo', (ed) => ed.undo()],
    ['btnRedo', (ed) => ed.redo()]
  ];

  formattingActions.forEach(([id, fn]) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    // Prevent losing focus/selection inside the iframe when clicking toolbar buttons
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', () => {
      const ed = getEditorApi();
      if (!ed) return;
      if (id !== 'btnLink' && document.activeElement !== editorFrame) {
        focusEditor();
      }
      fn(ed);
    });
  });

  // --- Search Bar Listeners ---

  etSearch.addEventListener('input', () => {
    performFind(true);
  });

  etSearch.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      performFind(!e.shiftKey);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      toggleSearchBar(false);
    }
  });

  btnSearchPrev.addEventListener('click', () => performFind(false));
  btnSearchNext.addEventListener('click', () => performFind(true));
  btnSearchClose.addEventListener('click', () => toggleSearchBar(false));

  // --- Insert Link Dialog Listeners ---

  btnLinkCancel.addEventListener('click', closeInsertLinkDialog);
  btnLinkInsert.addEventListener('click', confirmInsertLink);
  linkDialogOverlay.addEventListener('click', (e) => {
    if (e.target === linkDialogOverlay) closeInsertLinkDialog();
  });

  [etLinkText, etLinkUrl].forEach((input) => {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        confirmInsertLink();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeInsertLinkDialog();
      }
    });
  });

  // --- Shell-level Keyboard Shortcuts ---

  document.addEventListener('keydown', (e) => {
    if (!linkDialogOverlay.classList.contains('hidden')) {
      if (e.key === 'Escape') closeInsertLinkDialog();
      return;
    }

    if (e.key === 'Escape') {
      if (!overflowMenu.classList.contains('hidden')) {
        closeOverflowMenu();
      } else if (!sidebarDrawer.classList.contains('closed')) {
        closeDrawer();
      } else if (!searchBar.classList.contains('hidden')) {
        toggleSearchBar(false);
      }
      return;
    }

    if (e.ctrlKey || e.metaKey) {
      const key = e.key.toLowerCase();
      if (key === 's' && e.shiftKey) {
        e.preventDefault();
        saveCurrentDocument({ forceSaveAs: true });
      } else if (key === 'c' && e.shiftKey) {
        e.preventDefault();
        copySelectedCleanHtml();
      } else if (key === 's') {
        e.preventDefault();
        saveCurrentDocument();
      } else if (key === 'o') {
        e.preventDefault();
        openDocumentPicker();
      } else if (key === 'n') {
        e.preventDefault();
        createNewDocument();
      } else if (key === 'f') {
        e.preventDefault();
        toggleSearchBar(true);
      }
    }
  });

  // Drag-and-drop on shell window
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', (e) => {
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      const filePath = api.getPathForFile(file);
      if (filePath) openFileByPath(filePath);
    }
  });

  // External open / close hooks from main process
  api.onOpenExternalFile((filePath) => {
    openFileByPath(filePath);
  });

  api.onSaveAndClose(async () => {
    const saved = await saveCurrentDocument();
    if (saved) {
      api.confirmClose();
    }
  });

  // --- Bootstrap ---

  async function init() {
    const initial = await api.getInitialState();
    const prefs = initial.prefs || {};
    state.theme = prefs.theme || 'default';
    state.font = prefs.font || 'sans';
    state.focusMode = !!prefs.focusMode;
    state.typewriterMode = !!prefs.typewriterMode;
    state.showFormattingToolbar = prefs.showFormattingToolbar !== false;

    renderRecentFiles(prefs.recentDocuments || []);
    applyTheme(state.theme, false);
    applyFont(state.font, false);
    applyFocusMode(state.focusMode, false);
    applyTypewriterMode(state.typewriterMode, false);
    applyFormattingToolbar(state.showFormattingToolbar, false);

    if (initial.initialFile) {
      loadDocument(initial.initialFile);
    } else {
      loadDocument(initial.sampleDocument);
    }

    // If iframe already finished loading editor.html before init() resolved
    if (editorFrame.contentWindow && editorFrame.contentWindow.editor && !isEditorReady) {
      attachEditorBridge();
    }
  }

  init();
})();

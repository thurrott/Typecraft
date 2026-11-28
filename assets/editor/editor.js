// Typecraft Core Editor Engine
(function () {
  'use strict';

  const editor = document.getElementById('editor');
  let isDirty = false;
  let focusModeEnabled = false;
  let typewriterModeEnabled = false;
  let headingIdCounter = 0;
  let searchMatches = [];
  let currentSearchIndex = -1;
  let savedRange = null;

  // --- Utility Functions ---

  function saveSelection() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedRange = sel.getRangeAt(0).cloneRange();
    } else {
      savedRange = null;
    }
  }

  function restoreSelection() {
    if (savedRange) {
      editor.focus();
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(savedRange);
    }
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function getActiveBlock() {
    const selection = window.getSelection();
    if (!selection.rangeCount) return null;
    let node = selection.getRangeAt(0).startContainer;
    while (node && node.parentElement !== editor && node !== editor) {
      node = node.parentElement;
    }
    return node !== editor ? node : null;
  }

  // --- Inline Markdown Parser (Markdown -> HTML) ---

  function parseInlineMarkdown(text) {
    if (!text) return '';
    let res = escapeHtml(text);

    // Math inline: $formula$
    res = res.replace(/\$([^\$\n]+)\$/g, '<span class="math-inline" data-math="$1">\\($1\\)</span>');

    // Code inline: `code`
    res = res.replace(/`([^`\n]+)`/g, '<code>$1</code>');

    // Bold: **text** or __text__
    res = res.replace(/\*\*([^\*\n]+)\*\*/g, '<strong>$1</strong>');
    res = res.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');

    // Italic: *text* or _text_
    res = res.replace(/\*([^\*\n]+)\*/g, '<em>$1</em>');
    res = res.replace(/_([^_\n]+)_/g, '<em>$1</em>');

    // Strikethrough: ~~text~~
    res = res.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');

    // Highlight: ==text==
    res = res.replace(/==([^=\n]+)==/g, '<mark>$1</mark>');

    // Links: [title](url)
    res = res.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank">$1</a>');

    return res;
  }

  function markdownToHtml(md) {
    if (!md || !md.trim()) return '<p><br></p>';

    // Strip UTF-8 BOM and normalize Windows CRLF / legacy CR line endings to LF
    const normalized = md.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const lines = normalized.split('\n');
    let html = '';
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      // Code Block: ```
      if (line.trim().startsWith('```')) {
        const lang = line.trim().slice(3).trim() || 'code';
        let codeLines = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(escapeHtml(lines[i]));
          i++;
        }
        i++; // skip closing ```
        html += `<pre data-lang="${lang}"><div class="code-header"><span>${lang}</span></div><code>${codeLines.join('\n')}</code></pre>`;
        continue;
      }

      // Math Block: $$
      if (line.trim().startsWith('$$')) {
        let mathLines = [];
        const singleLine = line.trim().slice(2).trim();
        if (singleLine.endsWith('$$') && singleLine.length > 2) {
          mathLines.push(singleLine.slice(0, -2).trim());
          i++;
        } else {
          i++;
          while (i < lines.length && !lines[i].trim().startsWith('$$')) {
            mathLines.push(lines[i]);
            i++;
          }
          i++; // skip closing $$
        }
        const formula = mathLines.join('\n');
        html += `<div class="math-block" data-math="${escapeHtml(formula)}">\\[${escapeHtml(formula)}\\]</div>`;
        continue;
      }

      // Table: | col1 | col2 |
      if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
        const tableLines = [];
        while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
          tableLines.push(lines[i].trim());
          i++;
        }

        if (tableLines.length >= 2) {
          const headerCells = tableLines[0].slice(1, -1).split('|').map(c => c.trim());
          // line 1 is separator |---|---|
          const bodyLines = tableLines.slice(2);

          let tHtml = '<table><thead><tr>';
          headerCells.forEach(c => {
            tHtml += `<th>${parseInlineMarkdown(c)}</th>`;
          });
          tHtml += '</tr></thead><tbody>';

          bodyLines.forEach(r => {
            const cells = r.slice(1, -1).split('|').map(c => c.trim());
            tHtml += '<tr>';
            cells.forEach(c => {
              tHtml += `<td>${parseInlineMarkdown(c)}</td>`;
            });
            tHtml += '</tr>';
          });
          tHtml += '</tbody></table>';
          html += tHtml;
          continue;
        }
      }

      // Headings (ATX: # .. ######, allowing up to 3 leading spaces and optional closing #)
      const hMatch = line.match(/^\s{0,3}(#{1,6})(?:\s+(.*?))?(?:\s+#+\s*)?$/);
      if (hMatch && (hMatch[2] !== undefined || /^\s{0,3}#{1,6}\s*$/.test(line))) {
        const level = hMatch[1].length;
        const text = (hMatch[2] || '').trim();
        headingIdCounter++;
        const id = `heading-${headingIdCounter}`;
        html += `<h${level} id="${id}">${parseInlineMarkdown(text)}</h${level}>`;
        i++;
        continue;
      }

      // Horizontal Rule
      if (/^(\*\*\*|---|___)$/.test(line.trim())) {
        html += '<hr>';
        i++;
        continue;
      }

      // Blockquote
      if (line.trim().startsWith('>')) {
        let bLines = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          bLines.push(lines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        html += `<blockquote><p>${bLines.map(parseInlineMarkdown).join('<br>')}</p></blockquote>`;
        continue;
      }

      // Task List: - [ ] or - [x]
      const taskMatch = line.match(/^\s*[-\*\+]\s+\[([ xX])\]\s+(.*)$/);
      if (taskMatch) {
        let tItems = [];
        while (i < lines.length) {
          const tm = lines[i].match(/^\s*[-\*\+]\s+\[([ xX])\]\s+(.*)$/);
          if (!tm) break;
          const checked = tm[1].toLowerCase() === 'x';
          const content = parseInlineMarkdown(tm[2]);
          tItems.push(`<li class="task-item ${checked ? 'completed' : ''}"><input type="checkbox" ${checked ? 'checked' : ''}><span>${content}</span></li>`);
          i++;
        }
        html += `<ul>${tItems.join('')}</ul>`;
        continue;
      }

      // Bullet List
      if (/^\s*[-\*\+]\s+/.test(line)) {
        let uItems = [];
        while (i < lines.length && /^\s*[-\*\+]\s+/.test(lines[i])) {
          const itemText = lines[i].replace(/^\s*[-\*\+]\s+/, '');
          uItems.push(`<li>${parseInlineMarkdown(itemText)}</li>`);
          i++;
        }
        html += `<ul>${uItems.join('')}</ul>`;
        continue;
      }

      // Numbered List
      if (/^\s*\d+\.\s+/.test(line)) {
        let oItems = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          const itemText = lines[i].replace(/^\s*\d+\.\s+/, '');
          oItems.push(`<li>${parseInlineMarkdown(itemText)}</li>`);
          i++;
        }
        html += `<ol>${oItems.join('')}</ol>`;
        continue;
      }

      // Empty line
      if (!line.trim()) {
        i++;
        continue;
      }

      // Normal paragraph
      html += `<p>${parseInlineMarkdown(line)}</p>`;
      i++;
    }

    return html || '<p><br></p>';
  }

  // --- HTML -> Markdown Serializer ---

  function nodeToMarkdown(node) {
    if (!node) return '';

    // Text node
    if (node.nodeType === Node.TEXT_NODE) {
      return node.nodeValue.replace(/\u200B/g, '');
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const tag = node.tagName.toLowerCase();

    // Check inner children markdown
    let innerMd = '';
    node.childNodes.forEach(child => {
      innerMd += nodeToMarkdown(child);
    });

    switch (tag) {
      case 'h1': return `\n\n# ${innerMd.trim()}\n\n`;
      case 'h2': return `\n\n## ${innerMd.trim()}\n\n`;
      case 'h3': return `\n\n### ${innerMd.trim()}\n\n`;
      case 'h4': return `\n\n#### ${innerMd.trim()}\n\n`;
      case 'h5': return `\n\n##### ${innerMd.trim()}\n\n`;
      case 'h6': return `\n\n###### ${innerMd.trim()}\n\n`;
      case 'p': return `\n\n${innerMd.trim()}\n\n`;
      case 'strong':
      case 'b': return `**${innerMd}**`;
      case 'em':
      case 'i': return `*${innerMd}*`;
      case 'del':
      case 's': return `~~${innerMd}~~`;
      case 'mark': return `==${innerMd}==`;
      case 'code':
        if (node.parentElement && node.parentElement.tagName.toLowerCase() === 'pre') {
          return innerMd;
        }
        return `\`${innerMd}\``;
      case 'pre': {
        const lang = node.getAttribute('data-lang') || '';
        const code = node.querySelector('code');
        const codeText = code ? code.innerText : innerMd;
        return `\n\n\`\`\`${lang}\n${codeText.trim()}\n\`\`\`\n\n`;
      }
      case 'blockquote': {
        const pLines = innerMd.trim().split('\n').map(l => `> ${l}`).join('\n');
        return `\n\n${pLines}\n\n`;
      }
      case 'hr': return '\n\n---\n\n';
      case 'a': {
        const href = node.getAttribute('href') || '';
        return `[${innerMd}](${href})`;
      }
      case 'li': {
        if (node.classList.contains('task-item')) {
          const cb = node.querySelector('input[type="checkbox"]');
          const checked = cb && cb.checked ? 'x' : ' ';
          const span = node.querySelector('span');
          const text = span ? nodeToMarkdown(span).trim() : innerMd.trim();
          return `- [${checked}] ${text}\n`;
        }
        return `- ${innerMd.trim()}\n`;
      }
      case 'ul':
      case 'ol':
        return `\n\n${innerMd}\n\n`;
      case 'table': {
        let tableMd = '\n\n';
        const rows = Array.from(node.querySelectorAll('tr'));
        if (rows.length > 0) {
          const headerCells = Array.from(rows[0].querySelectorAll('th, td'));
          tableMd += '| ' + headerCells.map(c => nodeToMarkdown(c).trim()).join(' | ') + ' |\n';
          tableMd += '| ' + headerCells.map(() => '---').join(' | ') + ' |\n';

          for (let r = 1; r < rows.length; r++) {
            const cells = Array.from(rows[r].querySelectorAll('td'));
            tableMd += '| ' + cells.map(c => nodeToMarkdown(c).trim()).join(' | ') + ' |\n';
          }
        }
        return tableMd + '\n\n';
      }
      case 'div':
        if (node.classList.contains('math-block')) {
          const math = node.getAttribute('data-math') || innerMd.trim();
          return `\n\n$$\n${math}\n$$\n\n`;
        }
        return innerMd;
      case 'span':
        if (node.classList.contains('math-inline')) {
          const math = node.getAttribute('data-math') || innerMd.trim();
          return `$${math}$`;
        }
        return innerMd;
      case 'br': return '\n';
      default: return innerMd;
    }
  }

  function htmlToMarkdown() {
    let md = '';
    editor.childNodes.forEach(child => {
      md += nodeToMarkdown(child);
    });
    // Normalize clean double newlines
    return md.replace(/\n{3,}/g, '\n\n').trim();
  }

  // --- Statistics & Outline Extraction ---

  function updateStatistics() {
    const text = editor.innerText || '';
    const trimmed = text.trim();
    const words = trimmed ? (trimmed.match(/\S+/g) || []).length : 0;
    const chars = text.length;
    const readingTime = Math.ceil(words / 200);

    // Caret line and column
    let line = 1, col = 1;
    const sel = window.getSelection();
    if (sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      const preCaretRange = range.cloneRange();
      preCaretRange.selectNodeContents(editor);
      preCaretRange.setEnd(range.endContainer, range.endOffset);
      const preText = preCaretRange.toString();
      const lines = preText.split('\n');
      line = lines.length;
      col = lines[lines.length - 1].length + 1;
    }

    if (window.AndroidApp && window.AndroidApp.onStatsUpdated) {
      window.AndroidApp.onStatsUpdated(words, chars, readingTime, line, col);
    }
  }

  function updateOutline() {
    const headings = editor.querySelectorAll('h1, h2, h3, h4, h5, h6');
    const outline = [];

    headings.forEach((h, idx) => {
      if (!h.id) {
        h.id = `heading-${idx + 1}`;
      }
      outline.push({
        id: h.id,
        level: parseInt(h.tagName.substring(1)),
        text: h.innerText.trim()
      });
    });

    if (window.AndroidApp && window.AndroidApp.onOutlineUpdated) {
      window.AndroidApp.onOutlineUpdated(JSON.stringify(outline));
    }
  }

  // --- Focus Mode & Typewriter Mode ---

  function updateFocusMode() {
    if (!focusModeEnabled) return;
    const active = getActiveBlock();
    editor.childNodes.forEach(child => {
      if (child.nodeType === Node.ELEMENT_NODE) {
        if (child === active) {
          child.classList.add('focus-active');
        } else {
          child.classList.remove('focus-active');
        }
      }
    });
  }

  function updateTypewriterMode() {
    if (!typewriterModeEnabled) return;
    const sel = window.getSelection();
    if (sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (rect.top > 0) {
      const targetY = window.innerHeight * 0.45;
      const diff = rect.top - targetY;
      if (Math.abs(diff) > 20) {
        window.scrollBy({ top: diff, behavior: 'smooth' });
      }
    }
  }

  // --- Typora-Style Live Input Trigger Handlers ---

  editor.addEventListener('input', (e) => {
    isDirty = true;
    updateStatistics();
    updateOutline();
    updateFocusMode();
    updateTypewriterMode();

    if (window.AndroidApp && window.AndroidApp.onContentChanged) {
      window.AndroidApp.onContentChanged();
    }

    // Auto-transform markdown block shortcuts upon space
    if (e.inputType === 'insertText' && (e.data === ' ' || e.data === '\u00A0')) {
      handleBlockTransform();
    }
  });

  function isAtStartOfContainer(node, container) {
    try {
      const r = document.createRange();
      r.setStart(container, 0);
      r.setEnd(node, 0);
      return r.toString().replace(/\u00A0/g, ' ').trim() === '';
    } catch {
      return false;
    }
  }

  function moveRemainingContent(fromEl, toEl) {
    while (fromEl.firstChild) {
      const child = fromEl.firstChild;
      if (child.nodeType === Node.TEXT_NODE && child.nodeValue === '') {
        fromEl.removeChild(child);
        continue;
      }
      toEl.appendChild(child);
    }
    const hasContent = (toEl.textContent || '').length > 0 || toEl.querySelector('img, input, code, a, strong, em');
    if (!hasContent) {
      toEl.innerHTML = '<br>';
    }
    return hasContent;
  }

  function placeCaretAtStart(el) {
    const sel = window.getSelection();
    if (!sel) return;
    const r = document.createRange();
    if (el.firstChild && el.firstChild.nodeType === Node.TEXT_NODE) {
      r.setStart(el.firstChild, 0);
    } else {
      r.setStart(el, 0);
    }
    r.collapse(true);
    sel.removeAllRanges();
    sel.addRange(r);
  }

  function placeCaretInElement(el, atEnd = false) {
    const sel = window.getSelection();
    if (!sel) return;
    const r = document.createRange();
    r.selectNodeContents(el);
    r.collapse(!atEnd);
    sel.removeAllRanges();
    sel.addRange(r);
  }

  function replaceBlockElement(curBlock, node, newEl) {
    if (curBlock && curBlock !== editor && curBlock.parentNode === editor) {
      curBlock.replaceWith(newEl);
    } else if (node && node.parentNode) {
      node.parentNode.replaceChild(newEl, node);
    } else {
      editor.appendChild(newEl);
    }
  }

  function handleBlockTransform() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    const node = range.startContainer;
    if (node.nodeType !== Node.TEXT_NODE) return;

    // Never transform markdown syntax inside code blocks
    if (node.parentElement && node.parentElement.closest('pre')) return;

    const text = node.nodeValue || '';
    const offset = range.startOffset;
    const prefix = text.slice(0, offset).replace(/\u00A0/g, ' ');
    const li = node.parentElement ? node.parentElement.closest('li') : null;
    const curBlock = getActiveBlock();
    const container = (li && editor.contains(li)) ? li : (curBlock || editor);

    if (!isAtStartOfContainer(node, container)) return;

    // Task list inside an existing bullet item: typing "[ ] " or "[x] " after "- "
    if (li && editor.contains(li) && !li.classList.contains('task-item')) {
      const liTaskMatch = prefix.match(/^\[([ xX]?)\] $/);
      if (liTaskMatch) {
        const checked = liTaskMatch[1].toLowerCase() === 'x';
        const remainder = text.slice(offset);
        li.className = `task-item${checked ? ' completed' : ''}`;
        li.innerHTML = `<input type="checkbox"${checked ? ' checked' : ''}><span></span>`;
        const span = li.querySelector('span');
        if (remainder) {
          span.textContent = remainder;
          placeCaretInElement(span, false);
        } else {
          span.appendChild(document.createTextNode('\u200B'));
          placeCaretInElement(span, true);
        }
        updateStatistics();
        return;
      }
    }

    if (li) return;

    // Check heading: # , ## , ###
    const hMatch = prefix.match(/^(#{1,6}) $/);
    if (hMatch) {
      const level = hMatch[1].length;
      node.deleteData(0, offset);
      headingIdCounter++;
      const heading = document.createElement(`h${level}`);
      heading.id = `heading-${headingIdCounter}`;
      if (curBlock && curBlock !== editor) {
        moveRemainingContent(curBlock, heading);
      } else {
        heading.textContent = node.nodeValue || '';
        if (!heading.textContent) heading.innerHTML = '<br>';
      }
      replaceBlockElement(curBlock, node, heading);
      placeCaretAtStart(heading);
      updateOutline();
      updateStatistics();
      return;
    }

    // Check Blockquote: >
    if (prefix === '> ') {
      node.deleteData(0, offset);
      const bq = document.createElement('blockquote');
      const p = document.createElement('p');
      if (curBlock && curBlock !== editor) {
        moveRemainingContent(curBlock, p);
      } else {
        p.textContent = node.nodeValue || '';
        if (!p.textContent) p.innerHTML = '<br>';
      }
      bq.appendChild(p);
      replaceBlockElement(curBlock, node, bq);
      placeCaretAtStart(p);
      updateStatistics();
      return;
    }

    // Check Unordered List: - or *
    if (prefix === '- ' || prefix === '* ') {
      node.deleteData(0, offset);
      const ul = document.createElement('ul');
      const item = document.createElement('li');
      if (curBlock && curBlock !== editor) {
        moveRemainingContent(curBlock, item);
      } else {
        item.textContent = node.nodeValue || '';
        if (!item.textContent) item.innerHTML = '<br>';
      }
      ul.appendChild(item);
      replaceBlockElement(curBlock, node, ul);
      placeCaretAtStart(item);
      updateStatistics();
      return;
    }

    // Check Ordered List: 1.
    if (prefix === '1. ') {
      node.deleteData(0, offset);
      const ol = document.createElement('ol');
      const item = document.createElement('li');
      if (curBlock && curBlock !== editor) {
        moveRemainingContent(curBlock, item);
      } else {
        item.textContent = node.nodeValue || '';
        if (!item.textContent) item.innerHTML = '<br>';
      }
      ol.appendChild(item);
      replaceBlockElement(curBlock, node, ol);
      placeCaretAtStart(item);
      updateStatistics();
      return;
    }

    // Check Task List: - [ ] or - [x]
    const taskMatch = prefix.match(/^- \[([ xX]?)\] $/);
    if (taskMatch) {
      const checked = taskMatch[1].toLowerCase() === 'x';
      node.deleteData(0, offset);
      const ul = document.createElement('ul');
      const taskLi = document.createElement('li');
      taskLi.className = `task-item${checked ? ' completed' : ''}`;
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = checked;
      const span = document.createElement('span');
      const remainder = curBlock && curBlock !== editor ? curBlock.textContent : node.nodeValue;
      span.textContent = remainder || '\u200B';
      taskLi.appendChild(cb);
      taskLi.appendChild(span);
      ul.appendChild(taskLi);
      replaceBlockElement(curBlock, node, ul);
      placeCaretInElement(span, !remainder);
      updateStatistics();
      return;
    }
  }

  // Handle Enter, Backspace, Tab in lists
  editor.addEventListener('keydown', (e) => {
    // List indentation via Tab / Shift+Tab
    if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) {
        document.execCommand('outdent', false, null);
      } else {
        document.execCommand('indent', false, null);
      }
      return;
    }

    // Enter in pre block should insert newline, not break out
    if (e.key === 'Enter') {
      const sel = window.getSelection();
      if (sel.rangeCount) {
        const node = sel.getRangeAt(0).startContainer;
        const pre = node.parentElement ? node.parentElement.closest('pre') : null;
        if (pre) {
          e.preventDefault();
          document.execCommand('insertLineBreak');
          return;
        }
      }
    }

    // Desktop Keyboard Shortcuts
    if (e.ctrlKey || e.metaKey) {
      const key = e.key.toLowerCase();
      if (key === 'b') {
        e.preventDefault();
        document.execCommand('bold', false, null);
      } else if (key === 'i') {
        e.preventDefault();
        document.execCommand('italic', false, null);
      } else if (key === 'k' && !e.shiftKey) {
        e.preventDefault();
        window.editor.prepareInsertLink();
      } else if (key === 's') {
        e.preventDefault();
        if (window.AndroidApp && window.AndroidApp.requestSave) {
          window.AndroidApp.requestSave();
        }
      } else if (key === 'o') {
        e.preventDefault();
        if (window.AndroidApp && window.AndroidApp.requestOpen) {
          window.AndroidApp.requestOpen();
        }
      } else if (key === 'n') {
        e.preventDefault();
        if (window.AndroidApp && window.AndroidApp.requestNew) {
          window.AndroidApp.requestNew();
        }
      } else if (key === 'f') {
        e.preventDefault();
        if (window.AndroidApp && window.AndroidApp.requestFind) {
          window.AndroidApp.requestFind();
        }
      } else if (key === '1') {
        e.preventDefault();
        document.execCommand('formatBlock', false, 'h1');
      } else if (key === '2') {
        e.preventDefault();
        document.execCommand('formatBlock', false, 'h2');
      } else if (key === '3') {
        e.preventDefault();
        document.execCommand('formatBlock', false, 'h3');
      } else if (key === '4') {
        e.preventDefault();
        document.execCommand('formatBlock', false, 'h4');
      } else if (key === '5') {
        e.preventDefault();
        document.execCommand('formatBlock', false, 'h5');
      } else if (key === '6') {
        e.preventDefault();
        document.execCommand('formatBlock', false, 'h6');
      } else if (key === '0') {
        e.preventDefault();
        setParagraph();
      }
    }
  });

  // Task list checkbox toggling
  editor.addEventListener('change', (e) => {
    if (e.target.matches('input[type="checkbox"]')) {
      const li = e.target.closest('li.task-item');
      if (li) {
        if (e.target.checked) {
          li.classList.add('completed');
        } else {
          li.classList.remove('completed');
        }
        isDirty = true;
        if (window.AndroidApp && window.AndroidApp.onContentChanged) {
          window.AndroidApp.onContentChanged();
        }
      }
    }
  });

  document.addEventListener('selectionchange', () => {
    updateStatistics();
    updateFocusMode();
    updateTypewriterMode();
  });

  function unwrapElement(el) {
    if (!el || !el.parentNode || el === editor) return;
    const parent = el.parentNode;
    while (el.firstChild) {
      parent.insertBefore(el.firstChild, el);
    }
    parent.removeChild(el);
  }

  function setParagraph() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;

    // 1. If text is selected, clear inline formatting (bold, italic, strike, links, code, mark, styles)
    if (!sel.isCollapsed) {
      document.execCommand('removeFormat', false, null);
      document.execCommand('unlink', false, null);

      const range = sel.getRangeAt(0);
      const isInlineCodeOrMark = (el) => {
        if (!el || el === editor || el.nodeType !== Node.ELEMENT_NODE) return false;
        const t = el.tagName.toLowerCase();
        if (t === 'code' && el.parentElement && el.parentElement.tagName.toLowerCase() === 'pre') {
          return false;
        }
        return t === 'code' || t === 'mark';
      };

      // Unwrap any enclosing inline <code> or <mark>
      let anc = range.commonAncestorContainer;
      if (anc.nodeType === Node.TEXT_NODE) anc = anc.parentElement;
      const toUnwrap = [];
      while (anc && anc !== editor) {
        if (isInlineCodeOrMark(anc)) toUnwrap.push(anc);
        anc = anc.parentElement;
      }

      // Also unwrap any <code> or <mark> inside the selection
      const root = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
        ? range.commonAncestorContainer
        : range.commonAncestorContainer.parentElement;
      if (root) {
        Array.from(root.querySelectorAll('code, mark')).forEach((el) => {
          if (isInlineCodeOrMark(el) && range.intersectsNode(el) && !toUnwrap.includes(el)) {
            toUnwrap.push(el);
          }
        });
      }

      toUnwrap.forEach(unwrapElement);
    }

    // 2. If inside a list item or blockquote, lift cleanly back to a normal paragraph
    const selNow = window.getSelection();
    if (selNow && selNow.rangeCount > 0) {
      const node = selNow.getRangeAt(0).startContainer;
      const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;

      const li = el ? el.closest('li') : null;
      if (li && editor.contains(li)) {
        if (li.classList.contains('task-item')) {
          const span = li.querySelector('span');
          const p = document.createElement('p');
          p.textContent = (span ? span.textContent : li.textContent) || '';
          const ul = li.parentElement;
          if (ul && ul.children.length === 1) {
            ul.replaceWith(p);
          } else if (ul) {
            li.remove();
            ul.insertAdjacentElement('afterend', p);
          }
          const r = document.createRange();
          r.selectNodeContents(p);
          r.collapse(false);
          selNow.removeAllRanges();
          selNow.addRange(r);
        } else {
          const list = li.closest('ul, ol');
          if (list) {
            document.execCommand(list.tagName.toLowerCase() === 'ol' ? 'insertOrderedList' : 'insertUnorderedList', false, null);
          }
        }
      }

      const bq = el ? el.closest('blockquote') : null;
      if (bq && editor.contains(bq)) {
        unwrapElement(bq);
      }
    }

    // 3. Convert active block(s) (h1..h6, etc.) to a normal <p>
    document.execCommand('formatBlock', false, 'p');

    // Clean up any stray inline-style <span> that Chromium's execCommand injects when un-listing
    const activeBlock = getActiveBlock();
    if (activeBlock && activeBlock.tagName && activeBlock.tagName.toLowerCase() === 'p') {
      Array.from(activeBlock.querySelectorAll('span[style]')).forEach(unwrapElement);
    }

    isDirty = true;
    updateStatistics();
    updateOutline();
    updateFocusMode();
    if (window.AndroidApp && window.AndroidApp.onContentChanged) {
      window.AndroidApp.onContentChanged();
    }
  }

  // --- Public API for Android WebView Bridge ---

  window.editor = {
    // Set Markdown content
    setContent: function (markdown) {
      editor.innerHTML = markdownToHtml(markdown);
      isDirty = false;
      updateStatistics();
      updateOutline();
    },

    // Get current Markdown content
    getContent: function () {
      return htmlToMarkdown();
    },

    // Formatting commands
    toggleBold: () => document.execCommand('bold', false, null),
    toggleItalic: () => document.execCommand('italic', false, null),
    toggleStrike: () => document.execCommand('strikeThrough', false, null),
    setParagraph: () => setParagraph(),
    setHeading: (level) => level === 0 ? setParagraph() : document.execCommand('formatBlock', false, `h${level}`),
    insertBulletList: () => document.execCommand('insertUnorderedList', false, null),
    insertNumberedList: () => document.execCommand('insertOrderedList', false, null),
    insertQuote: () => document.execCommand('formatBlock', false, 'blockquote'),
    undo: () => document.execCommand('undo', false, null),
    redo: () => document.execCommand('redo', false, null),

    insertTaskList: function () {
      const html = '<ul><li class="task-item"><input type="checkbox"><span>Task item</span></li></ul>';
      document.execCommand('insertHTML', false, html);
    },

    insertCodeBlock: function (lang = 'javascript') {
      const html = `<pre data-lang="${lang}"><div class="code-header"><span>${lang}</span></div><code>// Write code here\n</code></pre><p><br></p>`;
      document.execCommand('insertHTML', false, html);
    },

    insertTable: function (rows = 3, cols = 3) {
      let tHtml = '<table><thead><tr>';
      for (let c = 1; c <= cols; c++) {
        tHtml += `<th>Header ${c}</th>`;
      }
      tHtml += '</tr></thead><tbody>';
      for (let r = 1; r < rows; r++) {
        tHtml += '<tr>';
        for (let c = 1; c <= cols; c++) {
          tHtml += `<td>Cell ${r},${c}</td>`;
        }
        tHtml += '</tr>';
      }
      tHtml += '</tbody></table><p><br></p>';
      document.execCommand('insertHTML', false, tHtml);
    },

    insertMathBlock: function (formula = 'E = mc^2') {
      const html = `<div class="math-block" data-math="${escapeHtml(formula)}">\\[${escapeHtml(formula)}\\]</div><p><br></p>`;
      document.execCommand('insertHTML', false, html);
    },

    prepareInsertLink: function () {
      saveSelection();
      const sel = window.getSelection();
      const selectedText = (sel && sel.rangeCount > 0) ? sel.toString().trim() : '';
      if (window.AndroidApp && window.AndroidApp.requestInsertLink) {
        window.AndroidApp.requestInsertLink(selectedText);
      } else {
        const url = prompt('Enter URL:', 'https://');
        if (url) {
          window.editor.insertLink(url, selectedText || url);
        }
      }
    },

    insertLink: function (url, text) {
      if (!url) {
        this.prepareInsertLink();
        return;
      }
      restoreSelection();
      if (!text) {
        const sel = window.getSelection();
        text = (sel && sel.rangeCount > 0) ? sel.toString().trim() : '';
      }
      const displayText = text || url;
      document.execCommand('insertHTML', false, `<a href="${url}" target="_blank">${escapeHtml(displayText)}</a>&nbsp;`);
      isDirty = true;
      if (window.AndroidApp && window.AndroidApp.onContentChanged) {
        window.AndroidApp.onContentChanged();
      }
    },

    // Outline navigation
    scrollToHeading: function (id) {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        el.style.backgroundColor = 'var(--selection-bg)';
        setTimeout(() => {
          el.style.backgroundColor = '';
        }, 1200);
      }
    },

    // Appearance / Themes
    setTheme: function (themeName) {
      document.body.setAttribute('data-theme', themeName);
    },

    setFont: function (fontName) {
      document.body.setAttribute('data-font', fontName);
    },

    setFontSize: function (px) {
      document.documentElement.style.setProperty('--font-size', `${px}px`);
    },

    setFocusMode: function (enabled) {
      focusModeEnabled = enabled;
      if (enabled) {
        document.body.classList.add('focus-mode');
        updateFocusMode();
      } else {
        document.body.classList.remove('focus-mode');
        editor.querySelectorAll('.focus-active').forEach(el => el.classList.remove('focus-active'));
      }
    },

    setTypewriterMode: function (enabled) {
      typewriterModeEnabled = enabled;
      if (enabled) updateTypewriterMode();
    },

    // Find in page
    find: function (query, forward = true) {
      if (!query) {
        this.clearFind();
        return { count: 0, current: 0 };
      }

      // Built-in window.find
      const found = window.find(query, false, !forward, true, false, true, false);
      return { found: found };
    },

    clearFind: function () {
      const sel = window.getSelection();
      sel.removeAllRanges();
    }
  };

  // Initial stats
  updateStatistics();
  updateOutline();
})();

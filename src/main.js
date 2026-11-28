const { app, BrowserWindow, ipcMain, dialog, clipboard, shell, Menu, screen } = require('electron');
const path = require('path');
const fs = require('fs');

const MAX_RECENTS = 15;

// Default Welcome.md sample document
const SAMPLE_DOCUMENT = `# Welcome to Typecraft

A desktop-class **WYSIWYG Markdown Editor** for Windows, bringing together the live seamless formatting of **Typora** and the distraction-free typography of **iA Writer**.

---

## 🚀 Live Markdown Features

As you type Markdown syntax, elements transform into rendered desktop typography in real time.

### 1. Interactive Task Lists
- [x] Desktop keyboard shortcut integration
- [x] Fluid WYSIWYG inline formatting
- [ ] Write chapter 1 of my new book
- [ ] Review document outline in sidebar

### 2. Typora-Style Tables

| Shortcut | Action | Description |
|---|---|---|
| \`Ctrl+B\` | Bold | Emphasize selected text |
| \`Ctrl+I\` | Italic | Italicize text |
| \`Ctrl+1..6\` | Heading | Convert to H1 through H6 |
| \`Ctrl+S\` | Save | Save document to disk |
| \`Ctrl+F\` | Find | Search text inside document |

### 3. LaTeX Math Expressions

Block equations render beautifully:

$$
f(x) = \\int_{-\\infty}^{\\infty} \\hat{f}(\\xi)\\,e^{2 \\pi i \\xi x}\\,d\\xi
$$

Inline equations like $E = mc^2$ and $a^2 + b^2 = c^2$ flow with your paragraphs.

### 4. Code Blocks with Syntax

\`\`\`kotlin
fun calculateReadingTime(words: Int): Int {
    val wordsPerMinute = 200
    return Math.ceil(words.toDouble() / wordsPerMinute).toInt()
}
\`\`\`

> "Simplicity is about subtracting the obvious and adding the meaningful."  
> — John Maeda, *The Laws of Simplicity*

---

## ⌨️ Desktop Shortcuts

Typecraft is built for desktop workflows and hardware keyboards:
- **Ctrl + B**: Bold
- **Ctrl + I**: Italic
- **Ctrl + K**: Insert link
- **Ctrl + 1..6**: Set Heading 1 to 6
- **Ctrl + 0**: Normal text paragraph
- **Ctrl + S**: Save file
- **Ctrl + O**: Open document
- **Ctrl + N**: New document
- **Tab / Shift+Tab**: Indent or outdent lists
- **Focus Mode**: Access from the menu to dim all inactive paragraphs!`;

// Exact standalone HTML template from Android MarkdownExporter.kt
function generateStandaloneHtml(title, bodyHtml) {
  const safeTitle = String(title || 'Document')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${safeTitle}</title>
<style>
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
    line-height: 1.65;
    color: #24292f;
    max-width: 820px;
    margin: 40px auto;
    padding: 0 24px;
  }
  h1, h2, h3, h4, h5, h6 {
    font-weight: 700;
    margin-top: 1.5em;
    margin-bottom: 0.5em;
    line-height: 1.25;
  }
  h1 { font-size: 2em; border-bottom: 1px solid #d0d7de; padding-bottom: 0.3em; }
  h2 { font-size: 1.5em; border-bottom: 1px solid #d0d7de; padding-bottom: 0.25em; }
  p { margin: 0.8em 0; }
  blockquote {
    border-left: 4px solid #3b82f6;
    padding: 0.4em 1em;
    background: #f8fafc;
    color: #6e7781;
    margin: 1em 0;
  }
  table {
    border-collapse: collapse;
    width: 100%;
    margin: 1.2em 0;
  }
  th, td {
    border: 1px solid #d0d7de;
    padding: 8px 12px;
    text-align: left;
  }
  th { background-color: #f1f5f9; }
  pre {
    background: #f6f8fa;
    border: 1px solid #d0d7de;
    padding: 14px;
    border-radius: 6px;
    overflow-x: auto;
    font-family: monospace;
  }
  pre code {
    background: none;
    padding: 0;
    font-size: inherit;
  }
  code {
    background: #f6f8fa;
    padding: 2px 4px;
    border-radius: 4px;
    font-size: 0.9em;
  }
  li:has(> input[type="checkbox"]) { list-style: none; }
  @media print {
    body { max-width: 100%; margin: 0; padding: 0; }
  }
</style>
</head>
<body>
${bodyHtml}
</body>
</html>
`;
}

// --- Preferences & Recent Files Persistence ---

function getPrefsPath() {
  return path.join(app.getPath('userData'), 'typecraft_prefs.json');
}

function loadPrefs() {
  const defaults = {
    theme: 'default',
    font: 'sans',
    focusMode: false,
    typewriterMode: false,
    showFormattingToolbar: true,
    isMaximized: false,
    recentDocuments: [],
    windowBounds: { width: 1100, height: 780 }
  };
  try {
    const raw = fs.readFileSync(getPrefsPath(), 'utf-8');
    const parsed = JSON.parse(raw);
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

function savePrefs(prefs) {
  try {
    const prefsPath = getPrefsPath();
    fs.mkdirSync(path.dirname(prefsPath), { recursive: true });
    const tmpPath = `${prefsPath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(prefs, null, 2), 'utf-8');
    fs.renameSync(tmpPath, prefsPath);
  } catch (err) {
    console.error('Failed to save prefs:', err);
  }
}

function addRecentDocument(filePath, title) {
  if (!filePath) return loadPrefs().recentDocuments;
  const prefs = loadPrefs();
  const normalized = path.resolve(filePath);
  const filtered = (prefs.recentDocuments || []).filter(
    (item) => path.resolve(item.path).toLowerCase() !== normalized.toLowerCase()
  );
  filtered.unshift({
    path: normalized,
    name: title || path.basename(normalized),
    lastOpened: Date.now()
  });
  prefs.recentDocuments = filtered.slice(0, MAX_RECENTS);
  savePrefs(prefs);
  return prefs.recentDocuments;
}

function extractFileArg(argv) {
  // Skip electron binary and app path (when unpackaged)
  const startIdx = app.isPackaged ? 1 : 2;
  for (let i = startIdx; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg || arg.startsWith('-')) continue;
    try {
      const resolved = path.resolve(arg);
      if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        return resolved;
      }
    } catch {
      // ignore invalid paths
    }
  }
  return null;
}

let mainWindow = null;
let isDocumentDirty = false;
let forceQuit = false;
let pendingFileToOpen = extractFileArg(process.argv);

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
      const fileArg = extractFileArg(commandLine);
      if (fileArg) {
        mainWindow.webContents.send('app:open-external-file', fileArg);
      }
    }
  });
}

function isBoundsVisible(bounds) {
  if (typeof bounds.x !== 'number' || typeof bounds.y !== 'number') return false;
  const displays = screen.getAllDisplays();
  return displays.some((d) => {
    const area = d.workArea;
    return (
      bounds.x < area.x + area.width - 80 &&
      bounds.x + (bounds.width || 480) > area.x + 80 &&
      bounds.y < area.y + area.height - 60 &&
      bounds.y + (bounds.height || 400) > area.y + 40
    );
  });
}

function createWindow() {
  const prefs = loadPrefs();
  const bounds = prefs.windowBounds || { width: 1100, height: 780 };
  const hasVisiblePos = isBoundsVisible(bounds);
  const iconPath = path.join(__dirname, '..', 'build', 'icon.png');

  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: bounds.width || 1100,
    height: bounds.height || 780,
    x: hasVisiblePos ? bounds.x : undefined,
    y: hasVisiblePos ? bounds.y : undefined,
    minWidth: 480,
    minHeight: 400,
    title: 'Typecraft',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: prefs.theme === 'dark' ? '#1e1e24' : prefs.theme === 'sepia' ? '#f7f4eb' : '#ffffff',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: true
    }
  });

  if (prefs.isMaximized) {
    mainWindow.maximize();
  }

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  // Persist window size, position, and maximized state (debounced + flushed on close)
  let boundsTimer = null;
  const persistWindowState = () => {
    if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isMinimized()) return;
    const currentPrefs = loadPrefs();
    currentPrefs.windowBounds = mainWindow.getNormalBounds();
    currentPrefs.isMaximized = mainWindow.isMaximized();
    savePrefs(currentPrefs);
  };
  const schedulePersistWindowState = () => {
    clearTimeout(boundsTimer);
    boundsTimer = setTimeout(persistWindowState, 200);
  };
  mainWindow.on('resize', schedulePersistWindowState);
  mainWindow.on('move', schedulePersistWindowState);
  mainWindow.on('maximize', persistWindowState);
  mainWindow.on('unmaximize', persistWindowState);

  // Confirm close if there are unsaved changes
  mainWindow.on('close', async (e) => {
    clearTimeout(boundsTimer);
    persistWindowState();
    if (forceQuit || !isDocumentDirty) return;
    e.preventDefault();
    const { response } = await dialog.showMessageBox(mainWindow, {
      type: 'question',
      buttons: ['Save', "Don't Save", 'Cancel'],
      defaultId: 0,
      cancelId: 2,
      title: 'Unsaved Changes',
      message: 'Do you want to save your changes before closing Typecraft?'
    });
    if (response === 0) {
      mainWindow.webContents.send('app:save-and-close');
    } else if (response === 1) {
      forceQuit = true;
      mainWindow.close();
    }
  });

  // Open target="_blank" links in default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// --- IPC Handlers ---

ipcMain.handle('app:getInitialState', async () => {
  const prefs = loadPrefs();
  let initialFile = null;

  if (pendingFileToOpen) {
    try {
      const content = fs.readFileSync(pendingFileToOpen, 'utf-8');
      const title = path.basename(pendingFileToOpen);
      const recents = addRecentDocument(pendingFileToOpen, title);
      prefs.recentDocuments = recents;
      initialFile = { filePath: pendingFileToOpen, title, content };
    } catch (err) {
      console.error('Failed to read initial file:', err);
    }
    pendingFileToOpen = null;
  }

  return {
    prefs,
    initialFile,
    sampleDocument: {
      filePath: null,
      title: 'Welcome.md',
      content: SAMPLE_DOCUMENT
    }
  };
});

ipcMain.handle('app:openDialog', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open Markdown Document',
    properties: ['openFile'],
    filters: [
      { name: 'Markdown Files', extensions: ['md', 'markdown', 'mdown', 'mkd', 'txt'] },
      { name: 'All Files', extensions: ['*'] }
    ]
  });
  if (result.canceled || !result.filePaths.length) {
    return { canceled: true };
  }
  const filePath = result.filePaths[0];
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const title = path.basename(filePath);
    const recents = addRecentDocument(filePath, title);
    return { canceled: false, filePath, title, content, recentDocuments: recents };
  } catch (err) {
    return { canceled: false, error: `Failed to read file: ${err.message}` };
  }
});

ipcMain.handle('app:openPath', async (_event, filePath) => {
  try {
    const resolved = path.resolve(filePath);
    if (!fs.existsSync(resolved)) {
      return { error: 'Could not open file (file no longer exists)' };
    }
    const content = fs.readFileSync(resolved, 'utf-8');
    const title = path.basename(resolved);
    const recents = addRecentDocument(resolved, title);
    return { filePath: resolved, title, content, recentDocuments: recents };
  } catch (err) {
    return { error: `Failed to read file: ${err.message}` };
  }
});

ipcMain.handle('app:saveFile', async (_event, { filePath, title, content, forceSaveAs }) => {
  let targetPath = filePath;
  let savedAs = false;

  if (!targetPath || forceSaveAs) {
    const baseTitle = title || 'Untitled.md';
    const defaultName = /\.md$/i.test(baseTitle) ? baseTitle : `${baseTitle}.md`;
    const result = await dialog.showSaveDialog(mainWindow, {
      title: forceSaveAs ? 'Save Document As' : 'Save Document',
      defaultPath: targetPath || defaultName,
      filters: [
        { name: 'Markdown Document', extensions: ['md'] },
        { name: 'Text File', extensions: ['txt'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    });
    if (result.canceled || !result.filePath) {
      return { canceled: true };
    }
    targetPath = result.filePath;
    savedAs = true;
  }

  try {
    fs.writeFileSync(targetPath, content, 'utf-8');
    const finalTitle = path.basename(targetPath);
    const recents = addRecentDocument(targetPath, finalTitle);
    return {
      canceled: false,
      filePath: targetPath,
      title: finalTitle,
      savedAs,
      recentDocuments: recents
    };
  } catch (err) {
    return { canceled: false, error: `Failed to save file: ${err.message}` };
  }
});

ipcMain.handle('app:exportHtml', async (_event, { title, bodyHtml }) => {
  const baseName = (title || 'Document').replace(/\.(md|markdown|txt)$/i, '');
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export to HTML',
    defaultPath: `${baseName}.html`,
    filters: [{ name: 'HTML Document', extensions: ['html', 'htm'] }]
  });
  if (result.canceled || !result.filePath) {
    return { canceled: true };
  }
  try {
    const fullHtml = generateStandaloneHtml(baseName, bodyHtml);
    fs.writeFileSync(result.filePath, fullHtml, 'utf-8');
    return { canceled: false, filePath: result.filePath };
  } catch (err) {
    return { canceled: false, error: `Export failed: ${err.message}` };
  }
});

ipcMain.handle('app:exportPdf', async (_event, { title, bodyHtml }) => {
  const baseName = (title || 'Document').replace(/\.(md|markdown|txt)$/i, '');
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export to PDF',
    defaultPath: `${baseName}.pdf`,
    filters: [{ name: 'PDF Document', extensions: ['pdf'] }]
  });
  if (result.canceled || !result.filePath) {
    return { canceled: true };
  }

  let printWin = null;
  try {
    const fullHtml = generateStandaloneHtml(baseName, bodyHtml);
    printWin = new BrowserWindow({
      show: false,
      width: 820,
      height: 1100,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false
      }
    });
    await printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(fullHtml)}`);
    const pdfBuffer = await printWin.webContents.printToPDF({
      printBackground: true,
      pageSize: 'Letter',
      margins: { top: 0.6, bottom: 0.6, left: 0.6, right: 0.6 }
    });
    fs.writeFileSync(result.filePath, pdfBuffer);
    return { canceled: false, filePath: result.filePath };
  } catch (err) {
    return { canceled: false, error: `Export failed: ${err.message}` };
  } finally {
    if (printWin && !printWin.isDestroyed()) {
      printWin.destroy();
    }
  }
});

ipcMain.handle('app:savePrefs', async (_event, partial) => {
  const prefs = loadPrefs();
  const updated = { ...prefs, ...partial };
  savePrefs(updated);
  return updated;
});

ipcMain.handle('app:readClipboard', () => {
  return clipboard.readText() || '';
});

ipcMain.handle('app:writeClipboard', (_event, text) => {
  clipboard.writeText(String(text || ''));
  return true;
});

ipcMain.handle('app:openExternal', (_event, url) => {
  if (/^https?:\/\//i.test(url)) {
    shell.openExternal(url);
  }
});

ipcMain.on('app:setDirty', (_event, dirty) => {
  isDocumentDirty = !!dirty;
});

ipcMain.on('app:setWindowTitle', (_event, title) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setTitle(title);
  }
});

ipcMain.on('app:confirmClose', () => {
  forceQuit = true;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.close();
  }
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

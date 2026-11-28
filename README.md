# Typecraft for Windows

A native Windows desktop WYSIWYG Markdown editor combining live seamless formatting with distraction-free typography.

## Running & Installing Typecraft

- **Windows Installers (Recommended)**:
  - **x64 (Intel / AMD 64-bit)**: Run `dist\Typecraft-Setup-1.0.1-x64.exe`
  - **ARM64 (Snapdragon / Windows on ARM)**: Run `dist\Typecraft-Setup-1.0.1-arm64.exe`
- **From Source**:
  ```powershell
  npm.cmd start
  ```
- **Rebuild Windows Installers**:
  ```powershell
  npm.cmd run build        # Builds both x64 and arm64 installers
  npm.cmd run build:x64    # Builds x64 installer only
  npm.cmd run build:arm64  # Builds arm64 installer only
  ```

## Features

- **WYSIWYG Markdown Editing**: Real-time Markdown formatting (`assets/editor/editor.html`, `editor.css`, `editor.js`) with live block transformations (`# `, `> `, `- `, `1. `, `- [ ] `), interactive task lists, tables, code blocks, and LaTeX math blocks.
- **Themes**: Typora Classic (Light), Nord Dark, iA Warm Sepia, and Monochrome Minimal (from the `⋮` overflow menu).
- **Typography**: Modern Sans, iA Monospace / Duospace, and Editorial Serif.
- **Distraction-Free Writing**: Focus Mode and Typewriter Mode.
- **Navigation Drawer**: Live Document Outline (Table of Contents) and persistent Recent Documents.
- **File & Export Support**: Open/Save/Save As `.md` files (plus drag-and-drop and auto-save), Export to standalone HTML, and Export to PDF.

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+N` | New document |
| `Ctrl+O` | Open document |
| `Ctrl+S` | Save document |
| `Ctrl+Shift+S` | Save As |
| `Ctrl+Shift+C` | Copy selected text as clean HTML |
| `Ctrl+F` | Find in document |
| `Ctrl+B` / `Ctrl+I` | Bold / Italic |
| `Ctrl+K` | Insert Link |
| `Ctrl+1`..`6` / `Ctrl+0` | Heading 1–6 / Normal paragraph |
| `Tab` / `Shift+Tab` | Indent / outdent list items |
| `Ctrl+Click` on link | Open link in default browser |

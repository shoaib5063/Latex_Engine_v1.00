# PrismLocal — AI-Assisted Local LaTeX Studio

**PrismLocal** is a local, Overleaf/Prism-style LaTeX IDE built with Next.js, CodeMirror 6, and PDF.js. It compiles documents locally on your machine using your installed TeX distribution and embeds an interactive **Antigravity (`agy`)** chatbot directly in the workspace.

---

## Features

- **3-Pane Overleaf / Prism-Style Workspace**
  - **File Explorer:** Multi-file and folder tree (`.tex`, `.bib`, `.sty`, images), upload assets, rename/delete entries, and set the main `.tex` entry file.
  - **LaTeX Editor (CodeMirror 6):** Syntax highlighting (`stex` mode), `\command` snippet autocomplete, line wrapping, bracket matching, jump-to-line from diagnostics, and *"Ask Antigravity"* on selected snippets.
  - **Embedded PDF Viewer (`pdfjs-dist`):** Local offline rendering (no external CDN worker), zoom controls, page navigation, and **SyncTeX** support:
    - **Forward Sync:** Click **To PDF** in the editor toolbar to jump to the matching PDF page and highlight the line.
    - **Inverse Sync:** Double-click or `Ctrl+Click` (`Cmd+Click` on macOS) anywhere on the PDF to jump back to the corresponding LaTeX source line.
- **Local Multi-Pass LaTeX Compilation**
  - Supports **`pdflatex`**, **`xelatex`**, **`lualatex`** (with automatic `bibtex` / `biber` and multi-pass cross-reference handling), and **`tectonic`**.
  - Structured **Compiler Output** panel that parses `.log` errors and warnings into clickable file/line diagnostics alongside a raw log view.
- **Antigravity AI Assistant (`agy`) in the Sidebar**
  - Uses your locally signed-in **Antigravity CLI (`agy`)** via streaming JSON (`stream-json`) scoped directly to the active project directory.
  - Supports model selection, multi-turn conversation memory (`--resume`), live tool-call indicators, `@file` context attachment, **Auto-edit files** vs. **Plan/Advice** mode, and one-click **"Fix with Antigravity"** when compilation fails.
  - Code blocks in AI replies include **Insert** (into active editor) and **Copy** buttons.
  - Optional **Gemini API Key (BYOK)** fallback mode in **Settings**.
- **Prism / Overleaf Migration**
  - **Import `.zip`:** Extracts exported Prism or Overleaf archives into `projects/` and auto-detects the main `.tex` file.
  - **Export `.zip` / Download PDF:** Bundle project source files or download the compiled PDF anytime.

---

## Prerequisites

1. **Node.js** (v20+ recommended) and **npm**.
2. **A Local LaTeX Distribution** (at least one):
   - **MiKTeX** (Windows): `winget install --id MiKTeX.MiKTeX -e` *(recommended to enable unattended package install: `initexmf --set-config-value=[MPM]AutoInstall=1`)*
   - **TeX Live** (`pdflatex`, `xelatex`, `lualatex`, `bibtex`, `biber`, `synctex`)
   - **Tectonic** (`tectonic`)
3. **Antigravity CLI (`agy`)** for the built-in AI assistant:
   - Windows PowerShell:
     ```powershell
     irm https://antigravity.google/cli/install.ps1 | iex
     ```
   - Run `agy` once in your terminal to sign in.
   - *(Optional fallback)* Set `GEMINI_API_KEY` in `.env.local` or enter a key in the in-app **Settings** modal to use direct Gemini API mode instead of `agy`.

> **Windows PATH auto-detection:** PrismLocal automatically checks standard install folders (`%LOCALAPPDATA%\Programs\MiKTeX\miktex\bin\x64`, `C:\Program Files\MiKTeX\miktex\bin\x64`, `C:\texlive\*\bin\windows`, `%LOCALAPPDATA%\tectonic`, `%USERPROFILE%\.gemini\bin`, and `%LOCALAPPDATA%\agy\bin`) in addition to `PATH`.

---

## Getting Started

```powershell
# 1. Install dependencies
npm install

# 2. Run in development mode
npm run dev
```

Or build and run in production mode:

```powershell
npm run build
npm run start
```

Then open **http://localhost:3000** in your browser.

On first launch, PrismLocal creates a `projects/` directory (git-ignored) with a **Sample Paper** project (`main.tex` + `references.bib`) ready to compile.

---

## Keyboard Shortcuts & Workflow

| Action | Shortcut / Gesture |
| :--- | :--- |
| Save current file (and auto-compile if enabled) | `Ctrl+S` / `Cmd+S` |
| Compile project | `Ctrl+Enter` / `Cmd+Enter` |
| Inverse SyncTeX (PDF → LaTeX line) | `Double-click` or `Ctrl+Click` on PDF |
| Forward SyncTeX (LaTeX line → PDF) | Click **To PDF** in the editor toolbar |
| Send AI chat message | `Enter` (`Shift+Enter` for newline) |

---

## Project Structure

```text
├── public/
│   └── pdf.worker.min.mjs          # Local PDF.js worker for offline rendering
├── projects/                       # Local LaTeX projects (git-ignored)
└── src/
    ├── app/
    │   ├── page.tsx                # Main 3-pane LaTeX Studio UI
    │   └── api/
    │       ├── health/route.ts     # Detects local TeX engines, agy CLI, & models
    │       └── projects/
    │           ├── route.ts        # List, create, and .zip import
    │           └── [id]/
    │               ├── route.ts    # Project metadata & delete
    │               ├── files/      # Read, write, upload, rename, delete files
    │               ├── compile/    # Multi-pass local TeX compilation
    │               ├── pdf/        # Stream compiled PDF
    │               ├── synctex/    # Forward & inverse SyncTeX lookup
    │               ├── export/     # Export project sources as .zip
    │               └── chat/       # Antigravity (agy) & Gemini SSE streaming
    ├── components/
    │   ├── TopBar.tsx              # Project switcher, engine selector, compile controls
    │   ├── FileTree.tsx            # File/folder explorer and uploads
    │   ├── LatexEditor.tsx         # CodeMirror 6 LaTeX editor & image preview
    │   ├── PdfViewer.tsx           # PDF.js canvas renderer with SyncTeX
    │   ├── CompileLogs.tsx         # Parsed diagnostics & raw compiler logs
    │   ├── AntigravityChat.tsx     # Streaming AI sidebar with tool call view
    │   └── Modals.tsx              # New Project, Import .zip, & Environment Settings
    └── lib/
        ├── types.ts                # Shared TypeScript interfaces
        ├── paths.ts                # Path traversal guards & binary discovery
        ├── projects.ts             # Disk storage & zip import/export helpers
        └── latex.ts                # Compiler runner, log parser, & SyncTeX
```

---

## Troubleshooting

- **Compiler or `agy` shows as "Not detected" in Settings:**
  Verify the binary is installed and click the **Refresh** icon in the **Settings** modal.
- **First MiKTeX compile takes longer:**
  The first build may take 30–120 seconds if MiKTeX downloads missing CTAN packages (`booktabs`, `geometry`, `hyperref`, etc.) automatically. Subsequent builds run in a few seconds.
- **Antigravity chat returns an authentication error:**
  Run `agy` in a terminal to confirm your Antigravity session is signed in, or switch the provider to **Gemini API Key (BYOK)** inside **Settings**.

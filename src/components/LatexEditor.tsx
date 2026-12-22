"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import CodeMirror, { ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { StreamLanguage } from "@codemirror/language";
import { stex } from "@codemirror/legacy-modes/mode/stex";
import { oneDark } from "@codemirror/theme-one-dark";
import { autocompletion, CompletionContext } from "@codemirror/autocomplete";
import { keymap, EditorView } from "@codemirror/view";
import { Sparkles, Save, Crosshair } from "lucide-react";

const LATEX_SNIPPETS = [
  { label: "\\section{}", apply: "\\section{${1:Title}}", detail: "Section heading" },
  { label: "\\subsection{}", apply: "\\subsection{${1:Title}}", detail: "Subsection heading" },
  { label: "\\begin{equation}", apply: "\\begin{equation}\n  \n\\end{equation}", detail: "Numbered equation" },
  { label: "\\begin{align}", apply: "\\begin{align}\n  \n\\end{align}", detail: "Aligned equations" },
  { label: "\\begin{figure}", apply: "\\begin{figure}[h]\n  \\centering\n  \\includegraphics[width=0.8\\linewidth]{}\n  \\caption{}\n  \\label{fig:}\n\\end{figure}", detail: "Figure environment" },
  { label: "\\begin{table}", apply: "\\begin{table}[h]\n  \\centering\n  \\caption{}\n  \\begin{tabular}{ll}\n    \\toprule\n    Col 1 & Col 2 \\\\\n    \\midrule\n    A & B \\\\\n    \\bottomrule\n  \\end{tabular}\n\\end{table}", detail: "Booktabs table" },
  { label: "\\begin{itemize}", apply: "\\begin{itemize}\n  \\item \n\\end{itemize}", detail: "Bullet list" },
  { label: "\\begin{enumerate}", apply: "\\begin{enumerate}\n  \\item \n\\end{enumerate}", detail: "Numbered list" },
  { label: "\\frac{}{}", apply: "\\frac{}{}", detail: "Fraction" },
  { label: "\\cite{}", apply: "\\cite{}", detail: "Citation" },
  { label: "\\ref{}", apply: "\\ref{}", detail: "Cross-reference" },
  { label: "\\label{}", apply: "\\label{}", detail: "Label" },
  { label: "\\textbf{}", apply: "\\textbf{}", detail: "Bold text" },
  { label: "\\textit{}", apply: "\\textit{}", detail: "Italic text" },
  { label: "\\usepackage{}", apply: "\\usepackage{}", detail: "Import package" },
];

function latexCompletions(context: CompletionContext) {
  const word = context.matchBefore(/\\[a-zA-Z]*/);
  if (!word || (word.from === word.to && !context.explicit)) return null;
  return {
    from: word.from,
    options: LATEX_SNIPPETS.map((s) => ({
      label: s.label,
      apply: s.apply.replace("${1:Title}", ""),
      detail: s.detail,
      type: "keyword",
    })),
  };
}

interface LatexEditorProps {
  filePath: string | null;
  content: string;
  isBinary: boolean;
  dirty: boolean;
  jumpTarget: { line: number; ts: number } | null;
  onChange: (value: string) => void;
  onSave: () => void;
  onCompile: () => void;
  onForwardSync: (line: number) => void;
  onAskAiSelection: (selectedText: string) => void;
}

export default function LatexEditor({
  filePath,
  content,
  isBinary,
  dirty,
  jumpTarget,
  onChange,
  onSave,
  onCompile,
  onForwardSync,
  onAskAiSelection,
}: LatexEditorProps) {
  const cmRef = useRef<ReactCodeMirrorRef>(null);
  const [selectedText, setSelectedText] = useState("");
  const [cursorLine, setCursorLine] = useState(1);

  const onSaveRef = useRef(onSave);
  const onCompileRef = useRef(onCompile);
  useEffect(() => {
    onSaveRef.current = onSave;
    onCompileRef.current = onCompile;
  }, [onSave, onCompile]);

  useEffect(() => {
    if (!jumpTarget || !cmRef.current?.view) return;
    const view = cmRef.current.view;
    const maxLine = view.state.doc.lines;
    const targetLine = Math.max(1, Math.min(jumpTarget.line, maxLine));
    const lineInfo = view.state.doc.line(targetLine);
    view.dispatch({
      selection: { anchor: lineInfo.from, head: lineInfo.to },
      effects: EditorView.scrollIntoView(lineInfo.from, { y: "center" }),
    });
    view.focus();
  }, [jumpTarget]);

  const extensions = useMemo(
    () => [
      StreamLanguage.define(stex),
      autocompletion({ override: [latexCompletions] }),
      EditorView.lineWrapping,
      keymap.of([
        {
          key: "Mod-s",
          run: () => {
            onSaveRef.current();
            return true;
          },
        },
        {
          key: "Mod-Enter",
          run: () => {
            onCompileRef.current();
            return true;
          },
        },
      ]),
      EditorView.updateListener.of((update) => {
        if (update.selectionSet) {
          const sel = update.state.selection.main;
          const line = update.state.doc.lineAt(sel.head).number;
          setCursorLine(line);
          if (sel.from !== sel.to) {
            setSelectedText(update.state.sliceDoc(sel.from, sel.to));
          } else {
            setSelectedText("");
          }
        }
      }),
    ],
    []
  );

  if (!filePath) {
    return (
      <div className="flex flex-1 items-center justify-center bg-[#0f1117] text-xs text-gray-500">
        Select or create a file to start editing.
      </div>
    );
  }

  const isImage = isBinary && /\.(png|jpe?g|gif|webp|svg)$/i.test(filePath);

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-[#0f1117]">
      {/* Editor Tab Header */}
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#2a2f3d] bg-[#161922] px-3 text-xs">
        <div className="flex items-center gap-2 truncate">
          <span className="font-mono text-gray-200">{filePath}</span>
          {dirty && <span className="h-2 w-2 rounded-full bg-amber-400" title="Unsaved changes" />}
          {!isBinary && <span className="text-[11px] text-gray-500">Ln {cursorLine}</span>}
        </div>

        <div className="flex items-center gap-1.5">
          {selectedText && (
            <button
              onClick={() => onAskAiSelection(selectedText)}
              className="flex items-center gap-1 rounded bg-indigo-600/90 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-indigo-500"
            >
              <Sparkles className="h-3 w-3" />
              <span>Ask Antigravity</span>
            </button>
          )}
          {filePath.toLowerCase().endsWith(".tex") && (
            <button
              onClick={() => onForwardSync(cursorLine)}
              title="SyncTeX: Jump PDF to cursor line"
              className="flex items-center gap-1 rounded border border-[#2a2f3d] bg-[#1e222d] px-2 py-0.5 text-[11px] text-gray-300 hover:bg-[#272c3a]"
            >
              <Crosshair className="h-3 w-3 text-emerald-400" />
              <span className="hidden sm:inline">To PDF</span>
            </button>
          )}
          {!isBinary && (
            <button
              onClick={onSave}
              disabled={!dirty}
              title="Save (Ctrl+S)"
              className="flex items-center gap-1 rounded border border-[#2a2f3d] bg-[#1e222d] px-2 py-0.5 text-[11px] text-gray-200 hover:bg-[#272c3a] disabled:opacity-40"
            >
              <Save className="h-3 w-3" />
              <span>Save</span>
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="relative flex-1 overflow-hidden">
        {isImage ? (
          <div className="flex h-full items-center justify-center overflow-auto p-6">
            <img
              src={`data:image/*;base64,${content}`}
              alt={filePath}
              className="max-h-full max-w-full rounded border border-[#2a2f3d] shadow-lg"
            />
          </div>
        ) : isBinary ? (
          <div className="flex h-full items-center justify-center text-xs text-gray-400">
            Binary file preview not supported in editor.
          </div>
        ) : (
          <CodeMirror
            ref={cmRef}
            value={content}
            height="100%"
            theme={oneDark}
            extensions={extensions}
            onChange={onChange}
            className="h-full"
            basicSetup={{
              lineNumbers: true,
              foldGutter: true,
              highlightActiveLine: true,
              autocompletion: true,
              bracketMatching: true,
              closeBrackets: true,
            }}
          />
        )}
      </div>
    </div>
  );
}

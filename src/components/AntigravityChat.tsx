"use client";

import React, { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Sparkles,
  Send,
  Square,
  RotateCcw,
  Wrench,
  Check,
  Copy,
  CornerDownLeft,
  Paperclip,
  Image as ImageIcon,
  FileText,
  X,
  GitCompare,
  Undo2,
  Redo2,
  Loader2,
} from "lucide-react";
import {
  ChatMessage,
  ChatToolCall,
  EnvironmentStatus,
  FileNode,
  PromptChangeSet,
} from "@/lib/types";

interface AntigravityChatProps {
  projectId: string | null;
  files: FileNode[];
  activeFile: string | null;
  envStatus: (EnvironmentStatus & { agyModels?: { id: string; label: string }[] }) | null;
  pendingPrompt: { text: string; selectedCode?: string; compileLog?: string; ts: number } | null;
  provider: "antigravity" | "gemini-api";
  geminiApiKey: string;
  changeSets: PromptChangeSet[];
  onInsertCode: (code: string) => void;
  onFilesChanged: (changeSet?: PromptChangeSet | null) => void;
  onReviewChanges: (changeSetId: string) => void;
  onUndoChangeSet: (changeSetId: string, action: "undo" | "redo") => void;
}

interface AttachedRef {
  path: string;
  name: string;
  isImage: boolean;
  isPdf: boolean;
  previewUrl?: string;
}

function isImagePath(p: string): boolean {
  return /\.(png|jpe?g|webp|gif)$/i.test(p);
}

function isPdfPath(p: string): boolean {
  return /\.pdf$/i.test(p);
}

function flattenFiles(nodes: FileNode[]): string[] {
  const out: string[] = [];
  for (const n of nodes) {
    if (n.type === "folder" && n.children) out.push(...flattenFiles(n.children));
    else out.push(n.path);
  }
  return out;
}

export default function AntigravityChat({
  projectId,
  files,
  activeFile,
  envStatus,
  pendingPrompt,
  provider,
  geminiApiKey,
  changeSets,
  onInsertCode,
  onFilesChanged,
  onReviewChanges,
  onUndoChangeSet,
}: AntigravityChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState<string>("");
  const [autoApply, setAutoApply] = useState<boolean>(true);
  const [attachedItems, setAttachedItems] = useState<AttachedRef[]>([]);
  const [uploadingRef, setUploadingRef] = useState(false);
  const [showAttachPicker, setShowAttachPicker] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const refUploadInputRef = useRef<HTMLInputElement>(null);

  const availableModels = envStatus?.agyModels ?? [];

  // Reset conversation when switching project
  useEffect(() => {
    setMessages([]);
    setConversationId(null);
    setAttachedItems([]);
  }, [projectId]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  // Handle external prompts (e.g., "Ask Antigravity" on selection or "Fix with Antigravity" on compile error)
  useEffect(() => {
    if (!pendingPrompt || !projectId) return;
    void sendMessage(pendingPrompt.text, pendingPrompt.selectedCode, pendingPrompt.compileLog);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt?.ts]);

  const uploadReferenceFiles = async (fileList: FileList | File[]) => {
    if (!projectId) return;
    const filesArr = Array.from(fileList);
    if (filesArr.length === 0) return;

    setUploadingRef(true);
    try {
      for (const f of filesArr) {
        const fd = new FormData();
        fd.append("file", f);
        const res = await fetch(`/api/projects/${projectId}/chat/upload`, {
          method: "POST",
          body: fd,
        });
        if (res.ok) {
          const data = await res.json();
          setAttachedItems((prev) =>
            prev.some((x) => x.path === data.path)
              ? prev
              : [
                  ...prev,
                  {
                    path: data.path,
                    name: data.name,
                    isImage: Boolean(data.isImage),
                    isPdf: Boolean(data.isPdf),
                    previewUrl: data.previewUrl,
                  },
                ]
          );
        }
      }
    } finally {
      setUploadingRef(false);
    }
  };

  const sendMessage = async (
    overrideText?: string,
    selectedCode?: string,
    compileLog?: string
  ) => {
    const text = (overrideText ?? input).trim();
    if (!text || !projectId || streaming) return;

    const currentAttachments = [...attachedItems];
    if (!overrideText) {
      setInput("");
      setAttachedItems([]);
    }

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
      attachments: currentAttachments.length > 0 ? currentAttachments.map((a) => a.name) : undefined,
      timestamp: Date.now(),
    };

    const assistantId = `a-${Date.now()}`;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      toolCalls: [],
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch(`/api/projects/${projectId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          message: text,
          provider,
          model: selectedModel || undefined,
          conversationId,
          autoApply,
          activeFile,
          selectedCode,
          compileLog,
          mentionedFiles: currentAttachments.map((a) => a.path),
          apiKey: geminiApiKey || undefined,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: `**Error:** ${errJson.error || "Request failed"}` }
              : m
          )
        );
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) return;
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";

        for (const chunk of chunks) {
          const line = chunk.trim();
          if (!line.startsWith("data: ")) continue;
          try {
            const payload = JSON.parse(line.slice(6));

            if (payload.type === "init" && payload.conversationId) {
              setConversationId(payload.conversationId);
            } else if (payload.type === "text_delta" && typeof payload.delta === "string") {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, content: m.content + payload.delta } : m
                )
              );
            } else if (payload.type === "tool") {
              const tc: ChatToolCall = {
                id: String(payload.stepIndex ?? Math.random()),
                name: payload.name,
                status: payload.status === "done" ? "done" : "running",
                detail: payload.detail,
              };
              setMessages((prev) =>
                prev.map((m) => {
                  if (m.id !== assistantId) return m;
                  const existing = m.toolCalls ?? [];
                  const idx = existing.findIndex((t) => t.id === tc.id);
                  const nextTools =
                    idx >= 0
                      ? existing.map((t, i) => (i === idx ? tc : t))
                      : [...existing, tc];
                  return { ...m, toolCalls: nextTools };
                })
              );
            } else if (payload.type === "result") {
              if (payload.conversationId) setConversationId(payload.conversationId);
            } else if (payload.type === "done") {
              const cs: PromptChangeSet | null = payload.changeSet || null;
              if (cs) {
                setMessages((prev) =>
                  prev.map((m) => (m.id === assistantId ? { ...m, changeSet: cs } : m))
                );
              }
              if (payload.filesMaybeChanged || cs) {
                onFilesChanged(cs);
              }
            } else if (payload.type === "error") {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? {
                        ...m,
                        content:
                          m.content +
                          (m.content ? "\n\n" : "") +
                          `**Error:** ${payload.error}`,
                      }
                    : m
                )
              );
            }
          } catch {
            // ignore malformed SSE chunk
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: `**Connection error:** ${(err as Error).message}` }
              : m
          )
        );
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const stopStreaming = () => {
    abortRef.current?.abort();
    setStreaming(false);
  };

  const handleCopy = (code: string, id: string) => {
    navigator.clipboard.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const allProjectFiles = flattenFiles(files);

  return (
    <aside className="flex h-full w-96 shrink-0 flex-col border-l border-[#2a2f3d] bg-[#13161e]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#2a2f3d] px-3 py-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-400" />
          <span className="text-xs font-semibold text-white">
            {provider === "antigravity" ? "Antigravity Assistant" : "Gemini API Assistant"}
          </span>
          <span
            className={`h-2 w-2 rounded-full ${
              provider === "antigravity"
                ? envStatus?.agy.installed
                  ? "bg-emerald-400"
                  : "bg-red-400"
                : envStatus?.geminiApiConfigured || geminiApiKey
                  ? "bg-emerald-400"
                  : "bg-amber-400"
            }`}
            title={
              provider === "antigravity"
                ? envStatus?.agy.installed
                  ? `Connected (${envStatus.agy.version || "agy"})`
                  : "agy CLI not found"
                : "Gemini API key mode"
            }
          />
        </div>

        <button
          onClick={() => {
            setMessages([]);
            setConversationId(null);
          }}
          disabled={streaming}
          title="New conversation"
          className="rounded p-1 text-gray-400 hover:bg-[#1e222d] hover:text-white disabled:opacity-40"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Controls Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-[#2a2f3d] bg-[#161922] px-3 py-1.5 text-[11px]">
        {provider === "antigravity" ? (
          <>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="max-w-[175px] truncate rounded border border-[#2a2f3d] bg-[#1e222d] px-1.5 py-0.5 text-gray-200 outline-none"
              title="Antigravity Model"
            >
              <option value="">Default Model</option>
              {availableModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>

            <label className="flex cursor-pointer items-center gap-1.5 text-gray-300">
              <input
                type="checkbox"
                checked={autoApply}
                onChange={(e) => setAutoApply(e.target.checked)}
                className="accent-indigo-500"
              />
              <span>Auto-edit files</span>
            </label>
          </>
        ) : (
          <span className="text-gray-400">Using direct Gemini API (`gemini-2.5-flash`)</span>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
        {messages.length === 0 ? (
          <div className="space-y-3 pt-4 text-center text-gray-400">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-400">
              <Sparkles className="h-5 w-5" />
            </div>
            <p className="px-2 leading-relaxed">
              Ask Antigravity to write sections, convert notes into equations or TikZ, generate{" "}
              <code className="text-indigo-300">.bib</code> citations, or fix LaTeX compile errors directly in your project.
            </p>
            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
              {[
                "Proofread and polish my active file",
                "Add a 2-column comparison table",
                "Summarize the paper abstract & structure",
              ].map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => void sendMessage(prompt)}
                  className="rounded-full border border-[#2a2f3d] bg-[#1a1e29] px-2.5 py-1 text-[11px] text-gray-300 hover:border-indigo-500/50 hover:text-white"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-lg p-2.5 ${
                msg.role === "user"
                  ? "ml-6 bg-blue-600/20 border border-blue-500/30 text-blue-50"
                  : "mr-2 bg-[#1a1e29] border border-[#2a2f3d] text-gray-200"
              }`}
            >
              {msg.attachments && msg.attachments.length > 0 && (
                <div className="mb-1.5 flex flex-wrap gap-1">
                  {msg.attachments.map((f) => (
                    <span
                      key={f}
                      className="flex items-center gap-1 rounded bg-blue-500/20 px-1.5 py-0.5 font-mono text-[10px] text-blue-200"
                    >
                      {isImagePath(f) ? (
                        <ImageIcon className="h-2.5 w-2.5" />
                      ) : isPdfPath(f) ? (
                        <FileText className="h-2.5 w-2.5" />
                      ) : null}
                      <span>{f}</span>
                    </span>
                  ))}
                </div>
              )}

              {msg.toolCalls && msg.toolCalls.length > 0 && (
                <div className="mb-2 space-y-1">
                  {msg.toolCalls.map((tc) => (
                    <div
                      key={tc.id}
                      className="flex items-center gap-1.5 rounded bg-[#12151d] px-2 py-1 font-mono text-[10px] text-gray-400"
                    >
                      <Wrench
                        className={`h-3 w-3 shrink-0 ${
                          tc.status === "running"
                            ? "animate-pulse text-amber-400"
                            : "text-emerald-400"
                        }`}
                      />
                      <span className="truncate font-semibold text-gray-300">{tc.name}</span>
                      {tc.detail && <span className="truncate opacity-70">{tc.detail}</span>}
                    </div>
                  ))}
                </div>
              )}

              <div className="prose prose-invert prose-xs max-w-none leading-relaxed break-words">
                {msg.content ? (
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      code({ className, children, ...props }) {
                        const raw = String(children).replace(/\n$/, "");
                        const isBlock = Boolean(className) || raw.includes("\n");
                        if (!isBlock) {
                          return (
                            <code className="rounded bg-[#0f1117] px-1 py-0.5 font-mono text-[11px] text-indigo-300" {...props}>
                              {children}
                            </code>
                          );
                        }
                        const blockId = `${msg.id}-${raw.slice(0, 16)}`;
                        return (
                          <div className="my-2 overflow-hidden rounded border border-[#2a2f3d] bg-[#0f1117]">
                            <div className="flex items-center justify-between border-b border-[#2a2f3d] bg-[#161922] px-2 py-1 text-[10px] text-gray-400">
                              <span>{className?.replace("language-", "") || "latex"}</span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={() => onInsertCode(raw)}
                                  className="flex items-center gap-1 rounded bg-indigo-600/80 px-1.5 py-0.5 text-white hover:bg-indigo-500"
                                  title="Insert into active editor"
                                >
                                  <CornerDownLeft className="h-2.5 w-2.5" />
                                  <span>Insert</span>
                                </button>
                                <button
                                  onClick={() => handleCopy(raw, blockId)}
                                  className="flex items-center gap-1 rounded bg-[#1e222d] px-1.5 py-0.5 text-gray-200 hover:bg-[#2a2f3d]"
                                >
                                  {copiedId === blockId ? (
                                    <Check className="h-2.5 w-2.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="h-2.5 w-2.5" />
                                  )}
                                  <span>Copy</span>
                                </button>
                              </div>
                            </div>
                            <pre className="overflow-x-auto p-2 font-mono text-[11px] text-gray-100">
                              <code>{raw}</code>
                            </pre>
                          </div>
                        );
                      },
                    }}
                  >
                    {msg.content}
                  </ReactMarkdown>
                ) : (
                  <span className="italic text-gray-500">Thinking...</span>
                )}
              </div>

              {msg.changeSet && (() => {
                const liveSet =
                  changeSets.find((c) => c.id === msg.changeSet?.id) || msg.changeSet;
                return (
                  <div className="mt-2.5 rounded-md border border-[#2a2f3d] bg-[#12151d] p-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[11px] font-medium text-gray-200">
                        <GitCompare className="h-3.5 w-3.5 text-indigo-400" />
                        <span>
                          {liveSet.files.length} file{liveSet.files.length === 1 ? "" : "s"} changed
                        </span>
                        {liveSet.reverted && (
                          <span className="rounded bg-gray-700/70 px-1 text-[10px] text-gray-300">
                            Undone
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => onReviewChanges(liveSet.id)}
                          className="rounded border border-[#2a2f3d] bg-[#1e222d] px-2 py-0.5 text-[10px] text-gray-200 hover:bg-[#2a2f3d]"
                        >
                          Review
                        </button>
                        <button
                          onClick={() =>
                            onUndoChangeSet(liveSet.id, liveSet.reverted ? "redo" : "undo")
                          }
                          className={`flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium text-white ${
                            liveSet.reverted
                              ? "bg-indigo-600 hover:bg-indigo-500"
                              : "bg-red-600/85 hover:bg-red-500"
                          }`}
                        >
                          {liveSet.reverted ? (
                            <>
                              <Redo2 className="h-2.5 w-2.5" />
                              <span>Re-apply</span>
                            </>
                          ) : (
                            <>
                              <Undo2 className="h-2.5 w-2.5" />
                              <span>Undo</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                    <div className="mt-1.5 space-y-0.5 font-mono text-[10px] text-gray-400">
                      {liveSet.files.map((fc) => (
                        <div
                          key={fc.path}
                          onClick={() => onReviewChanges(liveSet.id)}
                          className="flex cursor-pointer items-center justify-between rounded px-1 py-0.5 hover:bg-[#1a1e29]"
                        >
                          <span className={`truncate ${fc.reverted ? "line-through opacity-60" : ""}`}>
                            {fc.path}
                          </span>
                          <span className="shrink-0">
                            <span className="text-emerald-400">+{fc.additions}</span>{" "}
                            <span className="text-red-400">-{fc.deletions}</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          ))
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Input Area */}
      <div
        className="border-t border-[#2a2f3d] bg-[#161922] p-2.5"
        onDragOver={(e) => {
          e.preventDefault();
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files?.length) {
            void uploadReferenceFiles(e.dataTransfer.files);
          }
        }}
      >
        {/* Attached files / reference images / PDFs */}
        {attachedItems.length > 0 && (
          <div className="mb-1.5 flex flex-wrap gap-1.5">
            {attachedItems.map((item) => (
              <div
                key={item.path}
                className="flex items-center gap-1.5 rounded border border-[#2a2f3d] bg-[#1e222d] px-1.5 py-1 font-mono text-[10px] text-indigo-200"
              >
                {item.isImage && item.previewUrl ? (
                  <img
                    src={item.previewUrl}
                    alt={item.name}
                    className="h-5 w-5 rounded object-cover"
                  />
                ) : item.isPdf ? (
                  <FileText className="h-3.5 w-3.5 text-red-400" />
                ) : (
                  <Paperclip className="h-3 w-3 text-indigo-400" />
                )}
                <span className="max-w-[130px] truncate">{item.name}</span>
                <button
                  onClick={() =>
                    setAttachedItems((prev) => prev.filter((x) => x.path !== item.path))
                  }
                  className="text-gray-400 hover:text-white"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {showAttachPicker && (
          <div className="mb-2 max-h-32 overflow-y-auto rounded border border-[#2a2f3d] bg-[#0f1117] p-1 text-[11px]">
            {allProjectFiles.length === 0 ? (
              <div className="px-2 py-1 text-gray-500">No project files</div>
            ) : (
              allProjectFiles.map((f) => {
                const img = isImagePath(f);
                const pdf = isPdfPath(f);
                return (
                  <button
                    key={f}
                    onClick={() => {
                      const previewUrl =
                        img && projectId
                          ? `/api/projects/${projectId}/chat/upload?path=${encodeURIComponent(f)}`
                          : undefined;
                      setAttachedItems((prev) =>
                        prev.some((x) => x.path === f)
                          ? prev
                          : [...prev, { path: f, name: f, isImage: img, isPdf: pdf, previewUrl }]
                      );
                      setShowAttachPicker(false);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left font-mono text-gray-300 hover:bg-[#1e222d] hover:text-white"
                  >
                    <span className="truncate">@{f}</span>
                    {(img || pdf) && (
                      <span className="shrink-0 rounded bg-[#1e222d] px-1 text-[9px] text-indigo-300">
                        {img ? "IMG" : "PDF"}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        )}

        <div className="flex flex-col rounded-md border border-[#2a2f3d] bg-[#0f1117] focus-within:border-indigo-500">
          <textarea
            rows={3}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onPaste={(e) => {
              const items = e.clipboardData?.files;
              if (items && items.length > 0) {
                e.preventDefault();
                void uploadReferenceFiles(items);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
              }
            }}
            placeholder={
              activeFile
                ? `Ask Antigravity about ${activeFile}... (paste or drop image/PDF)`
                : "Ask Antigravity... (paste or drop image/PDF)"
            }
            className="w-full resize-none bg-transparent px-2.5 py-2 text-xs text-gray-100 placeholder-gray-500 outline-none"
          />
          <div className="flex items-center justify-between border-t border-[#1e222d] px-2 py-1">
            <div className="flex items-center gap-1">
              <button
                onClick={() => refUploadInputRef.current?.click()}
                disabled={!projectId || uploadingRef}
                title="Upload reference image or PDF from your computer"
                className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-gray-400 hover:bg-[#1e222d] hover:text-white disabled:opacity-40"
              >
                {uploadingRef ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <ImageIcon className="h-3 w-3 text-indigo-400" />
                )}
                <span>Image / PDF</span>
              </button>
              <input
                ref={refUploadInputRef}
                type="file"
                multiple
                accept="image/*,.pdf,.tex,.bib,.txt,.md,.csv"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void uploadReferenceFiles(e.target.files);
                    e.target.value = "";
                  }
                }}
              />

              <button
                onClick={() => setShowAttachPicker((s) => !s)}
                title="Attach existing project file (@file)"
                className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-gray-400 hover:bg-[#1e222d] hover:text-white"
              >
                <Paperclip className="h-3 w-3" />
                <span>Project file</span>
              </button>
            </div>

            {streaming ? (
              <button
                onClick={stopStreaming}
                className="flex items-center gap-1 rounded bg-red-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-red-500"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                onClick={() => void sendMessage()}
                disabled={!input.trim() || !projectId}
                className="flex items-center gap-1 rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
              >
                <Send className="h-3 w-3" />
                <span>Send</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}

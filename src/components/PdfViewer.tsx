"use client";

import React, { useEffect, useRef, useState } from "react";
import { ZoomIn, ZoomOut, ChevronLeft, ChevronRight, Play, Loader2, FileText } from "lucide-react";

interface PdfViewerProps {
  pdfUrl: string | null;
  compiling: boolean;
  highlightLocation: { page: number; x: number; y: number; ts: number } | null;
  onInverseSync: (page: number, x: number, y: number) => void;
  onCompile: () => void;
}

export default function PdfViewer({
  pdfUrl,
  compiling,
  highlightLocation,
  onInverseSync,
  onCompile,
}: PdfViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1.15);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  // Store rendered page metadata for inverse SyncTeX coordinate conversion
  const pageViewportsRef = useRef<Map<number, { width: number; height: number; scale: number }>>(new Map());

  useEffect(() => {
    if (!pdfUrl) {
      setNumPages(0);
      return;
    }

    let cancelled = false;
    setLoadingPdf(true);
    setPdfError(null);

    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const loadingTask = pdfjs.getDocument({ url: pdfUrl });
        const pdf = await loadingTask.promise;
        if (cancelled) return;

        setNumPages(pdf.numPages);
        const container = containerRef.current;
        if (!container) return;
        container.innerHTML = "";
        pageViewportsRef.current.clear();

        const dpr = window.devicePixelRatio || 1;

        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
          if (cancelled) return;
          const page = await pdf.getPage(pageNum);
          const viewport = page.getViewport({ scale });
          pageViewportsRef.current.set(pageNum, {
            width: viewport.width,
            height: viewport.height,
            scale,
          });

          const wrapper = document.createElement("div");
          wrapper.className = "relative mb-4 shadow-xl bg-white rounded-sm overflow-hidden";
          wrapper.style.width = `${viewport.width}px`;
          wrapper.style.height = `${viewport.height}px`;
          wrapper.dataset.pageNumber = String(pageNum);

          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width * dpr);
          canvas.height = Math.floor(viewport.height * dpr);
          canvas.style.width = `${viewport.width}px`;
          canvas.style.height = `${viewport.height}px`;
          canvas.title = "Double-click or Ctrl+Click to jump to LaTeX source (SyncTeX)";

          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            await page.render({ canvasContext: ctx, viewport, canvas }).promise;
          }

          const handleSyncClick = (e: MouseEvent, force = false) => {
            if (!force && !e.ctrlKey && !e.metaKey) return;
            const rect = canvas.getBoundingClientRect();
            const pdfX = (e.clientX - rect.left) / scale;
            const pdfY = (e.clientY - rect.top) / scale;
            onInverseSync(pageNum, pdfX, pdfY);
          };

          canvas.addEventListener("click", (e) => handleSyncClick(e, false));
          canvas.addEventListener("dblclick", (e) => handleSyncClick(e, true));

          wrapper.appendChild(canvas);
          container.appendChild(wrapper);
        }
      } catch (err) {
        if (!cancelled) {
          setPdfError(err instanceof Error ? err.message : "Failed to render PDF");
        }
      } finally {
        if (!cancelled) setLoadingPdf(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfUrl, scale, onInverseSync]);

  // Forward SyncTeX scroll + pulse marker
  useEffect(() => {
    if (!highlightLocation || !containerRef.current) return;
    const pageEl = containerRef.current.querySelector(
      `[data-page-number="${highlightLocation.page}"]`
    ) as HTMLElement | null;
    if (!pageEl) return;

    pageEl.scrollIntoView({ behavior: "smooth", block: "center" });
    setCurrentPage(highlightLocation.page);

    const marker = document.createElement("div");
    marker.className =
      "pointer-events-none absolute left-6 right-6 h-5 rounded bg-blue-500/25 ring-2 ring-blue-400 transition-opacity duration-700";
    marker.style.top = `${Math.max(0, highlightLocation.y * scale - 10)}px`;
    pageEl.appendChild(marker);
    setTimeout(() => {
      marker.style.opacity = "0";
      setTimeout(() => marker.remove(), 700);
    }, 1200);
  }, [highlightLocation, scale]);

  const scrollToPage = (target: number) => {
    if (!containerRef.current || numPages === 0) return;
    const clamped = Math.max(1, Math.min(target, numPages));
    setCurrentPage(clamped);
    const el = containerRef.current.querySelector(`[data-page-number="${clamped}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col border-l border-[#2a2f3d] bg-[#1a1d26]">
      {/* PDF Toolbar */}
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#2a2f3d] bg-[#161922] px-3 text-xs">
        <div className="flex items-center gap-1.5 text-gray-300">
          <FileText className="h-3.5 w-3.5 text-gray-400" />
          <span className="font-medium">PDF Preview</span>
          {loadingPdf && <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-400" />}
        </div>

        <div className="flex items-center gap-2">
          {numPages > 0 && (
            <div className="flex items-center gap-1 rounded border border-[#2a2f3d] bg-[#1e222d] px-1.5 py-0.5">
              <button
                onClick={() => scrollToPage(currentPage - 1)}
                disabled={currentPage <= 1}
                className="text-gray-300 hover:text-white disabled:opacity-30"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="px-1 text-[11px] text-gray-300">
                {currentPage} / {numPages}
              </span>
              <button
                onClick={() => scrollToPage(currentPage + 1)}
                disabled={currentPage >= numPages}
                className="text-gray-300 hover:text-white disabled:opacity-30"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-center gap-1 rounded border border-[#2a2f3d] bg-[#1e222d] px-1.5 py-0.5">
            <button
              onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2))))}
              title="Zoom out"
              className="text-gray-300 hover:text-white"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="w-10 text-center text-[11px] text-gray-300">
              {Math.round(scale * 100)}%
            </span>
            <button
              onClick={() => setScale((s) => Math.min(2.5, Number((s + 0.15).toFixed(2))))}
              title="Zoom in"
              className="text-gray-300 hover:text-white"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* PDF Canvas Area */}
      <div className="relative flex-1 overflow-auto bg-[#232734] p-5">
        {!pdfUrl ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <div className="rounded-full bg-[#161922] p-4 text-gray-400">
              <FileText className="h-8 w-8" />
            </div>
            <div className="max-w-xs text-xs text-gray-400">
              No compiled PDF yet. Click <strong>Recompile</strong> or press{" "}
              <kbd className="rounded bg-[#161922] px-1.5 py-0.5 font-mono text-gray-200">
                Ctrl+Enter
              </kbd>{" "}
              to compile locally.
            </div>
            <button
              onClick={onCompile}
              disabled={compiling}
              className="flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {compiling ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" />
              )}
              <span>Compile Document</span>
            </button>
          </div>
        ) : pdfError ? (
          <div className="mx-auto max-w-md rounded-md border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-200">
            {pdfError}
          </div>
        ) : (
          <div ref={containerRef} className="flex flex-col items-center" />
        )}
      </div>

      {pdfUrl && (
        <div className="border-t border-[#2a2f3d] bg-[#161922] px-3 py-1 text-[10px] text-gray-500">
          Tip: Double-click or Ctrl+Click anywhere on the PDF to jump to the corresponding LaTeX line.
        </div>
      )}
    </div>
  );
}

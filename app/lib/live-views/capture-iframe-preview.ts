"use client";

import { toBlob } from "html-to-image";

/** Card preview uses aspect-[5/2] — match capture canvas to avoid misleading crops. */
export const LIVE_VIEW_PREVIEW_CAPTURE_WIDTH = 1000;
export const LIVE_VIEW_PREVIEW_CAPTURE_HEIGHT = 400;

/**
 * Live views load Inter from fonts.googleapis.com. html-to-image reads `cssRules`
 * to inline web fonts, which throws SecurityError on cross-origin stylesheets.
 */
export const LIVE_VIEW_PREVIEW_SKIP_FONTS = true;

/** 1×1 transparent GIF — used when remote images fail during embed. */
export const LIVE_VIEW_PREVIEW_IMAGE_PLACEHOLDER =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

export type RasterizePreviewOptions = {
  skipFonts?: boolean;
};

export type CaptureMount = {
  target: HTMLElement;
  cleanup: () => void;
};

function formatCaptureError(error: unknown): string {
  if (error instanceof Error) {
    return error.message || error.name;
  }
  if (error instanceof Event) {
    const target = error.target;
    if (target instanceof HTMLImageElement) {
      return `image-load-failed:${target.currentSrc?.slice(0, 160) ?? target.src?.slice(0, 160) ?? ""}`;
    }
    if (target instanceof SVGSVGElement) {
      return "svg-load-failed";
    }
    return `event:${error.type}`;
  }
  if (typeof error === "string") {
    return error;
  }
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

function stripCrossOriginStylesheets(doc: Document): HTMLLinkElement[] {
  const removed: HTMLLinkElement[] = [];
  doc.querySelectorAll('link[rel="stylesheet"]').forEach((node) => {
    const link = node as HTMLLinkElement;
    const href = link.getAttribute("href") ?? "";
    if (/^https?:\/\//i.test(href)) {
      removed.push(link);
      link.remove();
    }
  });
  return removed;
}

function restoreStylesheets(doc: Document, links: HTMLLinkElement[]) {
  const head = doc.head;
  if (!head) {
    return;
  }
  for (const link of links) {
    head.appendChild(link);
  }
}

function shouldIncludeCaptureNode(node: Node): boolean {
  if (!(node instanceof HTMLElement)) {
    return true;
  }
  const tag = node.tagName;
  if (tag === "SCRIPT" || tag === "NOSCRIPT" || tag === "IFRAME") {
    return false;
  }
  if (node instanceof HTMLLinkElement) {
    const href = node.getAttribute("href") ?? "";
    return !/^https?:\/\//i.test(href);
  }
  return true;
}

async function waitForPaint(): Promise<void> {
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

/**
 * html-to-image uses the parent `window.getComputedStyle`. Nodes that live in an
 * iframe document produce broken SVG and fail image decode with a bare Event.
 * Import the rendered body (and inline styles) into the parent document first.
 */
export function mountIframeBodyInParentDocument(doc: Document): CaptureMount {
  const host = document.createElement("div");
  host.setAttribute("data-live-view-capture-host", "true");
  host.style.cssText = [
    "position:fixed",
    "left:-10000px",
    "top:0",
    "width:1000px",
    "overflow:hidden",
    "visibility:visible",
    "pointer-events:none",
    "z-index:-1",
  ].join(";");

  const theme =
    doc.documentElement.getAttribute("data-theme") ?? doc.body.getAttribute("data-theme");
  if (theme) {
    host.setAttribute("data-theme", theme);
  }

  doc.querySelectorAll("style").forEach((style) => {
    const copy = document.createElement("style");
    copy.textContent = style.textContent;
    host.appendChild(copy);
  });

  const shell = document.createElement("div");
  shell.setAttribute("data-live-view-capture-shell", "true");
  if (doc.body.className) {
    shell.className = doc.body.className;
  }
  const bodyStyle = doc.body.getAttribute("style");
  if (bodyStyle) {
    shell.setAttribute("style", bodyStyle);
  }
  for (const attr of Array.from(doc.body.attributes)) {
    if (attr.name === "class" || attr.name === "style") {
      continue;
    }
    shell.setAttribute(attr.name, attr.value);
  }

  for (const child of Array.from(doc.body.childNodes)) {
    if (child instanceof HTMLScriptElement) {
      continue;
    }
    shell.appendChild(document.importNode(child, true));
  }

  host.appendChild(shell);
  document.body.appendChild(host);

  return {
    target: shell,
    cleanup: () => host.remove(),
  };
}

function buildRasterizeOptions(options: RasterizePreviewOptions, contentWidth: number, contentHeight: number) {
  const canvasHeight = Math.round(
    (LIVE_VIEW_PREVIEW_CAPTURE_WIDTH / contentWidth) * contentHeight,
  );

  return {
    width: contentWidth,
    height: contentHeight,
    canvasWidth: LIVE_VIEW_PREVIEW_CAPTURE_WIDTH,
    canvasHeight,
    pixelRatio: 1,
    cacheBust: true,
    skipAutoScale: true,
    skipFonts: options.skipFonts ?? LIVE_VIEW_PREVIEW_SKIP_FONTS,
    backgroundColor: "#141820",
    imagePlaceholder: LIVE_VIEW_PREVIEW_IMAGE_PLACEHOLDER,
    filter: shouldIncludeCaptureNode,
    onImageErrorHandler: () => LIVE_VIEW_PREVIEW_IMAGE_PLACEHOLDER,
    style: {
      margin: "0",
      transform: "none",
    },
  };
}

export async function rasterizeLiveViewPreview(
  target: HTMLElement,
  options: RasterizePreviewOptions = {},
): Promise<Blob | null> {
  const contentWidth = Math.max(target.scrollWidth, LIVE_VIEW_PREVIEW_CAPTURE_WIDTH);
  const contentHeight = Math.min(
    Math.max(target.scrollHeight, LIVE_VIEW_PREVIEW_CAPTURE_HEIGHT),
    LIVE_VIEW_PREVIEW_CAPTURE_HEIGHT,
  );
  const baseOptions = buildRasterizeOptions(options, contentWidth, contentHeight);

  try {
    const webp = await toBlob(target, { ...baseOptions, type: "image/webp", quality: 0.82 });
    if (webp && webp.size > 0) {
      return webp;
    }
  } catch (webpError) {
    console.debug("[live-views] capture preview webp failed", formatCaptureError(webpError));
  }

  try {
    const png = await toBlob(target, { ...baseOptions, type: "image/png" });
    return png && png.size > 0 ? png : null;
  } catch (error) {
    console.warn("[live-views] capture preview failed", formatCaptureError(error), {
      scrollHeight: target.scrollHeight,
      clientHeight: target.clientHeight,
      scrollWidth: target.scrollWidth,
      tagName: target.tagName,
    });
    return null;
  }
}

/** Rasterize a loaded live-view iframe into an image blob for card thumbnails. */
export async function captureLiveViewIframePreview(
  iframe: HTMLIFrameElement,
): Promise<Blob | null> {
  const doc = iframe.contentDocument;
  if (!doc?.body) {
    return null;
  }

  const removedLinks = stripCrossOriginStylesheets(doc);
  try {
    await waitForPaint();
    if (doc.fonts?.ready) {
      await doc.fonts.ready.catch(() => undefined);
    }

    const { target, cleanup } = mountIframeBodyInParentDocument(doc);
    try {
      await waitForPaint();
      return await rasterizeLiveViewPreview(target);
    } finally {
      cleanup();
    }
  } finally {
    restoreStylesheets(doc, removedLinks);
  }
}

"use client";

import DOMPurify from "dompurify";

export function sanitizeMarkdownHtml(html: string, opts: { allowRemoteImages?: boolean } = {}): string {
  if (typeof window === "undefined") {
    return html.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch] ?? ch);
  }
  const allowRemoteImages = opts.allowRemoteImages ?? false;
  const normalized = html.replace(/<input (checked="" )?disabled="" type="checkbox"\s*\/?>/g, (_m, checked) =>
    checked ? "☑\u00A0" : "☐\u00A0"
  );

  const hook = (node: Element) => {
    if (node.tagName === "A") {
      const href = node.getAttribute("href") ?? "";
      if (/^\s*(javascript|vbscript|data):/i.test(href)) node.removeAttribute("href");
      node.setAttribute("rel", "noopener noreferrer nofollow");
      node.setAttribute("target", "_blank");
    }
    if (node.tagName === "IMG") {
      const src = node.getAttribute("src") ?? "";
      const isLocal = /^\s*(data:image\/|blob:)/i.test(src);
      const isRemote = /^\s*(https?:|\/\/)/i.test(src);
      if (!isLocal && !(allowRemoteImages && isRemote)) {
        node.setAttribute("data-blocked-src", src);
        node.removeAttribute("src");
        node.setAttribute("alt", `[${isRemote ? "remote image blocked" : "image not available"}: ${node.getAttribute("alt") || src}]`);
      }
      node.removeAttribute("srcset");
    }
  };

  DOMPurify.addHook("afterSanitizeAttributes", hook);
  try {
    return DOMPurify.sanitize(normalized, {
      FORBID_TAGS: ["style", "iframe", "form", "input", "button", "textarea", "select", "object", "embed"],
      ADD_TAGS: [],
      ADD_ATTR: ["target"],
      ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel):|#|\/|\.|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
    });
  } finally {
    DOMPurify.removeHook("afterSanitizeAttributes", hook);
  }
}

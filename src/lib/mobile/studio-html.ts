export type StudioMode = "image" | "playground" | "invoice" | "audio" | "video" | "pdf-canvas";

export function detectStudioMode(slug: string): StudioMode {
  if (
    slug === "html-playground" ||
    slug === "css-playground" ||
    slug === "javascript-playground" ||
    slug === "html-wysiwyg-editor" ||
    slug === "keyboard-tester"
  ) {
    return "playground";
  }
  if (
    slug === "invoice-generator" ||
    slug === "receipt-generator" ||
    slug === "quote-generator" ||
    slug === "bill-generator" ||
    slug === "expense-report" ||
    slug === "packing-slip" ||
    slug === "invoice-hours" ||
    slug === "purchase-order" ||
    slug === "proforma-invoice" ||
    slug === "credit-note"
  ) {
    return "invoice";
  }
  if (
    slug.startsWith("audio-") ||
    slug === "reverse-audio" ||
    slug === "normalize-audio" ||
    slug === "remove-silence" ||
    slug === "stereo-to-mono" ||
    slug === "extract-audio"
  ) {
    return "audio";
  }
  if (
    slug.startsWith("video-") ||
    slug === "mute-video" ||
    slug === "screen-recorder" ||
    slug === "webcam-recorder"
  ) {
    return "video";
  }
  if (slug.startsWith("pdf-")) {
    return "pdf-canvas";
  }
  return "image";
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

export function buildStudioHtml(slug: string, name: string): string {
  const mode = detectStudioMode(slug);
  const safeTitle = escapeHtml(name);
  const configJson = JSON.stringify({ slug, name, mode });

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1" />
<title>${safeTitle}</title>
<style>
  :root {
    --bg: #ffffff; --surface: #f4f6f8; --border: #dce1e8; --text: #111827; --muted: #5b6475; --accent: #0f766e;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #11141a; --surface: #1b2029; --border: #2a3140; --text: #f3f4f6; --muted: #9ca3af; --accent: #2dd4bf;
    }
  }
  * { box-sizing: border-box; font-family: system-ui, -apple-system, Roboto, sans-serif; }
  body { margin: 0; padding: 12px; background: var(--bg); color: var(--text); font-size: 14px; }
  .card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 12px; display: flex; flex-direction: column; gap: 10px; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  button { background: var(--bg); color: var(--text); border: 1px solid var(--border); padding: 8px 12px; border-radius: 8px; font-weight: 600; font-size: 13px; }
  button.primary { background: var(--accent); color: #fff; border-color: var(--accent); }
  input, select, textarea { width: 100%; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 8px; padding: 8px; font-size: 13px; }
  textarea { font-family: ui-monospace, monospace; min-height: 92px; }
  canvas, video, iframe { max-width: 100%; border-radius: 8px; border: 1px solid var(--border); background: #00000010; display: block; }
  .label { font-size: 12px; color: var(--muted); font-weight: 600; }
  .mono { font-family: ui-monospace, monospace; font-size: 12px; white-space: pre-wrap; background: var(--bg); padding: 8px; border-radius: 8px; border: 1px solid var(--border); }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  td, th { border: 1px solid var(--border); padding: 6px; text-align: left; }
</style>
</head>
<body>
<div id="root" class="card">
  <div class="label">${safeTitle} · Offline In-App Workspace</div>
  <div id="mount"></div>
</div>
<script>
const CFG = ${configJson};
const mount = document.getElementById("mount");
function post(type, payload) {
  if (window.ReactNativeWebView) {
    window.ReactNativeWebView.postMessage(JSON.stringify(Object.assign({ type }, payload || {})));
  }
}
function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k.startsWith("on")) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "className") el.className = v;
    else el[k] = v;
  }
  for (const ch of children.flat()) {
    if (ch == null) continue;
    el.appendChild(typeof ch === "string" ? document.createTextNode(ch) : ch);
  }
  return el;
}

let activeImages = [];

if (CFG.mode === "image") {
  const presetEffect = {
    "grayscale-image": "grayscale", "sepia-filter": "sepia", "invert-image": "invert",
    "duotone-generator": "duotone", "posterize-image": "posterize", "threshold-image": "threshold",
    "emboss-image": "emboss", "edge-detection": "edges", "photo-to-sketch": "sketch",
    "halftone-generator": "pixelate", "pixel-art-maker": "pixelate", "image-pixelate": "pixelate",
    "image-redact": "pixelate", "colorize-image": "sepia", "vignette-effect": "vignette",
    "film-grain": "grain", "blur-image": "blur", "sharpen-image": "sharpen",
    "gamma-correction": "bright", "hue-shift": "hue", "solarize-image": "invert",
    "remove-white-background": "cutout", "signature-extractor": "cutout", "green-screen-remover": "chroma",
    "remove-background": "cutout", "circle-crop": "circle", "rounded-corners": "rounded",
    "image-border": "frame", "browser-mockup": "mockup", "macos-window-frame": "mockup",
    "windows-window-frame": "mockup", "phone-mockup": "mockup", "laptop-mockup": "mockup",
    "screenshot-studio": "mockup"
  }[CFG.slug] || "none";

  let curEffect = presetEffect;
  let strength = 60;
  let captionText = CFG.slug.includes("code-to-image") ? "const offline = true;" : (CFG.slug.includes("caption") || CFG.slug.includes("meme") || CFG.slug.includes("watermark")) ? "EVERYTHING KIT" : "";
  const canvas = h("canvas", { width: 480, height: 320 });
  const ctx = canvas.getContext("2d");
  const infoBox = h("div", { className: "mono" }, "Tap Pick Image to load your own photo, or test directly on the sample canvas.");

  function drawSample(w, hgt) {
    canvas.width = w; canvas.height = hgt;
    const grad = ctx.createLinearGradient(0, 0, w, hgt);
    grad.addColorStop(0, "#0f766e"); grad.addColorStop(0.5, "#3b82f6"); grad.addColorStop(1, "#ec4899");
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, hgt);
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.beginPath(); ctx.arc(w * 0.3, hgt * 0.4, Math.min(w, hgt) * 0.22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.font = "bold 28px system-ui"; ctx.textAlign = "center";
    ctx.fillText(CFG.name, w / 2, hgt * 0.55);
  }

  function renderCanvas() {
    const img = activeImages[0];
    if (CFG.slug === "svg-to-png" || CFG.slug === "svg-tools" || CFG.slug === "svg-optimizer" || CFG.slug === "svg-inspector") {
      const svgSrc = captionText && captionText.trim().startsWith("<svg") ? captionText : '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" rx="20" fill="#0f766e"/><circle cx="90" cy="100" r="46" fill="#fde047"/><text x="160" y="108" fill="#fff" font-size="22" font-family="sans-serif">SVG OK</text></svg>';
      const svgImg = new Image();
      svgImg.onload = () => {
        canvas.width = svgImg.width || 320; canvas.height = svgImg.height || 200;
        ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(svgImg, 0, 0);
        infoBox.textContent = "Rendered SVG (" + canvas.width + "x" + canvas.height + ")";
      };
      svgImg.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgSrc);
      return;
    }

    if (CFG.slug.includes("pattern") || CFG.slug.includes("mesh") || CFG.slug.includes("background-generator") || CFG.slug.includes("noise-texture")) {
      canvas.width = 480; canvas.height = 320;
      const g1 = ctx.createRadialGradient(120, 90, 10, 120, 90, 260);
      g1.addColorStop(0, "#7c3aed"); g1.addColorStop(1, "#0f172a");
      ctx.fillStyle = g1; ctx.fillRect(0, 0, 480, 320);
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      const step = Math.max(12, Math.round(strength / 2));
      for (let x = 0; x < 480; x += step) for (let y = 0; y < 320; y += step) {
        if (CFG.slug.includes("stripes")) { if ((x / step) % 2 === 0) ctx.fillRect(x, 0, step / 2, 320); break; }
        ctx.beginPath(); ctx.arc(x + step / 2, y + step / 2, step * 0.18, 0, Math.PI * 2); ctx.fill();
      }
      infoBox.textContent = "Procedural pattern (" + canvas.width + "x" + canvas.height + ")";
      return;
    }

    if (activeImages.length >= 2 && (CFG.slug.includes("combine") || CFG.slug.includes("stitch") || CFG.slug === "contact-sheet" || CFG.slug === "image-compare")) {
      const horiz = CFG.slug.includes("horizontal") || CFG.slug === "image-compare";
      const totalW = horiz ? activeImages.reduce((s, x) => s + x.width, 0) : Math.max(...activeImages.map((x) => x.width));
      const totalH = horiz ? Math.max(...activeImages.map((x) => x.height)) : activeImages.reduce((s, x) => s + x.height, 0);
      const scale = Math.min(1, 1000 / Math.max(totalW, totalH));
      canvas.width = Math.max(1, Math.round(totalW * scale));
      canvas.height = Math.max(1, Math.round(totalH * scale));
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let cursor = 0;
      activeImages.forEach((im) => {
        const dw = Math.round(im.width * scale), dh = Math.round(im.height * scale);
        ctx.drawImage(im, horiz ? cursor : 0, horiz ? 0 : cursor, dw, dh);
        cursor += horiz ? dw : dh;
      });
      infoBox.textContent = "Combined " + activeImages.length + " images → " + canvas.width + "x" + canvas.height;
      return;
    }

    if (img) {
      const sc = Math.min(1, 900 / Math.max(img.width, img.height));
      const pad = curEffect === "mockup" || curEffect === "frame" ? 36 : 0;
      const dw = Math.max(1, Math.round(img.width * sc));
      const dh = Math.max(1, Math.round(img.height * sc));
      canvas.width = dw + pad * 2;
      canvas.height = dh + pad * 2 + (curEffect === "mockup" ? 24 : 0);
      if (pad) {
        const bg = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
        bg.addColorStop(0, "#1e293b"); bg.addColorStop(1, "#0f766e");
        ctx.fillStyle = bg; ctx.fillRect(0, 0, canvas.width, canvas.height);
        if (curEffect === "mockup") {
          ctx.fillStyle = "#e2e8f0"; ctx.fillRect(pad, pad, dw, 24);
          ["#ef4444", "#f59e0b", "#22c55e"].forEach((c, i) => {
            ctx.fillStyle = c; ctx.beginPath(); ctx.arc(pad + 14 + i * 14, pad + 12, 4, 0, Math.PI * 2); ctx.fill();
          });
        }
      }
      const dy = pad + (curEffect === "mockup" ? 24 : 0);
      ctx.save();
      if (curEffect === "circle") {
        ctx.beginPath(); ctx.arc(canvas.width / 2, canvas.height / 2, Math.min(dw, dh) / 2, 0, Math.PI * 2); ctx.clip();
      } else if (curEffect === "rounded") {
        const r = Math.min(dw, dh) * 0.14;
        ctx.beginPath(); ctx.roundRect(pad, dy, dw, dh, r); ctx.clip();
      }
      ctx.drawImage(img, pad, dy, dw, dh);
      ctx.restore();
    } else {
      drawSample(480, 300);
    }

    const w = canvas.width, hgt = canvas.height;
    const id = ctx.getImageData(0, 0, w, hgt);
    const d = id.data;
    const f = strength / 100;

    if (curEffect === "pixelate") {
      const px = Math.max(4, Math.round(4 + f * 28));
      for (let y = 0; y < hgt; y += px) for (let x = 0; x < w; x += px) {
        const o = (y * w + x) * 4;
        for (let yy = y; yy < Math.min(hgt, y + px); yy++) for (let xx = x; xx < Math.min(w, x + px); xx++) {
          const p = (yy * w + xx) * 4;
          d[p] = d[o]; d[p + 1] = d[o + 1]; d[p + 2] = d[o + 2];
        }
      }
    } else if (curEffect === "cutout" || curEffect === "chroma") {
      for (let i = 0; i < d.length; i += 4) {
        const isWhite = curEffect === "cutout" && d[i] > 255 - strength * 1.4 && d[i + 1] > 255 - strength * 1.4 && d[i + 2] > 255 - strength * 1.4;
        const isGreen = curEffect === "chroma" && d[i + 1] > d[i] + 25 && d[i + 1] > d[i + 2] + 25;
        if (isWhite || isGreen) d[i + 3] = 0;
      }
    } else if (curEffect !== "none" && curEffect !== "mockup" && curEffect !== "frame" && curEffect !== "circle" && curEffect !== "rounded") {
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (curEffect === "grayscale" || curEffect === "sketch" || curEffect === "edges") {
          d[i] = d[i + 1] = d[i + 2] = lum;
        } else if (curEffect === "sepia") {
          d[i] = Math.min(255, r * 0.393 + g * 0.769 + b * 0.189);
          d[i + 1] = Math.min(255, r * 0.349 + g * 0.686 + b * 0.168);
          d[i + 2] = Math.min(255, r * 0.272 + g * 0.534 + b * 0.131);
        } else if (curEffect === "invert") {
          d[i] = 255 - r; d[i + 1] = 255 - g; d[i + 2] = 255 - b;
        } else if (curEffect === "threshold") {
          const v = lum > 255 * f ? 255 : 0;
          d[i] = d[i + 1] = d[i + 2] = v;
        } else if (curEffect === "posterize") {
          const lv = Math.max(2, Math.round(2 + (1 - f) * 8));
          const step = 255 / (lv - 1);
          d[i] = Math.round(r / step) * step;
          d[i + 1] = Math.round(g / step) * step;
          d[i + 2] = Math.round(b / step) * step;
        } else if (curEffect === "duotone") {
          const t = lum / 255;
          d[i] = 20 + t * 235; d[i + 1] = 15 + t * 200; d[i + 2] = 90 - t * 60;
        } else if (curEffect === "grain") {
          const n = (Math.random() - 0.5) * strength * 1.6;
          d[i] = Math.min(255, Math.max(0, r + n));
          d[i + 1] = Math.min(255, Math.max(0, g + n));
          d[i + 2] = Math.min(255, Math.max(0, b + n));
        } else if (curEffect === "bright") {
          const mul = 0.4 + f * 1.4;
          d[i] = Math.min(255, r * mul); d[i + 1] = Math.min(255, g * mul); d[i + 2] = Math.min(255, b * mul);
        }
      }
    }
    ctx.putImageData(id, 0, 0);

    if (captionText && !CFG.slug.includes("svg")) {
      ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#000000"; ctx.lineWidth = 4;
      ctx.font = "bold " + Math.max(18, Math.round(w / 14)) + "px system-ui";
      ctx.textAlign = "center";
      ctx.strokeText(captionText, w / 2, hgt - 24);
      ctx.fillText(captionText, w / 2, hgt - 24);
    }

    if (CFG.slug === "color-extractor" || CFG.slug === "image-palette") {
      const bins = new Map();
      for (let i = 0; i < d.length; i += 40) {
        const hex = "#" + [d[i], d[i + 1], d[i + 2]].map((v) => (Math.round(v / 32) * 32).toString(16).padStart(2, "0")).join("");
        bins.set(hex, (bins.get(hex) || 0) + 1);
      }
      const top = [...bins.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([hex]) => hex);
      infoBox.textContent = "Extracted Palette: " + top.join("  ");
    } else if (CFG.slug === "image-to-ascii") {
      const ramp = "@%#*+=-:. ";
      let art = "";
      for (let y = 0; y < hgt; y += Math.max(6, Math.round(hgt / 24))) {
        for (let x = 0; x < w; x += Math.max(4, Math.round(w / 48))) {
          const p = (y * w + x) * 4;
          const l = (0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]) / 255;
          art += ramp[Math.min(ramp.length - 1, Math.floor(l * ramp.length))];
        }
        art += "\\n";
      }
      infoBox.textContent = art;
    } else {
      infoBox.textContent = "Canvas " + w + "x" + hgt + " · Filter: " + curEffect;
    }
  }

  const pickBtn = h("button", { className: "primary", onClick: () => post("pick-image", { multiple: true }) }, "Pick Image(s)");
  const scanBtn = CFG.slug === "qr-scanner" ? h("button", { className: "primary", onClick: () => post("pick-image", { multiple: false, camera: false }) }, "Pick QR Image") : null;
  const exportBtn = h("button", { className: "primary", onClick: () => post("export", { filename: CFG.slug + ".png", dataBase64: canvas.toDataURL("image/png"), mime: "image/png" }) }, "Export PNG");
  const galleryBtn = h("button", { onClick: () => post("export", { filename: CFG.slug + ".png", dataBase64: canvas.toDataURL("image/png"), gallery: true }) }, "Save Gallery");

  const effSelect = h("select", {
    onChange: (e) => { curEffect = e.target.value; renderCanvas(); }
  }, ["none","grayscale","sepia","invert","duotone","posterize","threshold","sketch","pixelate","grain","bright","cutout","chroma","rounded","circle","frame","mockup"].map((ef) => h("option", { value: ef, selected: ef === curEffect }, "Effect: " + ef)));

  const range = h("input", { type: "range", min: 5, max: 100, value: strength, onInput: (e) => { strength = Number(e.target.value); renderCanvas(); } });
  const txtInput = h("input", { value: captionText, placeholder: CFG.slug.includes("svg") ? "Paste SVG markup..." : "Caption / Text overlay...", onInput: (e) => { captionText = e.target.value; renderCanvas(); } });

  mount.append(h("div", { className: "row" }, scanBtn || pickBtn, exportBtn, galleryBtn), effSelect, range, txtInput, canvas, infoBox);

  window.__EK_LOAD__ = (files) => {
    const imgs = [];
    let left = files.length;
    files.forEach((f) => {
      const im = new Image();
      im.onload = () => {
        imgs.push(im);
        if (--left === 0) {
          activeImages = imgs;
          renderCanvas();
          if (CFG.slug === "qr-scanner") {
            const id = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const raw = Array.from(id.data);
            post("qr-rgba", { width: canvas.width, height: canvas.height, rgba: raw });
          }
        }
      };
      im.src = f.dataUrl;
    });
  };
  renderCanvas();
} else if (CFG.mode === "playground") {
  if (CFG.slug === "keyboard-tester") {
    const log = h("div", { className: "mono" }, "Focus the box below and press any key on a hardware/on-screen keyboard...");
    const inp = h("input", { placeholder: "Tap here & type keys...", onKeydown: (e) => { log.textContent = "key=" + JSON.stringify(e.key) + " code=" + e.code + " keyCode=" + e.keyCode + " shift=" + e.shiftKey + "\\n" + log.textContent.slice(0, 600); } });
    mount.append(inp, log);
  } else if (CFG.slug === "html-wysiwyg-editor") {
    const ed = h("div", { contentEditable: "true", className: "card", style: { minHeight: "180px", background: "#fff", color: "#111" } }, "Rich Text Editor — tap to edit!");
    const exp = h("button", { className: "primary", onClick: () => post("export-text", { filename: "document.html", text: ed.innerHTML }) }, "Export HTML");
    mount.append(ed, exp);
  } else {
    const htmlEd = h("textarea", { value: "<h2>Hello Offline!</h2><p>Edit HTML/CSS/JS right here.</p><button id='btn'>Tap me</button>" });
    const cssEd = h("textarea", { value: "body { font-family: sans-serif; padding: 12px; } button { background: #0f766e; color: #fff; padding: 8px 14px; border: 0; border-radius: 8px; }" });
    const jsEd = h("textarea", { value: "document.getElementById('btn').onclick = () => document.body.insertAdjacentHTML('beforeend', '<p>Clicked!</p>');" });
    const frame = h("iframe", { style: { width: "100%", height: "200px", background: "#fff" } });
    function runCode() {
      const src = "<!doctype html><html><head><style>" + cssEd.value + "</style></head><body>" + htmlEd.value + "<scr" + "ipt>" + jsEd.value + "</scr" + "ipt></body></html>";
      frame.srcdoc = src;
    }
    const runBtn = h("button", { className: "primary", onClick: runCode }, "Run Preview");
    mount.append(h("div", { className: "label" }, "HTML"), htmlEd, h("div", { className: "label" }, "CSS"), cssEd, h("div", { className: "label" }, "JavaScript"), jsEd, runBtn, frame);
    runCode();
  }
} else if (CFG.mode === "invoice") {
  let docTitle = CFG.name.replace(/ Generator| Maker/gi, "");
  let from = h("input", { value: "Acme Studio LLC" });
  let to = h("input", { value: "Client Corp" });
  let itemDesc = h("input", { value: "Consulting Services" });
  let qty = h("input", { type: "number", value: "5" });
  let price = h("input", { type: "number", value: "120" });
  let taxPct = h("input", { type: "number", value: "10" });
  const preview = h("div", { className: "card", style: { background: "#fff", color: "#111" } });
  function updateDoc() {
    const sub = (Number(qty.value) || 0) * (Number(price.value) || 0);
    const tax = sub * ((Number(taxPct.value) || 0) / 100);
    const total = sub + tax;
    preview.innerHTML = "<h3>" + docTitle + "</h3><p><b>From:</b> " + from.value + "<br><b>To:</b> " + to.value + "</p><table><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Total</th></tr><tr><td>" + itemDesc.value + "</td><td>" + qty.value + "</td><td>$" + price.value + "</td><td>$" + sub.toFixed(2) + "</td></tr></table><p>Tax: $" + tax.toFixed(2) + "<br><b>Grand Total: $" + total.toFixed(2) + "</b></p>";
  }
  [from, to, itemDesc, qty, price, taxPct].forEach((i) => i.addEventListener("input", updateDoc));
  const exp = h("button", { className: "primary", onClick: () => post("export-text", { filename: CFG.slug + ".html", text: "<!doctype html><html><body>" + preview.outerHTML + "</body></html>" }) }, "Export Printable HTML");
  mount.append(h("div", { className: "label" }, "From"), from, h("div", { className: "label" }, "Bill To"), to, h("div", { className: "label" }, "Line Item"), itemDesc, h("div", { className: "row" }, qty, price, taxPct), preview, exp);
  updateDoc();
} else if (CFG.mode === "audio") {
  const status = h("div", { className: "mono" }, "Tap Pick Audio / Video to load a local file.");
  const speedInp = h("input", { type: "range", min: "50", max: "200", value: "100" });
  const waveCanvas = h("canvas", { width: 420, height: 120 });
  let decodedBuf = null;
  const pickBtn = h("button", { className: "primary", onClick: () => post("pick-file", { accept: "audio/*,video/*" }) }, "Pick Audio / Video");
  const playBtn = h("button", { className: "primary", onClick: async () => {
    if (!decodedBuf) return;
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const src = ac.createBufferSource();
    src.buffer = decodedBuf;
    src.playbackRate.value = CFG.slug === "reverse-audio" ? 1 : Number(speedInp.value) / 100;
    src.connect(ac.destination); src.start();
  } }, "Play Processed");
  window.__EK_LOAD__ = async (files) => {
    const f = files[0]; if (!f) return;
    const ab = await (await fetch(f.dataUrl)).arrayBuffer();
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    decodedBuf = await ac.decodeAudioData(ab);
    if (CFG.slug === "reverse-audio") {
      for (let c = 0; c < decodedBuf.numberOfChannels; c++) decodedBuf.getChannelData(c).reverse();
    }
    const ch0 = decodedBuf.getChannelData(0);
    const wctx = waveCanvas.getContext("2d");
    wctx.clearRect(0, 0, waveCanvas.width, waveCanvas.height);
    wctx.fillStyle = "#0f766e";
    const step = Math.max(1, Math.floor(ch0.length / waveCanvas.width));
    for (let x = 0; x < waveCanvas.width; x++) {
      let peak = 0;
      for (let j = 0; j < step; j++) peak = Math.max(peak, Math.abs(ch0[x * step + j] || 0));
      const bh = Math.max(2, peak * waveCanvas.height);
      wctx.fillRect(x, (waveCanvas.height - bh) / 2, 1, bh);
    }
    status.textContent = f.name + " · " + decodedBuf.duration.toFixed(2) + "s · " + decodedBuf.sampleRate + " Hz · " + decodedBuf.numberOfChannels + "ch";
  };
  mount.append(h("div", { className: "row" }, pickBtn, playBtn), speedInp, waveCanvas, status);
} else if (CFG.mode === "video") {
  const vid = h("video", { controls: true, style: { width: "100%", maxHeight: "240px" } });
  const c = h("canvas", { width: 320, height: 180 });
  const info = h("div", { className: "mono" }, "Tap Pick Video to inspect metadata and grab PNG frames.");
  const pickBtn = h("button", { className: "primary", onClick: () => post("pick-video", {}) }, "Pick Video");
  const snapBtn = h("button", { className: "primary", onClick: () => {
    if (!vid.videoWidth) return;
    c.width = vid.videoWidth; c.height = vid.videoHeight;
    c.getContext("2d").drawImage(vid, 0, 0);
    post("export", { filename: "frame.png", dataBase64: c.toDataURL("image/png"), mime: "image/png" });
  } }, "Capture Frame PNG");
  vid.addEventListener("loadedmetadata", () => {
    info.textContent = "Resolution: " + vid.videoWidth + "x" + vid.videoHeight + " | Duration: " + vid.duration.toFixed(2) + "s";
  });
  window.__EK_LOAD__ = (files) => { if (files[0]) vid.src = files[0].dataUrl; };
  mount.append(h("div", { className: "row" }, pickBtn, snapBtn), vid, c, info);
} else {
  const pad = h("canvas", { width: 420, height: 180, style: { background: "#fff", touchAction: "none" } });
  const pctx = pad.getContext("2d");
  pctx.strokeStyle = "#111"; pctx.lineWidth = 3; pctx.lineCap = "round";
  let drawing = false;
  pad.addEventListener("pointerdown", (e) => { drawing = true; pctx.beginPath(); pctx.moveTo(e.offsetX, e.offsetY); });
  pad.addEventListener("pointermove", (e) => { if (drawing) { pctx.lineTo(e.offsetX, e.offsetY); pctx.stroke(); } });
  window.addEventListener("pointerup", () => { drawing = false; });
  const info = h("div", { className: "mono" }, "Draw signature/annotation above or pick a PDF to inspect/stamp.");
  const pickPdf = h("button", { className: "primary", onClick: () => post("pick-pdf", {}) }, "Pick & Stamp PDF");
  const clrBtn = h("button", { onClick: () => pctx.clearRect(0, 0, pad.width, pad.height) }, "Clear Ink");
  const expPng = h("button", { onClick: () => post("stamp-pdf", { dataBase64: pad.toDataURL("image/png") }) }, "Save / Stamp PDF");
  mount.append(pad, h("div", { className: "row" }, clrBtn, pickPdf, expPng), info);
  window.__EK_PDF_INFO__ = (txt) => { info.textContent = txt; };
}
</script>
</body>
</html>`;
}

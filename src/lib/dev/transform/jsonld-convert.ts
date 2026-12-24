import jsonld, { type DocumentLoader } from "jsonld";

export const JSONLD_MODES = [
  "compacted",
  "expanded",
  "flattened",
  "framed",
  "n-quads",
  "normalized",
] as const;

export type JsonLdMode = (typeof JSONLD_MODES)[number];

export interface JsonLdModeMeta {
  value: JsonLdMode;
  label: string;
  outputLabel: string;
  ext: string;
  needsSecondary: "context" | "frame" | null;
}

export const JSONLD_MODE_META: Record<JsonLdMode, JsonLdModeMeta> = {
  compacted: { value: "compacted", label: "Compacted", outputLabel: "Compacted JSON-LD", ext: "jsonld", needsSecondary: "context" },
  expanded: { value: "expanded", label: "Expanded", outputLabel: "Expanded JSON-LD", ext: "jsonld", needsSecondary: null },
  flattened: { value: "flattened", label: "Flattened", outputLabel: "Flattened JSON-LD", ext: "jsonld", needsSecondary: "context" },
  framed: { value: "framed", label: "Framed", outputLabel: "Framed JSON-LD", ext: "jsonld", needsSecondary: "frame" },
  "n-quads": { value: "n-quads", label: "N-Quads", outputLabel: "N-Quads (RDF)", ext: "nq", needsSecondary: null },
  normalized: { value: "normalized", label: "Normalized", outputLabel: "Normalized N-Quads", ext: "nq", needsSecondary: null },
};

export interface JsonLdConvertOptions {
  secondary?: string;
  allowRemoteContext?: boolean;
}

function createDocumentLoader(allowRemote: boolean): DocumentLoader {
  return async (url: string) => {
    if (!allowRemote) {
      throw new Error(
        `Remote @context blocked in offline mode (${url}). Inline your @context object, or enable "Allow remote @context" to fetch directly from your browser.`,
      );
    }
    const res = await fetch(url, {
      headers: {
        Accept: "application/ld+json, application/json;q=0.9",
      },
    });
    if (!res.ok) {
      throw new Error(`Failed to load remote @context ${url} (HTTP ${res.status})`);
    }
    const document = (await res.json()) as Record<string, unknown>;
    return {
      contextUrl: null,
      documentUrl: url,
      document,
    };
  };
}

export async function convertJsonLd(
  docInput: string,
  mode: JsonLdMode,
  options: JsonLdConvertOptions = {},
): Promise<string> {
  const trimmed = docInput.trim();
  if (!trimmed) return "";

  const doc = JSON.parse(trimmed) as unknown;
  let blockedReason: string | null = null;
  const rawLoader = createDocumentLoader(Boolean(options.allowRemoteContext));
  const documentLoader: DocumentLoader = async (url) => {
    try {
      return await rawLoader(url);
    } catch (err) {
      if (!options.allowRemoteContext && err instanceof Error) {
        blockedReason = err.message;
      }
      throw err;
    }
  };
  const secondaryText = options.secondary?.trim();

  try {
    switch (mode) {
      case "compacted": {
        const ctx = secondaryText ? (JSON.parse(secondaryText) as unknown) : {};
        const res = await jsonld.compact(doc, ctx, { documentLoader });
        return JSON.stringify(res, null, 2) + "\n";
      }
      case "expanded": {
        const res = await jsonld.expand(doc, { documentLoader });
        return JSON.stringify(res, null, 2) + "\n";
      }
      case "flattened": {
        const ctx = secondaryText ? (JSON.parse(secondaryText) as unknown) : null;
        const res = await jsonld.flatten(doc, ctx, { documentLoader });
        return JSON.stringify(res, null, 2) + "\n";
      }
      case "framed": {
        const frame = secondaryText ? (JSON.parse(secondaryText) as unknown) : {};
        const res = await jsonld.frame(doc, frame, { documentLoader });
        return JSON.stringify(res, null, 2) + "\n";
      }
      case "n-quads": {
        const res = await jsonld.toRDF(doc, { format: "application/n-quads", documentLoader });
        return typeof res === "string" ? res : JSON.stringify(res, null, 2) + "\n";
      }
      case "normalized": {
        return await jsonld.canonize(doc, {
          algorithm: "URDNA2015",
          format: "application/n-quads",
          documentLoader,
        });
      }
    }
  } catch (err) {
    if (blockedReason) throw new Error(blockedReason);
    throw err;
  }
}

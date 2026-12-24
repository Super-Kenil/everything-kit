declare module "jsonld" {
  export interface RemoteDocument {
    contextUrl?: string | null;
    documentUrl: string;
    document: string | Record<string, unknown>;
  }

  export type DocumentLoader = (url: string) => Promise<RemoteDocument>;

  export interface JsonLdOptions {
    documentLoader?: DocumentLoader;
    base?: string;
    compactArrays?: boolean;
    format?: string;
    algorithm?: string;
  }

  const jsonld: {
    compact(doc: unknown, ctx: unknown, options?: JsonLdOptions): Promise<Record<string, unknown>>;
    expand(doc: unknown, options?: JsonLdOptions): Promise<Array<Record<string, unknown>>>;
    flatten(doc: unknown, ctx?: unknown, options?: JsonLdOptions): Promise<Record<string, unknown> | Array<Record<string, unknown>>>;
    frame(doc: unknown, frame: unknown, options?: JsonLdOptions): Promise<Record<string, unknown>>;
    toRDF(doc: unknown, options?: JsonLdOptions): Promise<string | unknown[]>;
    canonize(doc: unknown, options?: JsonLdOptions): Promise<string>;
    documentLoaders: {
      xhr?: () => DocumentLoader;
      node?: () => DocumentLoader;
    };
  };

  export default jsonld;
}

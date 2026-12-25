"use client";

import { useEffect, useState } from "react";
import forge from "node-forge";
import { CheckCircle2, FileCheck, ShieldAlert, XCircle } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Badge, KeyValue, Notice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { formatBytes } from "@/lib/files/helpers";
import { useIncomingFiles } from "@/lib/use-files";

interface CertAttributes {
  commonName?: string;
  organizationName?: string;
  organizationalUnitName?: string;
  countryName?: string;
  localityName?: string;
  stateOrProvinceName?: string;
  emailAddress?: string;
  serialNumber?: string;
}

interface ParsedCert {
  isClient: boolean;
  issuedBy: CertAttributes;
  issuedTo: CertAttributes;
  serialHex: string;
  notBefore: string;
  notAfter: string;
  expired: boolean;
  pem: string;
}

interface ParsedSignature {
  index: number;
  subFilter: string;
  integrityValid: boolean;
  signatureValid: boolean;
  chainIntact: boolean;
  anyExpired: boolean;
  meta: {
    name?: string;
    reason?: string;
    location?: string;
    contactInfo?: string;
  };
  certs: ParsedCert[];
  error?: string;
}

function bytesToLatin1(bytes: Uint8Array, start = 0, end = bytes.length): string {
  let out = "";
  const chunkSize = 8192;
  for (let i = start; i < end; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(end, i + chunkSize));
    out += String.fromCharCode(...slice);
  }
  return out;
}

function hexToLatin1(hex: string): string {
  const clean = hex.replace(/[^0-9a-f]/gi, "");
  let out = "";
  for (let i = 0; i + 1 < clean.length; i += 2) {
    out += String.fromCharCode(parseInt(clean.slice(i, i + 2), 16));
  }
  return out;
}

function mapAttributes(attrs: forge.pki.CertificateField[]): CertAttributes {
  const out: Record<string, string> = {};
  for (const attr of attrs) {
    const key = attr.name || attr.shortName;
    if (key && typeof attr.value === "string") {
      out[key] = attr.value;
    }
  }
  return out as CertAttributes;
}

function sortCertChain(certs: forge.pki.Certificate[]): forge.pki.Certificate[] {
  if (certs.length <= 1) return certs;
  const remaining = [...certs];
  const rootIdx = remaining.findIndex(
    (c) => !remaining.some((other) => other !== c && other.issued(c)),
  );
  const ordered = rootIdx >= 0 ? remaining.splice(rootIdx, 1) : [remaining.shift()!];
  while (remaining.length) {
    const childIdx = remaining.findIndex((c) => c !== ordered[0] && ordered[0].issued(c));
    if (childIdx === -1) {
      ordered.push(...remaining);
      break;
    }
    ordered.unshift(remaining.splice(childIdx, 1)[0]);
  }
  return ordered;
}

function extractMetaField(text: string, key: string): string | undefined {
  const re = new RegExp(`/${key}\\s*\\(([^)]*)\\)`, "g");
  const matches = [...text.matchAll(re)];
  const val = matches.length ? matches[matches.length - 1][1]?.trim() : undefined;
  return val || undefined;
}

function inspectPdfSignatures(buffer: ArrayBuffer): {
  signatures: ParsedSignature[];
  warning?: string;
} {
  const bytes = new Uint8Array(buffer);
  const raw = bytesToLatin1(bytes);

  const subFilterMatch = raw.match(/\/SubFilter\s*\/([A-Za-z0-9._-]+)/);
  const subFilter = subFilterMatch?.[1] ?? "";
  if (!subFilter) {
    return { signatures: [], warning: "No digital signature (/SubFilter) was found in this PDF." };
  }

  const byteRangeMatches = [
    ...raw.matchAll(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g),
  ];
  if (!byteRangeMatches.length) {
    return { signatures: [], warning: "Found signature dictionary without a valid /ByteRange." };
  }

  const signatures: ParsedSignature[] = byteRangeMatches.map((m, idx) => {
    const b0 = Number(m[1]);
    const b1 = Number(m[2]);
    const b2 = Number(m[3]);
    const b3 = Number(m[4]);
    const rangeEnd = Math.min(bytes.length, b2 + b3);

    const signedPart1 = bytesToLatin1(bytes, b0, Math.min(bytes.length, b0 + b1));
    const signedPart2 = bytesToLatin1(bytes, b2, rangeEnd);
    const signedData = signedPart1 + signedPart2;

    const hexStart = Math.min(bytes.length, b0 + b1 + 1);
    const hexEnd = Math.max(hexStart, b2 - 1);
    const sigHex = bytesToLatin1(bytes, hexStart, hexEnd);
    const derBytes = hexToLatin1(sigHex);

    const meta = {
      name: extractMetaField(signedData, "Name"),
      reason: extractMetaField(signedData, "Reason"),
      location: extractMetaField(signedData, "Location"),
      contactInfo: extractMetaField(signedData, "ContactInfo"),
    };

    try {
      // @types/node-forge omits the runtime options object needed to ignore trailing zero-padding in PDF /Contents.
      const asn1 = forge.asn1.fromDer(derBytes, { parseAllBytes: false } as unknown as boolean);
      const msg = forge.pkcs7.messageFromAsn1(asn1) as forge.pkcs7.PkcsSignedData & {
        rawCapture?: {
          signature?: string;
          authenticatedAttributes?: forge.asn1.Asn1[];
          digestAlgorithm?: string;
        };
      };

      const certs = sortCertChain(msg.certificates ?? []);
      const clientCert = certs[0];
      const rawCapture = msg.rawCapture;

      let signatureValid = false;
      let integrityValid = false;

      if (clientCert && rawCapture?.digestAlgorithm && rawCapture.authenticatedAttributes && rawCapture.signature) {
        const oid = forge.asn1.derToOid(rawCapture.digestAlgorithm);
        const algName = (forge.pki.oids[oid] || "sha256").toLowerCase() as keyof typeof forge.md;
        const mdFactory = forge.md[algName] as typeof forge.md.sha256 | undefined;

        if (mdFactory) {
          const attrsSet = forge.asn1.create(
            forge.asn1.Class.UNIVERSAL,
            forge.asn1.Type.SET,
            true,
            rawCapture.authenticatedAttributes,
          );
          const attrDigest = mdFactory.create().update(forge.asn1.toDer(attrsSet).data).digest().getBytes();
          const pubKey = clientCert.publicKey as forge.pki.rsa.PublicKey;
          if (typeof pubKey.verify === "function") {
            try {
              signatureValid = pubKey.verify(attrDigest, rawCapture.signature);
            } catch {
              signatureValid = false;
            }
          }

          const msgDigestOid = forge.pki.oids.messageDigest;
          const digestAttr = rawCapture.authenticatedAttributes.find((attr) => {
            const val = attr.value as forge.asn1.Asn1[] | undefined;
            return val?.[0]?.value && forge.asn1.derToOid(val[0].value as string) === msgDigestOid;
          });
          const embeddedDigest = (digestAttr?.value as forge.asn1.Asn1[] | undefined)?.[1]
            ?.value?.[0] as forge.asn1.Asn1 | undefined;
          const expectedDigest = typeof embeddedDigest?.value === "string" ? embeddedDigest.value : null;
          if (expectedDigest) {
            const actualDigest = mdFactory.create().update(signedData).digest().getBytes();
            integrityValid = actualDigest === expectedDigest;
          }
        }
      }

      const now = Date.now();
      const parsedCerts: ParsedCert[] = certs.map((cert, cIdx) => {
        const notBeforeMs = cert.validity.notBefore.getTime();
        const notAfterMs = cert.validity.notAfter.getTime();
        return {
          isClient: cIdx === 0,
          issuedBy: mapAttributes(cert.issuer.attributes),
          issuedTo: mapAttributes(cert.subject.attributes),
          serialHex: cert.serialNumber,
          notBefore: cert.validity.notBefore.toLocaleString(),
          notAfter: cert.validity.notAfter.toLocaleString(),
          expired: now < notBeforeMs || now > notAfterMs,
          pem: forge.pki.certificateToPem(cert),
        };
      });

      const chainIntact =
        certs.length > 0 &&
        certs.slice(0, -1).every((cert, cIdx) => certs[cIdx + 1]?.issued(cert));

      return {
        index: idx + 1,
        subFilter,
        integrityValid,
        signatureValid,
        chainIntact,
        anyExpired: parsedCerts.some((c) => c.expired),
        meta,
        certs: parsedCerts,
      };
    } catch (err) {
      return {
        index: idx + 1,
        subFilter,
        integrityValid: false,
        signatureValid: false,
        chainIntact: false,
        anyExpired: false,
        meta,
        certs: [],
        error: err instanceof Error ? err.message : "Could not parse PKCS#7 signature payload.",
      };
    }
  });

  return { signatures };
}

export default function PdfSignatureCheckerTool({ initial }: { initial?: { files?: File[] } }) {
  const [file, setFile] = useState<File | null>(null);
  const [signatures, setSignatures] = useState<ParsedSignature[]>([]);
  const [warning, setWarning] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const inspectFile = async (next: File) => {
    setFile(next);
    setBusy(true);
    setWarning(null);
    try {
      const buf = await next.arrayBuffer();
      const res = inspectPdfSignatures(buf);
      setSignatures(res.signatures);
      setWarning(res.warning ?? null);
    } catch (err) {
      setSignatures([]);
      setWarning(err instanceof Error ? err.message : "Failed to inspect PDF.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const f = initial?.files?.[0];
    if (f) void inspectFile(f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useIncomingFiles((files) => {
    if (files[0]) void inspectFile(files[0]);
  });

  useToolStatus(
    busy
      ? { text: "Inspecting PDF signatures…", tone: "busy" }
      : warning
        ? { text: warning, tone: "error" }
        : file
          ? `${signatures.length} signature${signatures.length === 1 ? "" : "s"} found in ${file.name}`
          : "Drop a signed PDF to inspect its certificates",
  );

  return (
    <ToolPage>
      {!file ? (
        <FileDropZone
          accept=".pdf,application/pdf"
          icon={FileCheck}
          title="Drop a signed PDF here"
          hint="Inspects PKCS#7 digital signatures, document integrity, and X.509 certificate chains on-device"
          onFiles={(files) => files[0] && void inspectFile(files[0])}
        />
      ) : (
        <>
          <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <div className="truncate font-bold">{file.name}</div>
              <div className="font-mono text-xs text-muted">{formatBytes(file.size)}</div>
            </div>
            <Button
              size="sm"
              onClick={() => {
                setFile(null);
                setSignatures([]);
                setWarning(null);
              }}
            >
              Inspect another PDF
            </Button>
          </div>

          {warning && (
            <Notice tone="warning" title="No signatures parsed">
              {warning}
            </Notice>
          )}

          {signatures.map((sig) => (
            <section key={sig.index} className="card flex flex-col gap-4 p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="label mr-auto">Signature #{sig.index}</h2>
                <Badge tone="default">{sig.subFilter}</Badge>
                <Badge tone={sig.integrityValid ? "success" : "danger"}>
                  {sig.integrityValid ? "Digest intact" : "Digest mismatch"}
                </Badge>
                <Badge tone={sig.signatureValid ? "success" : "danger"}>
                  {sig.signatureValid ? "Signature valid" : "Signature unverified"}
                </Badge>
                <Badge tone={sig.anyExpired ? "warning" : "success"}>
                  {sig.anyExpired ? "Certificate expired" : "Within validity period"}
                </Badge>
              </div>

              {sig.error && (
                <Notice tone="error" title="Signature parse error">
                  {sig.error}
                </Notice>
              )}

              {(sig.meta.name || sig.meta.reason || sig.meta.location || sig.meta.contactInfo) && (
                <dl className="rounded-md border border-border bg-field px-3 py-2">
                  {sig.meta.name && <KeyValue k="Signer Name" v={sig.meta.name} />}
                  {sig.meta.reason && <KeyValue k="Reason" v={sig.meta.reason} />}
                  {sig.meta.location && <KeyValue k="Location" v={sig.meta.location} />}
                  {sig.meta.contactInfo && <KeyValue k="Contact" v={sig.meta.contactInfo} />}
                </dl>
              )}

              <div className="flex items-center gap-2 text-xs text-secondary">
                {sig.integrityValid && sig.signatureValid ? (
                  <CheckCircle2 className="size-4 shrink-0 text-success" />
                ) : sig.error ? (
                  <XCircle className="size-4 shrink-0 text-danger" />
                ) : (
                  <ShieldAlert className="size-4 shrink-0 text-warning" />
                )}
                <span>
                  Privacy-first cryptographic integrity &amp; signer verification runs in your browser; trust-store root CA verification against OS/enterprise roots is not queried externally.
                </span>
              </div>

              <div className="flex flex-col gap-3">
                {sig.certs.map((cert, cIdx) => (
                  <div key={cIdx} className="rounded-lg border border-border bg-field p-4">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold uppercase">
                        Certificate {cIdx + 1} {cert.isClient ? "(Signer)" : "(Chain)"}
                      </span>
                      <div className="flex items-center gap-2">
                        <Badge tone={cert.expired ? "danger" : "success"}>
                          {cert.expired ? "Expired" : "Valid dates"}
                        </Badge>
                        <CopyButton size="xs" text={cert.pem} label="Copy PEM" />
                      </div>
                    </div>
                    <dl>
                      <KeyValue k="Issued To (CN)" v={cert.issuedTo.commonName ?? "—"} />
                      {cert.issuedTo.organizationName && <KeyValue k="Subject Org" v={cert.issuedTo.organizationName} />}
                      <KeyValue k="Issued By (CN)" v={cert.issuedBy.commonName ?? "—"} />
                      {cert.issuedBy.organizationName && <KeyValue k="Issuer Org" v={cert.issuedBy.organizationName} />}
                      <KeyValue k="Valid From" v={cert.notBefore} mono />
                      <KeyValue k="Valid Until" v={cert.notAfter} mono />
                      <KeyValue k="Serial" v={cert.serialHex} mono />
                    </dl>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </>
      )}
    </ToolPage>
  );
}

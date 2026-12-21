"use client";

import { useMemo, useState } from "react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Field, Input } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { presetString } from "@/lib/design/helpers";

function parseIpv4Int(raw: string): number | null {
  const m = raw.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const octets = m.slice(1).map(Number);
  if (octets.some((v, idx) => v > 255 || (m[idx + 1].length > 1 && m[idx + 1].startsWith("0")))) return null;
  return ((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0;
}

const intToIpv4 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");
const maskFromPrefix = (prefix: number) => (prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0);

function analyzeCidr(raw: string) {
  const [ipPart, maskPart] = raw.trim().split(/[\s/]+/);
  const ip = parseIpv4Int(ipPart ?? "");
  if (ip === null) throw new Error("Enter an IPv4 address like 192.168.1.10/24.");
  let prefix = 32;
  if (maskPart !== undefined) {
    if (/^\d{1,2}$/.test(maskPart) && Number(maskPart) <= 32) {
      prefix = Number(maskPart);
    } else {
      const m = parseIpv4Int(maskPart);
      const inv = m === null ? null : ~m >>> 0;
      const bits = inv !== null && (inv & (inv + 1)) === 0 ? 32 - Math.log2(inv + 1) : null;
      if (bits === null) throw new Error("The prefix must be 0–32 or a contiguous mask like 255.255.255.0.");
      prefix = bits;
    }
  }
  const mask = maskFromPrefix(prefix);
  const net = (ip & mask) >>> 0;
  const bcast = (net | (~mask >>> 0)) >>> 0;
  const total = 2 ** (32 - prefix);
  const tiny = prefix >= 31;
  const o1 = ip >>> 24;
  const o2 = (ip >>> 16) & 255;
  const o3 = (ip >>> 8) & 255;

  const type =
    o1 === 10 || (o1 === 172 && o2 >= 16 && o2 < 32) || (o1 === 192 && o2 === 168)
      ? "Private (RFC 1918)"
      : o1 === 127
        ? "Loopback"
        : o1 === 169 && o2 === 254
          ? "Link-local"
          : o1 === 100 && o2 >= 64 && o2 < 128
            ? "Carrier-grade NAT (RFC 6598)"
            : o1 >= 224 && o1 < 240
              ? "Multicast"
              : o1 >= 240
                ? ip === 0xffffffff
                  ? "Broadcast"
                  : "Reserved"
                : o1 === 0
                  ? "This network"
                  : (o1 === 192 && o2 === 0 && o3 === 2) ||
                      (o1 === 198 && o2 === 51 && o3 === 100) ||
                      (o1 === 203 && o2 === 0 && o3 === 113)
                    ? "Documentation (TEST-NET)"
                    : "Public";

  return {
    address: intToIpv4(ip),
    prefix,
    network: intToIpv4(net),
    broadcast: intToIpv4(bcast),
    mask: intToIpv4(mask),
    wildcard: intToIpv4(~mask >>> 0),
    first: intToIpv4(tiny ? net : net + 1),
    last: intToIpv4(tiny ? bcast : bcast - 1),
    total,
    usable: prefix === 32 ? 1 : prefix === 31 ? 2 : total - 2,
    type,
    className: o1 < 128 ? "A" : o1 < 192 ? "B" : o1 < 224 ? "C" : o1 < 240 ? "D (multicast)" : "E (reserved)",
    binary: [ip >>> 24, (ip >>> 16) & 255, (ip >>> 8) & 255, ip & 255]
      .map((v) => v.toString(2).padStart(8, "0"))
      .join("."),
  };
}

function formatIpv6(val: bigint, compress = true): string {
  const groups = Array.from({ length: 8 }, (_, idx) => Number((val >> BigInt((7 - idx) * 16)) & 65535n).toString(16));
  if (!compress) return groups.map((g) => g.padStart(4, "0")).join(":");
  let bestStart = -1;
  let bestLen = 0;
  for (let i = 0; i < 8; ) {
    if (groups[i] !== "0") {
      i++;
      continue;
    }
    let j = i;
    while (j < 8 && groups[j] === "0") j++;
    if (j - i > bestLen && j - i >= 2) {
      bestStart = i;
      bestLen = j - i;
    }
    i = j;
  }
  return bestStart < 0
    ? groups.join(":")
    : `${groups.slice(0, bestStart).join(":")}::${groups.slice(bestStart + bestLen).join(":")}`;
}

function parseIpv6BigInt(raw: string): bigint | null {
  let addr = raw.trim().replace(/^\[|\]$/g, "").split("%")[0];
  const v4Tail = addr.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4Tail) {
    const v4 = parseIpv4Int(v4Tail[1]);
    if (v4 === null) return null;
    addr = `${addr.slice(0, -v4Tail[1].length)}${(v4 >>> 16).toString(16)}:${(v4 & 65535).toString(16)}`;
  }
  const halves = addr.split("::");
  if (halves.length > 2) return null;
  const splitParts = (s: string) => (s ? s.split(":") : []);
  const left = splitParts(halves[0]);
  const right = halves.length === 2 ? splitParts(halves[1]) : [];
  const missing = 8 - left.length - right.length;
  if ((halves.length === 1 && missing !== 0) || missing < +(halves.length === 2)) return null;
  const full = [...left, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...right];
  if (full.length !== 8 || full.some((g) => !/^[0-9a-f]{1,4}$/i.test(g))) return null;
  return full.reduce((acc, grp) => (acc << 16n) | BigInt(parseInt(grp, 16)), 0n);
}

function RowsList({ rows }: { rows: Array<[string, string, string?]> }) {
  return (
    <dl className="grid grid-cols-1 divide-y divide-border">
      {rows.map(([label, val, copyVal]) => (
        <div key={label} className="flex items-center gap-3 py-1.5">
          <dt className="w-40 shrink-0 text-sm text-secondary">{label}</dt>
          <dd className="min-w-0 flex-1 font-mono text-sm font-semibold break-all">{val}</dd>
          {copyVal !== undefined && <CopyButton text={copyVal} iconOnly label={`Copy ${label}`} size="xs" />}
        </div>
      ))}
    </dl>
  );
}

function tryEval<T>(fn: () => T): { value: T | null; error: string | null } {
  try {
    return { value: fn(), error: null };
  } catch (err) {
    return { value: null, error: (err as Error).message };
  }
}

export default function NetworkToolsTool({ preset }: { preset?: Record<string, unknown> }) {
  const [mode, setMode] = useState<"subnet" | "split" | "range" | "ipv6" | "convert">(
    presetString(preset, "mode", ["subnet", "split", "range", "ipv6", "convert"] as const) ?? "subnet",
  );
  const [cidr, setCidr] = useState("192.168.1.10/24");
  const [splitPrefix, setSplitPrefix] = useState(26);
  const [startIp, setStartIp] = useState("10.0.0.5");
  const [endIp, setEndIp] = useState("10.0.0.40");
  const [ipv6Input, setIpv6Input] = useState("2001:db8:85a3::8a2e:370:7334/64");
  const [convertInput, setConvertInput] = useState("8.8.8.8");

  const subnet = useMemo(() => tryEval(() => analyzeCidr(cidr)), [cidr]);
  const splitList = useMemo(
    () =>
      tryEval(() => {
        const info = analyzeCidr(cidr);
        const target = Math.max(splitPrefix, subnet.value?.prefix ?? 0);
        if (target < info.prefix || target > 32) throw new Error(`Choose a prefix between /${info.prefix} and /32.`);
        const count = 2 ** (target - info.prefix);
        const step = 2 ** (32 - target);
        const base = parseIpv4Int(info.network)!;
        return Array.from({ length: Math.min(count, 256) }, (_, idx) => `${intToIpv4(base + idx * step)}/${target}`);
      }),
    [cidr, splitPrefix, subnet.value?.prefix],
  );

  const rangeCidrs = useMemo(
    () =>
      tryEval(() => {
        let lo = parseIpv4Int(startIp);
        const hi = parseIpv4Int(endIp);
        if (lo === null || hi === null) throw new Error("Enter two IPv4 addresses.");
        if (lo > hi) throw new Error("The start address must come before the end.");
        const blocks: string[] = [];
        while (lo <= hi) {
          let pref = 32;
          while (pref > 0) {
            const mask = maskFromPrefix(pref - 1);
            const size = 2 ** (32 - (pref - 1));
            if (((lo & mask) >>> 0) !== lo || lo + size - 1 > hi) break;
            pref--;
          }
          blocks.push(`${intToIpv4(lo)}/${pref}`);
          lo += 2 ** (32 - pref);
          if (lo > 0xffffffff) break;
        }
        return blocks;
      }),
    [startIp, endIp],
  );

  const ipv6Info = useMemo(
    () =>
      tryEval(() => {
        const [addrRaw, prefRaw] = ipv6Input.trim().split("/");
        const val = parseIpv6BigInt(addrRaw);
        if (val === null) throw new Error("Enter an IPv6 address like 2001:db8::1/64.");
        const prefix = prefRaw === undefined ? 128 : Number(prefRaw);
        if (!Number.isInteger(prefix) || prefix < 0 || prefix > 128) throw new Error("The prefix must be 0–128.");
        const hostBits = BigInt(128 - prefix);
        const net = val & (((1n << 128n) - 1n) ^ ((1n << hostBits) - 1n));
        const last = net | ((1n << hostBits) - 1n);
        const top16 = Number(val >> 112n);
        const rev = formatIpv6(val, false).replace(/:/g, "").split("").reverse().join(".");
        const type =
          val === 0n
            ? "Unspecified"
            : val === 1n
              ? "Loopback"
              : val >> 32n === 65535n
                ? "IPv4-mapped"
                : (top16 & 65472) === 65152
                  ? "Link-local"
                  : (top16 & 65024) === 64512
                    ? "Unique local (private)"
                    : (top16 & 65280) === 65280
                      ? "Multicast"
                      : top16 === 8193 && Number((val >> 96n) & 65535n) === 3512
                        ? "Documentation"
                        : (top16 & 57344) === 8192
                          ? "Global unicast"
                          : "Reserved";
        return {
          address: formatIpv6(val),
          expanded: formatIpv6(val, false),
          network: `${formatIpv6(net)}/${prefix}`,
          first: formatIpv6(net),
          last: formatIpv6(last),
          total: hostBits > 60n ? `2^${hostBits}` : (1n << hostBits).toLocaleString(),
          type,
          reverse: `${rev}.ip6.arpa`,
        };
      }),
    [ipv6Input],
  );

  const convInfo = useMemo(
    () =>
      tryEval(() => {
        const trimmed = convertInput.trim();
        let normalized = parseIpv4Int(trimmed) !== null ? trimmed : null;
        if (!normalized) {
          const num = /^0x[0-9a-f]{1,8}$/i.test(trimmed)
            ? parseInt(trimmed, 16)
            : /^\d{1,10}$/.test(trimmed)
              ? Number(trimmed)
              : NaN;
          if (Number.isFinite(num) && num >= 0 && num <= 0xffffffff) normalized = intToIpv4(num);
        }
        const ip = parseIpv4Int(normalized ?? convertInput);
        if (ip === null) throw new Error("Enter an IPv4 address like 8.8.8.8.");
        const dotted = intToIpv4(ip);
        return {
          dotted,
          decimal: String(ip),
          hex: `0x${ip.toString(16).padStart(8, "0").toUpperCase()}`,
          binary: ip
            .toString(2)
            .padStart(32, "0")
            .replace(/(.{8})(?!$)/g, "$1."),
          mapped: `::ffff:${dotted}`,
          reverse: `${dotted.split(".").reverse().join(".")}.in-addr.arpa`,
        };
      }),
    [convertInput],
  );

  const activeError =
    mode === "subnet" || mode === "split"
      ? subnet.error
      : mode === "range"
        ? rangeCidrs.error
        : mode === "ipv6"
          ? ipv6Info.error
          : convInfo.error;

  useToolStatus(
    activeError
      ? { text: activeError, tone: "error" }
      : mode === "subnet" && subnet.value
        ? `${subnet.value.network}/${subnet.value.prefix} · ${subnet.value.usable.toLocaleString()} usable hosts`
        : "",
  );

  return (
    <ToolPage>
      <SegmentedControl
        label="Tool"
        value={mode}
        onChange={setMode}
        className="flex-wrap"
        options={[
          { value: "subnet", label: "Subnet" },
          { value: "split", label: "Split" },
          { value: "range", label: "Range → CIDR" },
          { value: "ipv6", label: "IPv6" },
          { value: "convert", label: "Convert IP" },
        ]}
      />
      {(mode === "subnet" || mode === "split") && (
        <Field label="IPv4 address with prefix or mask" hint="e.g. 10.0.0.0/8, 172.16.5.4 255.255.240.0">
          {(id) => <Input id={id} value={cidr} onChange={(e) => setCidr(e.target.value)} className="font-mono text-base" />}
        </Field>
      )}
      {activeError && <p className="text-sm font-semibold text-danger">{activeError}</p>}
      {mode === "subnet" && subnet.value && (
        <section className="card p-4">
          <RowsList
            rows={[
              ["Network", `${subnet.value.network}/${subnet.value.prefix}`, `${subnet.value.network}/${subnet.value.prefix}`],
              ["Netmask", subnet.value.mask, subnet.value.mask],
              ["Wildcard", subnet.value.wildcard, subnet.value.wildcard],
              ["Broadcast", subnet.value.broadcast, subnet.value.broadcast],
              ["Usable range", `${subnet.value.first}: ${subnet.value.last}`, `${subnet.value.first}-${subnet.value.last}`],
              ["Usable hosts", subnet.value.usable.toLocaleString()],
              ["Total addresses", subnet.value.total.toLocaleString()],
              ["Type", subnet.value.type],
              ["Class", subnet.value.className],
              ["Binary", subnet.value.binary],
            ]}
          />
        </section>
      )}
      {mode === "split" && subnet.value && splitList.value && (
        <section className="card flex flex-col gap-3 p-4">
          <Slider
            label="New prefix"
            min={subnet.value.prefix}
            max={32}
            value={Math.max(splitPrefix, subnet.value.prefix)}
            onChange={setSplitPrefix}
            format={(v) => `/${v} · ${2 ** (v - subnet.value!.prefix)} subnets`}
          />
          <div className="flex items-center justify-between">
            <span className="label">Subnets{splitList.value.length >= 256 ? " (first 256)" : ""}</span>
            <CopyButton text={splitList.value.join("\n")} />
          </div>
          <ol className="grid grid-cols-2 gap-1 font-mono text-sm sm:grid-cols-3">
            {splitList.value.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ol>
        </section>
      )}
      {mode === "range" && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="First address">
              {(id) => <Input id={id} value={startIp} onChange={(e) => setStartIp(e.target.value)} className="font-mono" />}
            </Field>
            <Field label="Last address">
              {(id) => <Input id={id} value={endIp} onChange={(e) => setEndIp(e.target.value)} className="font-mono" />}
            </Field>
          </div>
          {rangeCidrs.value && (
            <section className="card flex flex-col gap-2 p-4">
              <div className="flex items-center justify-between">
                <span className="label">
                  {rangeCidrs.value.length} CIDR block{rangeCidrs.value.length === 1 ? "" : "s"}
                </span>
                <CopyButton text={rangeCidrs.value.join("\n")} />
              </div>
              <ul className="font-mono text-sm">
                {rangeCidrs.value.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      {mode === "ipv6" && (
        <>
          <Field label="IPv6 address (optionally /prefix)">
            {(id) => (
              <Input id={id} value={ipv6Input} onChange={(e) => setIpv6Input(e.target.value)} className="font-mono" />
            )}
          </Field>
          {ipv6Info.value && (
            <section className="card p-4">
              <RowsList
                rows={[
                  ["Compressed", ipv6Info.value.address, ipv6Info.value.address],
                  ["Expanded", ipv6Info.value.expanded, ipv6Info.value.expanded],
                  ["Network", ipv6Info.value.network, ipv6Info.value.network],
                  ["First", ipv6Info.value.first],
                  ["Last", ipv6Info.value.last],
                  ["Addresses", ipv6Info.value.total],
                  ["Type", ipv6Info.value.type],
                  ["Reverse DNS", ipv6Info.value.reverse, ipv6Info.value.reverse],
                ]}
              />
            </section>
          )}
        </>
      )}
      {mode === "convert" && (
        <>
          <Field label="IPv4 address, decimal or hex" hint="8.8.8.8 · 134744072 · 0x08080808">
            {(id) => (
              <Input
                id={id}
                value={convertInput}
                onChange={(e) => setConvertInput(e.target.value)}
                className="font-mono"
              />
            )}
          </Field>
          {convInfo.value && (
            <section className="card p-4">
              <RowsList
                rows={Object.entries({
                  "Dotted decimal": convInfo.value.dotted,
                  Integer: convInfo.value.decimal,
                  Hex: convInfo.value.hex,
                  Binary: convInfo.value.binary,
                  "IPv4-mapped IPv6": convInfo.value.mapped,
                  "Reverse DNS": convInfo.value.reverse,
                }).map(([label, val]) => [label, val, val])}
              />
            </section>
          )}
        </>
      )}
      <p className="text-xs text-secondary">
        Pure arithmetic in your browser, no lookups, no DNS, no network requests.
      </p>
    </ToolPage>
  );
}

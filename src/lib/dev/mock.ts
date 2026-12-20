const FIRST_NAMES = "Ada Alan Grace Linus Margaret Ken Barbara Dennis Radia Tim Katherine Guido Frances Donald Hedy Bjarne Sophie John Mary Lin Wei Priya Arjun Fatima Omar Yuki Hiro Elena Mateo Lucia Noah Emma Liam Olivia Amara Kofi Zara Ivan Nadia".split(" ");
const LAST_NAMES = "Lovelace Turing Hopper Torvalds Hamilton Thompson Liskov Ritchie Perlman Berners Johnson Rossum Allen Knuth Lamarr Stroustrup Wilson Smith Garcia Chen Wang Patel Sharma Khan Ali Tanaka Sato Ivanova Rossi Silva Martin Müller Novak Okafor Mensah Haddad Kowalski Nguyen Kim".split(" ");
const CO_PREFIX = "Acme Globex Initech Umbrella Stark Wayne Soylent Hooli Vandelay Wonka Cyberdyne Tyrell Aperture Monarch Oscorp Pied".split(" ");
const CO_SUFFIX = "Labs Systems Industries Works Group Analytics Dynamics Studio Logistics Partners Robotics Foods".split(" ");
const JOB_TITLES = "Software Engineer|Product Designer|Data Analyst|Engineering Manager|Account Executive|Support Specialist|Marketing Lead|DevOps Engineer|QA Engineer|Researcher|Technical Writer|CTO".split("|");
const CITIES = "Springfield|Riverside|Fairview|Franklin|Greenville|Bristol|Clinton|Madison|Georgetown|Salem|Ashland|Oakland|Milton|Newport|Kingston".split("|");
const COUNTRIES = "United States|Canada|United Kingdom|Germany|France|India|Japan|Brazil|Australia|Netherlands|Spain|Kenya|Mexico|Sweden|Singapore".split("|");
const STREETS = "Main|Oak|Pine|Maple|Cedar|Elm|Lake|Hill|Park|River|Sunset|Mill".split("|");
const LOREM_WORDS = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim minim veniam quis nostrud exercitation ullamco laboris nisi aliquip commodo consequat".split(" ");
const STATUSES = ["active", "pending", "inactive", "archived"];

const csvCell = (val: unknown) => {
  if (val == null) return "";
  const s = typeof val === "object" ? JSON.stringify(val) : String(val);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const FIELD_KINDS = [
  { value: "id", label: "Sequential ID" },
  { value: "uuid", label: "UUID" },
  { value: "firstName", label: "First name" },
  { value: "lastName", label: "Last name" },
  { value: "fullName", label: "Full name" },
  { value: "email", label: "Email (example.com)" },
  { value: "username", label: "Username" },
  { value: "phone", label: "Phone (555)" },
  { value: "company", label: "Company" },
  { value: "jobTitle", label: "Job title" },
  { value: "street", label: "Street address" },
  { value: "city", label: "City" },
  { value: "country", label: "Country" },
  { value: "zip", label: "Postal code" },
  { value: "lat", label: "Latitude" },
  { value: "lng", label: "Longitude" },
  { value: "integer", label: "Integer (range)" },
  { value: "decimal", label: "Decimal (range)" },
  { value: "price", label: "Price" },
  { value: "boolean", label: "Boolean" },
  { value: "date", label: "Date" },
  { value: "datetime", label: "ISO date-time" },
  { value: "timestamp", label: "Unix timestamp" },
  { value: "word", label: "Word" },
  { value: "sentence", label: "Sentence" },
  { value: "paragraph", label: "Paragraph" },
  { value: "color", label: "Hex color" },
  { value: "url", label: "URL (example.com)" },
  { value: "ipv4", label: "IPv4 (documentation range)" },
  { value: "status", label: "Status" },
  { value: "enum", label: "One of…" },
  { value: "constant", label: "Constant" },
] as const;

export type MockFieldKind = (typeof FIELD_KINDS)[number]["value"];

export interface MockFieldSpec {
  id: string;
  name: string;
  kind: MockFieldKind;
  min?: number;
  max?: number;
  nullRate?: number;
  options?: string;
}

export function generateRows(fields: MockFieldSpec[], count: number, seed: number): Array<Record<string, unknown>> {
  let state = seed >>> 0 || 1;
  const rand = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  const randRange = (min: number, max: number) => Math.floor(min + rand() * (max - min + 1));
  const hex = (len: number) => Array.from({ length: len }, () => Math.floor(16 * rand()).toString(16)).join("");
  const sentence = () => {
    const words = Array.from({ length: randRange(6, 14) }, () => pick(LOREM_WORDS)).join(" ");
    return words[0].toUpperCase() + words.slice(1) + ".";
  };

  const rows: Array<Record<string, unknown>> = [];
  const baseMs = Date.UTC(2025, 0, 1);

  for (let i = 0; i < count; i++) {
    const first = pick(FIRST_NAMES);
    const last = pick(LAST_NAMES);
    const row: Record<string, unknown> = {};

    for (const f of fields) {
      if (!f.name) continue;
      if (f.nullRate && rand() < f.nullRate) {
        row[f.name] = null;
        continue;
      }
      const lo = f.min ?? 0;
      const hi = f.max ?? 100;
      let val: unknown;
      switch (f.kind) {
        case "id":
          val = i + (f.min ?? 1);
          break;
        case "uuid":
          val = `${hex(8)}-${hex(4)}-4${hex(3)}-${"89ab"[randRange(0, 3)]}${hex(3)}-${hex(12)}`;
          break;
        case "firstName":
          val = first;
          break;
        case "lastName":
          val = last;
          break;
        case "fullName":
          val = `${first} ${last}`;
          break;
        case "email":
          val = `${first}.${last}${randRange(1, 99)}`.toLowerCase().normalize("NFKD").replace(/[^a-z0-9.]/g, "") + "@example.com";
          break;
        case "username":
          val = `${first.toLowerCase()}_${last.toLowerCase().slice(0, 4)}${randRange(1, 999)}`.normalize("NFKD").replace(/[^a-z0-9_]/g, "");
          break;
        case "phone":
          val = `+1-555-${String(randRange(100, 999))}-${String(randRange(1000, 9999))}`;
          break;
        case "company":
          val = `${pick(CO_PREFIX)} ${pick(CO_SUFFIX)}`;
          break;
        case "jobTitle":
          val = pick(JOB_TITLES);
          break;
        case "street":
          val = `${randRange(1, 9999)} ${pick(STREETS)} St`;
          break;
        case "city":
          val = pick(CITIES);
          break;
        case "country":
          val = pick(COUNTRIES);
          break;
        case "zip":
          val = String(randRange(10000, 99999));
          break;
        case "lat":
          val = +(180 * rand() - 90).toFixed(6);
          break;
        case "lng":
          val = +(360 * rand() - 180).toFixed(6);
          break;
        case "integer":
          val = randRange(lo, hi);
          break;
        case "decimal":
          val = +(lo + rand() * (hi - lo)).toFixed(2);
          break;
        case "price":
          val = +(Math.max(lo, 1) + rand() * (Math.max(hi, 2) - Math.max(lo, 1))).toFixed(2);
          break;
        case "boolean":
          val = rand() < 0.5;
          break;
        case "date":
          val = new Date(baseMs - 864e5 * randRange(0, 1095)).toISOString().slice(0, 10);
          break;
        case "datetime":
          val = new Date(baseMs - Math.floor(3 * rand() * 31536e6)).toISOString();
          break;
        case "timestamp":
          val = Math.floor((baseMs - 3 * rand() * 31536e6) / 1000);
          break;
        case "word":
          val = pick(LOREM_WORDS);
          break;
        case "sentence":
          val = sentence();
          break;
        case "paragraph":
          val = Array.from({ length: randRange(3, 5) }, sentence).join(" ");
          break;
        case "color":
          val = `#${hex(6)}`;
          break;
        case "url":
          val = `https://example.com/${pick(LOREM_WORDS)}/${randRange(1, 9999)}`;
          break;
        case "ipv4":
          val = `${pick(["192.0.2", "198.51.100", "203.0.113"])}.${randRange(1, 254)}`;
          break;
        case "status":
          val = pick(STATUSES);
          break;
        case "enum":
          val = pick(
            (f.options ?? "a,b,c")
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          );
          break;
        case "constant":
          val = f.options ?? "";
          break;
      }
      row[f.name] = val;
    }
    rows.push(row);
  }
  return rows;
}

export function rowsToCsv(rows: Array<Record<string, unknown>>, cols: string[]): string {
  return [cols.map(csvCell).join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\n");
}

export function rowsToTs(rows: Array<Record<string, unknown>>, fields: MockFieldSpec[], typeName = "Row"): string {
  const props = fields
    .filter((f) => f.name)
    .map((f) => {
      const key = /^[A-Za-z_$][\w$]*$/.test(f.name) ? f.name : JSON.stringify(f.name);
      const tsType = ["id", "integer", "decimal", "price", "lat", "lng", "timestamp"].includes(f.kind)
        ? "number"
        : f.kind === "boolean"
          ? "boolean"
          : "string";
      return `  ${key}: ${tsType}${f.nullRate ? " | null" : ""};`;
    })
    .join("\n");
  return `export interface ${typeName} {\n${props}\n}\n\nexport const data: ${typeName}[] = ${JSON.stringify(rows, null, 2)};\n`;
}

export type ExifData = Record<string, string | number> & { latitude?: number; longitude?: number };

type Ifd = Map<number, { type: number; count: number; value: number[] | string }>;

const TYPE_SIZE: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

function parseIfd(view: DataView, offset: number, little: boolean, base = 0): Ifd {
  const out: Ifd = new Map();
  if (offset + 2 > view.byteLength) return out;
  const count = view.getUint16(offset, little);
  for (let i = 0; i < count; i++) {
    const entry = offset + 2 + i * 12;
    if (entry + 12 > view.byteLength) break;
    const tag = view.getUint16(entry, little);
    const type = view.getUint16(entry + 2, little);
    const length = view.getUint32(entry + 4, little);
    const size = (TYPE_SIZE[type] ?? 1) * length;
    let dataOffset = entry + 8;
    if (size > 4) dataOffset = base + view.getUint32(entry + 8, little);
    if (dataOffset + size > view.byteLength) continue;
    if (type === 2) {
      let text = "";
      for (let j = 0; j < length; j++) {
        const code = view.getUint8(dataOffset + j);
        if (code === 0) break;
        text += String.fromCharCode(code);
      }
      out.set(tag, { type, count: length, value: text.trim() });
    } else {
      const values: number[] = [];
      for (let j = 0; j < length; j++) {
        const at = dataOffset + j * (TYPE_SIZE[type] ?? 1);
        if (type === 1 || type === 7) values.push(view.getUint8(at));
        else if (type === 3) values.push(view.getUint16(at, little));
        else if (type === 4) values.push(view.getUint32(at, little));
        else if (type === 5) values.push(view.getUint32(at, little) / (view.getUint32(at + 4, little) || 1));
        else if (type === 9) values.push(view.getInt32(at, little));
        else if (type === 10) values.push(view.getInt32(at, little) / (view.getInt32(at + 4, little) || 1));
      }
      out.set(tag, { type, count: length, value: values });
    }
  }
  return out;
}

const text = (ifd: Ifd, tag: number) => {
  const value = ifd.get(tag)?.value;
  return typeof value === "string" ? value : undefined;
};

const number = (ifd: Ifd, tag: number) => {
  const value = ifd.get(tag)?.value;
  return Array.isArray(value) ? value[0] : undefined;
};

const dms = (values: number[]) => (values?.[0] ?? 0) + (values?.[1] ?? 0) / 60 + (values?.[2] ?? 0) / 3600;

export function readExif(buffer: ArrayBuffer): ExifData {
  const view = new DataView(buffer);
  let tiff = -1;
  if (view.byteLength > 4 && view.getUint16(0) === 0xffd8) {
    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset);
      const length = view.getUint16(offset + 2);
      if (marker === 0xffe1 && view.getUint32(offset + 4) === 0x45786966) {
        tiff = offset + 10;
        break;
      }
      if ((marker & 0xff00) !== 0xff00) break;
      offset += 2 + length;
    }
  } else if (view.byteLength > 8 && (view.getUint16(0) === 0x4949 || view.getUint16(0) === 0x4d4d)) {
    tiff = 0;
  }
  const out: ExifData = {};
  if (tiff < 0) return out;
  const little = view.getUint16(tiff) === 0x4949;
  if (view.getUint16(tiff + 2, little) !== 42) return out;
  const ifd0Offset = view.getUint32(tiff + 4, little);
  const ifd0 = parseIfd(view, tiff + ifd0Offset, little, tiff);
  const exifOffset = number(ifd0, 0x8769);
  const gpsOffset = number(ifd0, 0x8825);
  const exif = exifOffset ? parseIfd(view, tiff + exifOffset, little, tiff) : new Map<number, { type: number; count: number; value: number[] | string }>();
  const gps = gpsOffset ? parseIfd(view, tiff + gpsOffset, little, tiff) : new Map<number, { type: number; count: number; value: number[] | string }>();

  const entries: [string, string | undefined][] = [
    ["Make", text(ifd0, 0x010f)],
    ["Model", text(ifd0, 0x0110)],
    ["Orientation", number(ifd0, 0x0112)?.toString()],
    ["Software", text(ifd0, 0x0131)],
    ["DateTime", text(ifd0, 0x0132)],
    ["LensModel", text(exif, 0xa434)],
    ["DateTimeOriginal", text(exif, 0x9003)],
    ["ISO", number(exif, 0x8827)?.toString()],
  ];
  const exposure = number(exif, 0x829a);
  if (exposure) entries.push(["ExposureTime", exposure < 1 ? `1/${Math.round(1 / exposure)} s` : `${exposure} s`]);
  const aperture = number(exif, 0x829d);
  if (aperture) entries.push(["FNumber", `ƒ/${aperture}`]);
  const focal = number(exif, 0x920a);
  if (focal) entries.push(["FocalLength", `${focal} mm`]);
  for (const [key, value] of entries) if (value) out[key] = value;

  const lat = gps.get(2)?.value;
  const lon = gps.get(4)?.value;
  if (Array.isArray(lat) && Array.isArray(lon)) {
    const latitude = dms(lat) * (text(gps, 1) === "S" ? -1 : 1);
    const longitude = dms(lon) * (text(gps, 3) === "W" ? -1 : 1);
    if (Number.isFinite(latitude) && Number.isFinite(longitude) && (latitude || longitude)) {
      out.latitude = latitude;
      out.longitude = longitude;
    }
  }
  return out;
}

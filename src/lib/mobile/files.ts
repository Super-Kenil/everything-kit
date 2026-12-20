import { One } from "one";
import { bytesToBase64 } from "../utilities/base64";

export type PickedFileInfo = {
  uri: string;
  name: string;
  mimeType?: string;
  size?: number;
  width?: number;
  height?: number;
};

export function formatByteSize(bytes?: number): string {
  if (bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let u = 0;
  while (value >= 1024 && u < units.length - 1) {
    value /= 1024;
    u++;
  }
  return `${value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2)} ${units[u]}`;
}

export async function pickSingleDocument(type?: string | string[]): Promise<PickedFileInfo | null> {
  const res = await One.DocumentPicker.getDocument({ type: type ?? "*/*", multiple: false });
  if (res.canceled || !res.assets.length) return null;
  const a = res.assets[0];
  return { uri: a.uri, name: a.name || "file", mimeType: a.mimeType ?? undefined, size: a.size ?? undefined };
}

export async function pickMultipleDocuments(type?: string | string[]): Promise<PickedFileInfo[]> {
  const res = await One.DocumentPicker.getDocument({ type: type ?? "*/*", multiple: true });
  if (res.canceled || !res.assets.length) return [];
  return res.assets.map((a) => ({ uri: a.uri, name: a.name || "file", mimeType: a.mimeType ?? undefined, size: a.size ?? undefined }));
}

export async function pickImages(multiple = false): Promise<PickedFileInfo[]> {
  const res = await One.ImagePicker.launchLibrary({
    mediaTypes: "images",
    selectionLimit: multiple ? 20 : 1,
    quality: 1,
  });
  if (res.canceled || !res.assets.length) return [];
  return res.assets.map((a, idx) => ({
    uri: a.uri,
    name: a.fileName || `image-${idx + 1}.jpg`,
    mimeType: a.mimeType ?? "image/jpeg",
    size: a.fileSize ?? undefined,
    width: a.width,
    height: a.height,
  }));
}

export async function pickVideos(multiple = false): Promise<PickedFileInfo[]> {
  const res = await One.ImagePicker.launchLibrary({
    mediaTypes: "videos",
    selectionLimit: multiple ? 10 : 1,
  });
  if (res.canceled || !res.assets.length) return [];
  return res.assets.map((a, idx) => ({
    uri: a.uri,
    name: a.fileName || `video-${idx + 1}.mp4`,
    mimeType: a.mimeType ?? "video/mp4",
    size: a.fileSize ?? undefined,
    width: a.width,
    height: a.height,
  }));
}

export async function captureCameraPhoto(): Promise<PickedFileInfo | null> {
  const perm = await One.ImagePicker.requestCameraPermissions();
  if (perm.status !== "granted" && !perm.granted) {
    throw new Error("Camera permission denied");
  }
  const res = await One.ImagePicker.launchCamera({ quality: 1 });
  if (res.canceled || !res.assets.length) return null;
  const a = res.assets[0];
  return {
    uri: a.uri,
    name: a.fileName || `photo-${Date.now()}.jpg`,
    mimeType: a.mimeType ?? "image/jpeg",
    size: a.fileSize ?? undefined,
    width: a.width,
    height: a.height,
  };
}

export async function readPickedFileBytes(uri: string): Promise<Uint8Array> {
  try {
    const file = new One.FileSystem.File(uri);
    return await file.bytes();
  } catch {
    const resp = await fetch(uri);
    const ab = await resp.arrayBuffer();
    return new Uint8Array(ab);
  }
}

export async function readPickedFileText(uri: string): Promise<string> {
  try {
    const file = new One.FileSystem.File(uri);
    return await file.text();
  } catch {
    const bytes = await readPickedFileBytes(uri);
    return new TextDecoder().decode(bytes);
  }
}

export async function writeTempTextFile(filename: string, text: string): Promise<string> {
  const dirs = One.FileSystem.getDirectories();
  const base = dirs.cache || dirs.temporary || dirs.documents;
  const safeName = `${Date.now()}-${filename.replace(/[^\w.-]+/g, "_")}`;
  const outUri = One.FileSystem.Paths.join(base, safeName);
  await One.FileSystem.writeFile(outUri, text, "utf8");
  return outUri;
}

export async function writeTempBinaryFile(filename: string, bytes: Uint8Array): Promise<string> {
  const dirs = One.FileSystem.getDirectories();
  const base = dirs.cache || dirs.temporary || dirs.documents;
  const safeName = `${Date.now()}-${filename.replace(/[^\w.-]+/g, "_")}`;
  const outUri = One.FileSystem.Paths.join(base, safeName);
  await One.FileSystem.writeFile(outUri, bytesToBase64(bytes), "base64");
  return outUri;
}

export async function writeTempBase64File(filename: string, base64: string): Promise<string> {
  const clean = base64.replace(/^data:[^;]+;base64,/, "");
  const dirs = One.FileSystem.getDirectories();
  const base = dirs.cache || dirs.temporary || dirs.documents;
  const safeName = `${Date.now()}-${filename.replace(/[^\w.-]+/g, "_")}`;
  const outUri = One.FileSystem.Paths.join(base, safeName);
  await One.FileSystem.writeFile(outUri, clean, "base64");
  return outUri;
}

export async function shareFileUri(uri: string): Promise<void> {
  await One.Share.share([{ type: "file", value: uri }]);
}

export async function shareTextValue(text: string): Promise<void> {
  await One.Share.share([{ type: "text", value: text }]);
}

export async function saveImageToGallery(uri: string): Promise<string> {
  const status = await One.PhotoLibrary.requestAddPermission();
  if (status !== "authorized" && status !== "limited") {
    throw new Error("Photo library permission denied");
  }
  return await One.PhotoLibrary.saveImage(uri);
}

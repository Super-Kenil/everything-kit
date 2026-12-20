import { getStore } from "./idb";
import { Observable } from "./observable";

export interface SavedProject<T = unknown> {
  id: string;
  toolId: string;
  name: string;
  createdAt?: number;
  updatedAt: number;
  thumbnail?: Blob;
  doc: T;
  source?: Blob;
  assets?: Record<string, Blob>;
}

export interface ProjectSummary {
  id: string;
  toolId: string;
  name: string;
  createdAt?: number;
  updatedAt: number;
  thumbnail?: Blob;
  assetBytes: number;
}

export const projectSummaries = new Observable<ProjectSummary[]>([]);
let loaded = false;

const summarize = (p: SavedProject): ProjectSummary => ({
  id: p.id,
  toolId: p.toolId,
  name: p.name,
  createdAt: p.createdAt,
  updatedAt: p.updatedAt,
  thumbnail: p.thumbnail,
  assetBytes: Object.values(p.assets ?? {}).reduce((sum, b) => sum + (b?.size ?? 0), 0),
});

const isValidProject = (x: unknown): x is SavedProject =>
  Boolean(x && typeof (x as SavedProject).id === "string" && typeof (x as SavedProject).toolId === "string" && typeof (x as SavedProject).updatedAt === "number");

class ProjectError extends Error {}

export async function listProjects(): Promise<ProjectSummary[]> {
  try {
    const all = (await (await getStore()).getAll("projects"))
      .filter(isValidProject)
      .map(summarize)
      .sort((a, b) => b.updatedAt - a.updatedAt);
    projectSummaries.set(all);
  } catch {
    projectSummaries.set([]);
  }
  loaded = true;
  return projectSummaries.get();
}

export function ensureProjectsLoaded() {
  if (!loaded) void listProjects();
}

export async function loadProject<T = unknown>(id: string): Promise<SavedProject<T>> {
  const record = await (await getStore()).get("projects", id);
  if (!record) throw new ProjectError("This project no longer exists in local storage.");
  if (!isValidProject(record)) throw new ProjectError("This project's saved data is damaged and cannot be opened.");
  return record as SavedProject<T>;
}

export async function saveProject<T = unknown>(project: Omit<SavedProject<T>, "updatedAt"> & { updatedAt?: number }): Promise<SavedProject<T>> {
  const now = Date.now();
  const next: SavedProject<T> = { ...project, createdAt: project.createdAt ?? now, updatedAt: now };
  await (await getStore()).put("projects", next.id, next);
  const rest = projectSummaries.get().filter((p) => p.id !== next.id);
  projectSummaries.set([summarize(next), ...rest]);
  return next;
}

export async function deleteProject(id: string) {
  await (await getStore()).delete("projects", id);
  projectSummaries.set(projectSummaries.get().filter((p) => p.id !== id));
}

export function newProjectId(): string {
  return crypto.randomUUID();
}

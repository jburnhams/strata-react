// The client of strata-python's `browse.add_browser`: a folder on the server that can be listed,
// viewed, played and added to, never changed. The shapes are its API's.

/** What a file is, by its name. */
export type FileKind = "folder" | "image" | "video" | "audio" | "pdf" | "office" | "text" | "archive" | "other";

/** A file or folder in a listing; `modified` is seconds since 1970. */
export type FileEntry = { name: string; path: string; kind: FileKind; size: number | null; modified: number };
/** A folder's entries, folders first. */
export type FileListing = { path: string; entries: FileEntry[] };
/** How a video or sound file can be played converted. */
export type FileStream = {
  /** The multivariant playlist, relative to the API's base. */
  url: string;
  duration: number;
  width: number;
  height: number;
  video: string | null;
  audio: string | null;
  hdr: boolean;
  bit_rate: number | null;
  qualities: string[];
  /** Most browsers play the file as it is. */
  direct: boolean;
};
/** What is known about one file, to show it. */
export type FileDetails = FileEntry & {
  mime: string;
  stream: FileStream | null;
  subtitles: { label: string; path: string }[];
  problem: string;
};
/** The files inside a zip or tar; `total` counts those not listed too. */
export type ArchiveContents = { members: { name: string; size: number }[]; total: number };

/** The URLs and writes of a folder served by `browse.add_browser`. */
export type FilesApi = {
  /** The URL prefix the routes are under, such as `/api/files`. */
  base: string;
  listing: (path: string) => string;
  info: (path: string) => string;
  contents: (path: string) => string;
  raw: (path: string) => string;
  download: (path: string) => string;
  thumb: (path: string, px: number) => string;
  image: (path: string) => string;
  pdf: (path: string) => string;
  subtitles: (path: string) => string;
  /** Adds a file under `folder`; the server keeps an existing name and numbers the new one. Answers the name used. */
  upload: (
    folder: string,
    file: File,
    options?: { onProgress?: (sent: number) => void; signal?: AbortSignal },
  ) => Promise<string>;
  createFolder: (path: string) => Promise<void>;
};

const segments = (path: string) => path.split("/").map(encodeURIComponent).join("/");
export const joinPath = (folder: string, name: string) => (folder ? `${folder}/${name}` : name);

const reason = (status: number, body: string) => {
  try {
    const parsed = JSON.parse(body) as { detail?: unknown; error?: unknown };
    const said = parsed.detail ?? parsed.error;
    if (typeof said === "string") return said;
  } catch {
    // not JSON: the status says enough
  }
  return `The server answered ${status}.`;
};

/** The URLs and writes of a folder served at `base`. */
export function filesApi(base: string): FilesApi {
  const query = (route: string, path: string) => `${base}${route}?path=${encodeURIComponent(path)}`;
  return {
    base,
    listing: (path) => query("", path),
    info: (path) => query("/info", path),
    contents: (path) => query("/contents", path),
    raw: (path) => `${base}/raw/${segments(path)}`,
    download: (path) => `${base}/raw/${segments(path)}?download=true`,
    thumb: (path, px) => `${base}/thumb/${segments(path)}?px=${px}`,
    image: (path) => `${base}/image/${segments(path)}`,
    pdf: (path) => `${base}/pdf/${segments(path)}`,
    subtitles: (path) => `${base}/subtitles/${segments(path)}`,
    // XMLHttpRequest, because `fetch` cannot say how much of a body has been sent.
    upload: (folder, file, { onProgress, signal } = {}) =>
      new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", `${base}/raw/${segments(joinPath(folder, file.name))}`);
        xhr.setRequestHeader("X-Upload", "1");
        xhr.upload.onprogress = (e) => onProgress?.(e.loaded);
        xhr.onload = () => {
          if (xhr.status === 201) resolve((JSON.parse(xhr.responseText) as { name: string }).name);
          else reject(new Error(reason(xhr.status, xhr.responseText)));
        };
        xhr.onerror = () => reject(new Error("The connection dropped before the file was sent."));
        xhr.onabort = () => reject(new Error("The upload was stopped."));
        signal?.addEventListener("abort", () => xhr.abort(), { once: true });
        xhr.send(file);
      }),
    createFolder: async (path) => {
      const answer = await fetch(query("/folder", path), { method: "POST", headers: { "X-Upload": "1" } });
      if (!answer.ok) throw new Error(reason(answer.status, await answer.text()));
    },
  };
}

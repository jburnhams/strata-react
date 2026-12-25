import * as React from "react";
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Download,
  File,
  FileText,
  Film,
  Folder,
  FolderPlus,
  Image,
  Music,
  Upload,
} from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useFileIntake } from "../lib/file-intake";
import { filesApi, joinPath, type FileEntry, type FileKind, type FileListing, type FilesApi } from "../lib/files";
import { format } from "../lib/format";
import type { IconComponent } from "../lib/icon";
import { useSearchParam } from "../lib/search-param";
import { fetchJson, useLoad } from "../query";
import { Breadcrumb } from "./app-shell";
import { Button, IconButton } from "./button";
import { DataTable, TableSkeleton } from "./data-table";
import { DataView, EmptyState } from "./data-view";
import { FileButton, FileDropOverlay, FileOutcomes } from "./file-intake";
import { FileViewer } from "./file-viewer";
import { Field, Input } from "./field";
import { TextLink } from "./link";
import type { SourceAttacher } from "./media-player";
import { Meter } from "./meter";
import { Thumbnail } from "./thumbnail";
import { ToggleGroup } from "./toggle";

// A folder on the server in the browser (strata-python `browse.add_browser`): walk it, open files,
// download them, add more. There is no rename and no delete: the server has no route for either.
// The open folder and file are in the URL (`?folder=`, `?file=`), so back, reload and a shared link work.

const ICONS: Record<FileKind, IconComponent> = {
  folder: Folder,
  image: Image,
  video: Film,
  audio: Music,
  pdf: FileText,
  office: FileText,
  text: FileText,
  archive: Archive,
  other: File,
};
/** Tiles drawn before "Show more": a folder of thousands of photos asks for this many thumbnails at a time. */
const PAGE = 120;

function useHref() {
  const [params] = useSearchParams();
  return (folder: string, file?: string) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of [
      ["folder", folder],
      ["file", file ?? ""],
    ] as const) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    return `?${next}`;
  };
}

function Name({ entry, to }: { entry: FileEntry; to: string }) {
  const Icon = ICONS[entry.kind];
  return (
    <Link to={to} className="flex min-w-0 items-center gap-2 hover:underline">
      <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <span className="truncate">{entry.name}</span>
    </Link>
  );
}

function Table({ entries, api, folder }: { entries: FileEntry[]; api: FilesApi; folder: string }) {
  const href = useHref();
  return (
    <DataTable
      caption={folder || "Files"}
      rows={entries}
      rowKey={(e) => e.path}
      maxHeight={640}
      sortParam="sort"
      columns={[
        {
          key: "name",
          header: "Name",
          truncate: true,
          cell: (e) => <Name entry={e} to={e.kind === "folder" ? href(e.path) : href(folder, e.path)} />,
          sort: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }),
        },
        {
          key: "size",
          header: "Size",
          numeric: true,
          cell: (e) => (e.size === null ? "" : format.bytes(e.size)),
          sort: (a, b) => (a.size ?? -1) - (b.size ?? -1),
        },
        {
          key: "modified",
          header: "Changed",
          hideBelow: "sm",
          cell: (e) => format.date(e.modified * 1000),
          sort: (a, b) => a.modified - b.modified,
        },
        {
          key: "download",
          header: "Download",
          cell: (e) =>
            e.kind === "folder" ? null : (
              <a
                href={api.download(e.path)}
                download
                aria-label={`Download ${e.name}`}
                className="inline-flex p-1 text-muted-foreground hover:text-foreground"
              >
                <Download aria-hidden className="size-4" />
              </a>
            ),
        },
      ]}
    />
  );
}

function Grid({ entries, api, folder }: { entries: FileEntry[]; api: FilesApi; folder: string }) {
  const href = useHref();
  const [shown, setShown] = React.useState(PAGE);
  return (
    <div className="grid gap-3">
      <ul aria-label={folder || "Files"} className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3">
        {entries.slice(0, shown).map((e) => {
          const Icon = ICONS[e.kind];
          const picture = (e.kind === "image" && !/\.svg$/i.test(e.name)) || e.kind === "video";
          return (
            <li key={e.path} className="min-w-0">
              <Link
                to={e.kind === "folder" ? href(e.path) : href(folder, e.path)}
                className="grid gap-1 rounded-control"
              >
                <Thumbnail
                  src={picture ? api.thumb(e.path, 320) : null}
                  alt=""
                  fallback={
                    <span className="grid size-full place-items-center">
                      <Icon aria-hidden className="size-8 text-muted-foreground" />
                    </span>
                  }
                />
                <span className="truncate type-body-sm" title={e.name}>
                  {e.name}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {entries.length > shown && (
        <Button className="justify-self-start" onPress={() => setShown(shown + PAGE)}>
          Show more ({format.integer(entries.length - shown)} left)
        </Button>
      )}
    </div>
  );
}

function NewFolder({ api, folder, onDone }: { api: FilesApi; folder: string; onDone: () => void }) {
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [problem, setProblem] = React.useState<string>();
  if (!open)
    return (
      <Button onPress={() => setOpen(true)}>
        <FolderPlus aria-hidden />
        New folder
      </Button>
    );
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        api.createFolder(joinPath(folder, name.trim())).then(
          () => {
            setOpen(false);
            setName("");
            setProblem(undefined);
            onDone();
          },
          (error: Error) => setProblem(error.message),
        );
      }}
    >
      <Field label="Folder name" error={problem}>
        <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
      </Field>
      <Button type="submit">Add</Button>
      <Button variant="ghost" onPress={() => setOpen(false)}>
        Cancel
      </Button>
    </form>
  );
}

function Uploads({ api, folder, onDone }: { api: FilesApi; folder: string; onDone: () => void }) {
  const [sent, setSent] = React.useState<Record<string, { done: number; size: number }>>({});
  // the folder a file was dropped on, so moving elsewhere while it uploads (or retrying) does not move it
  const folders = React.useRef(new WeakMap<globalThis.File, string>());
  const current = React.useRef(folder);
  current.current = folder;
  const intake = useFileIntake({
    accept: ["*"],
    acceptLabel: "files",
    process: async (file, { signal }) => {
      const to = folders.current.get(file) ?? current.current;
      folders.current.set(file, to);
      const key = joinPath(to, file.name);
      try {
        await api.upload(to, file, {
          signal,
          onProgress: (done) => setSent((s) => ({ ...s, [key]: { done, size: file.size } })),
        });
        onDone();
      } finally {
        setSent((s) => {
          const { [key]: _, ...rest } = s;
          return rest;
        });
      }
    },
  });
  return (
    <>
      <FileButton accept={["*/*"]} multiple icon={Upload} onFiles={intake.add}>
        Upload
      </FileButton>
      <FileDropOverlay acceptLabel="files" onFiles={intake.add} />
      {Object.entries(sent).map(([key, { done, size }]) => (
        <div key={key} className="basis-full">
          <Meter
            label={key}
            value={done}
            max={size || 1}
            valueText={`${format.bytes(done)} of ${format.bytes(size)}`}
          />
        </div>
      ))}
      <FileOutcomes intake={intake} className="basis-full" />
    </>
  );
}

function Around({ entries, folder, file }: { entries: FileEntry[]; folder: string; file: string }) {
  const href = useHref();
  const [, setParams] = useSearchParams();
  const files = entries.filter((e) => e.kind !== "folder");
  const at = files.findIndex((e) => e.path === file);
  const go = (e: FileEntry | undefined) =>
    e && setParams(new URLSearchParams(href(folder, e.path).slice(1)), { replace: true });
  return (
    <span className="flex items-center gap-1">
      <IconButton icon={ChevronLeft} label="Previous file" disabled={at <= 0} onPress={() => go(files[at - 1])} />
      <IconButton
        icon={ChevronRight}
        label="Next file"
        disabled={at < 0 || at >= files.length - 1}
        onPress={() => go(files[at + 1])}
      />
    </span>
  );
}

/** The folder served at `api` (strata-python `browse.add_browser`): browse, view, play, download and upload. Needs a React Router context. `attach` is `attachHls` from `strata-react/hls`, for video the browser cannot play or a slow link. */
export function FileBrowser({
  api,
  attach,
  rootLabel = "Files",
}: {
  api: FilesApi | string;
  attach?: SourceAttacher;
  rootLabel?: string;
}) {
  const files = React.useMemo(() => (typeof api === "string" ? filesApi(api) : api), [api]);
  const [params] = useSearchParams();
  const folder = params.get("folder") ?? "";
  const file = params.get("file") ?? "";
  const href = useHref();
  const [view, setView] = useSearchParam<"list" | "grid">("view", { default: "list" });
  const queries = useQueryClient();
  const queryKey = ["strata-files", files.listing(folder)];
  const state = useLoad({ queryKey, queryFn: () => fetchJson<FileListing>(files.listing(folder)) });
  const reload = () => void queries.invalidateQueries({ queryKey: ["strata-files"] });
  const parts = folder ? folder.split("/") : [];
  const crumbs = [
    { label: rootLabel, to: href("") },
    ...parts.map((label, i) => ({ label, to: href(parts.slice(0, i + 1).join("/")) })),
    ...(file ? [{ label: file.split("/").at(-1)! }] : []),
  ];
  return (
    <div className="grid min-w-0 gap-4">
      {crumbs.length > 1 && <Breadcrumb items={crumbs} />}
      {file ? (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <TextLink to={href(folder)}>Back to the folder</TextLink>
            <span className="ml-auto" />
            {state.status === "ready" && <Around entries={state.data.entries} folder={folder} file={file} />}
            <TextLink href={files.download(file)} download icon={Download}>
              Download
            </TextLink>
          </div>
          <FileViewer key={file} path={file} api={files} attach={attach} />
        </div>
      ) : null}
      {/* kept while a file is open, so an upload's progress and outcomes are not lost */}
      <div hidden={file !== ""} className="grid min-w-0 gap-4">
        <div className="flex flex-wrap items-start gap-2">
          <ToggleGroup
            label="View"
            value={view}
            onChange={(v) => setView(v === "grid" ? "grid" : "list")}
            options={[
              { value: "list", label: "List" },
              { value: "grid", label: "Grid" },
            ]}
          />
          <NewFolder api={files} folder={folder} onDone={reload} />
          <Uploads api={files} folder={folder} onDone={reload} />
        </div>
        {!file && (
          <DataView
            state={state}
            isEmpty={(l) => l.entries.length === 0}
            skeleton={<TableSkeleton rows={8} columns={3} />}
            empty={<EmptyState title="Nothing here yet">Drop files onto the page, or use Upload.</EmptyState>}
          >
            {(listing) =>
              view === "grid" ? (
                <Grid key={folder} entries={listing.entries} api={files} folder={folder} />
              ) : (
                <Table key={folder} entries={listing.entries} api={files} folder={folder} />
              )
            }
          </DataView>
        )}
      </div>
    </div>
  );
}

import * as React from "react";
import { filesApi, type ArchiveContents, type FileDetails, type FilesApi } from "../lib/files";
import { format } from "../lib/format";
import { fetchJson, useLoad } from "../query";
import { ByteView } from "./byte-view";
import { DataTable } from "./data-table";
import { DataView, Skeleton } from "./data-view";
import { JsonView } from "./json-view";
import { TextLink } from "./link";
import { MediaPlayer, type SourceAttacher } from "./media-player";
import { ToggleGroup } from "./toggle";

// One file of a `FileBrowser`, shown the way its kind can be: a picture, a player, a document, text,
// an archive's names, or the first bytes of anything else. A video or sound the browser cannot play
// (or one too big for the link) is converted by the server as it plays.

/** A file played as it is below this many bits a second; above it, converted to fit the connection. */
const DIRECT_BITS = 12_000_000;
const TEXT_BYTES = 500_000;
const DUMP_BYTES = 4096;
const WEB_IMAGES = /\.(jpe?g|png|gif|webp|avif|svg|bmp|ico)$/i;

const note = (text: React.ReactNode) => <p className="type-body-sm text-muted-foreground">{text}</p>;
const loading = <Skeleton className="h-64 w-full" />;

async function fetchStart(url: string, bytes: number) {
  const answer = await fetch(url, { headers: { Range: `bytes=0-${bytes - 1}` } });
  if (!answer.ok && answer.status !== 416) throw new Error(`The server answered ${answer.status}.`);
  // an empty file has no first byte, and says so with 416
  return answer.status === 416 ? new Uint8Array() : new Uint8Array(await answer.arrayBuffer());
}

function TextFile({ file, api }: { file: FileDetails; api: FilesApi }) {
  const state = useLoad({
    queryKey: ["strata-file", "text", api.raw(file.path), file.modified],
    queryFn: () => fetchStart(api.raw(file.path), TEXT_BYTES),
  });
  return (
    <DataView state={state} isEmpty={(b) => b.length === 0} skeleton={loading} empty={note("This file is empty.")}>
      {(bytes) => {
        const text = new TextDecoder().decode(bytes);
        const cut = (file.size ?? 0) > bytes.length;
        let json: unknown;
        if (!cut && /\.json$/i.test(file.name)) {
          try {
            json = JSON.parse(text);
          } catch {
            // shown as text
          }
        }
        return (
          <div className="grid gap-2">
            {json !== undefined ? (
              <JsonView value={json} label={file.name} />
            ) : (
              <pre
                tabIndex={0}
                aria-label={file.name}
                className="max-h-[70vh] overflow-auto rounded-surface bg-surface-sunken p-4 font-mono type-body-sm break-words whitespace-pre-wrap"
              >
                {text}
              </pre>
            )}
            {cut && note(`Showing the first ${format.bytes(bytes.length)}. Download the file for the rest.`)}
          </div>
        );
      }}
    </DataView>
  );
}

function Dump({ file, api }: { file: FileDetails; api: FilesApi }) {
  const state = useLoad({
    queryKey: ["strata-file", "bytes", api.raw(file.path), file.modified],
    queryFn: () => fetchStart(api.raw(file.path), DUMP_BYTES),
  });
  return (
    <DataView state={state} isEmpty={(b) => b.length === 0} skeleton={loading} empty={note("This file is empty.")}>
      {(bytes) => (
        <div className="grid gap-2">
          {note("There is no preview for this kind of file. These are its first bytes.")}
          <ByteView bytes={bytes} label={file.name} />
        </div>
      )}
    </DataView>
  );
}

function Archive({ file, api }: { file: FileDetails; api: FilesApi }) {
  const state = useLoad({
    queryKey: ["strata-file", "contents", api.contents(file.path), file.modified],
    queryFn: () => fetchJson<ArchiveContents>(api.contents(file.path)),
  });
  return (
    <DataView state={state} isEmpty={(c) => c.total === 0} skeleton={loading} empty={note("This archive is empty.")}>
      {(contents) => (
        <div className="grid gap-2">
          <DataTable
            caption={`Inside ${file.name}`}
            rows={contents.members}
            rowKey={(m) => m.name}
            columns={[
              {
                key: "name",
                header: "Name",
                cell: (m) => m.name,
                truncate: true,
                sort: (a, b) => a.name.localeCompare(b.name),
              },
              {
                key: "size",
                header: "Size",
                numeric: true,
                cell: (m) => format.bytes(m.size),
                sort: (a, b) => a.size - b.size,
              },
            ]}
          />
          {contents.total > contents.members.length &&
            note(`${format.count(contents.members.length, "file")} of ${format.count(contents.total, "file")} shown.`)}
        </div>
      )}
    </DataView>
  );
}

function Playable({ file, api, attach }: { file: FileDetails; api: FilesApi; attach?: SourceAttacher }) {
  const stream = file.stream!;
  const canConvert = attach !== undefined;
  const startDirect = stream.direct && (stream.bit_rate ?? 0) <= DIRECT_BITS;
  const [mode, setMode] = React.useState<"original" | "converted">(
    startDirect || !canConvert ? "original" : "converted",
  );
  const converted = mode === "converted";
  const tracks = React.useMemo(
    () =>
      file.subtitles.map((s) => ({
        src: api.subtitles(s.path),
        label: s.label,
        srclang: /^[a-z]{2,3}$/i.test(s.label) ? s.label : "en",
      })),
    [file.subtitles, api],
  );
  const size = stream.video
    ? `${stream.width} × ${stream.height} ${stream.video}${stream.hdr ? " HDR" : ""}`
    : (stream.audio ?? "");
  const rate = stream.bit_rate ? `, ${format.bytes(stream.bit_rate / 8)} a second` : "";
  return (
    <div className="grid gap-3">
      <MediaPlayer
        key={mode}
        kind={file.kind === "audio" ? "audio" : "video"}
        label={file.name}
        sources={[
          {
            src: converted ? `${api.base}/${stream.url}` : api.raw(file.path),
            title: file.name,
            duration: stream.duration,
          },
        ]}
        attach={converted ? attach : undefined}
        tracks={tracks}
        autoPlay
        stats={file.kind === "video"}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        {canConvert ? (
          <ToggleGroup
            label="How it plays"
            value={mode}
            onChange={(v) => setMode(v === "original" ? "original" : "converted")}
            options={[
              { value: "original", label: "Original file" },
              { value: "converted", label: "Fit my connection" },
            ]}
          />
        ) : (
          <span />
        )}
        {note(`${size}${rate}`)}
      </div>
    </div>
  );
}

function Body({ file, api, attach }: { file: FileDetails; api: FilesApi; attach?: SourceAttacher }) {
  switch (file.kind) {
    case "image":
      return (
        <img
          src={WEB_IMAGES.test(file.name) ? api.raw(file.path) : api.image(file.path)}
          alt={file.name}
          className="mx-auto max-h-[75vh] max-w-full rounded-surface object-contain"
        />
      );
    case "video":
    case "audio":
      return file.stream ? (
        <Playable file={file} api={api} attach={attach} />
      ) : (
        note(file.problem || "This file cannot be played.")
      );
    case "pdf":
    case "office": {
      const src = file.kind === "pdf" ? api.raw(file.path) : api.pdf(file.path);
      return (
        <div className="grid gap-2">
          <iframe src={src} title={file.name} className="h-[75vh] w-full rounded-surface border border-border" />
          <TextLink href={src} newTab>
            Open in its own tab
          </TextLink>
        </div>
      );
    }
    case "text":
      return <TextFile file={file} api={api} />;
    case "archive":
      return <Archive file={file} api={api} />;
    default:
      return <Dump file={file} api={api} />;
  }
}

/** A file served by strata-python's `browse`, shown as its kind allows. `attach` (`attachHls` from `strata-react/hls`) lets a video be converted to fit the browser and the connection. */
export function FileViewer({ path, api, attach }: { path: string; api: FilesApi | string; attach?: SourceAttacher }) {
  const files = React.useMemo(() => (typeof api === "string" ? filesApi(api) : api), [api]);
  const state = useLoad({
    queryKey: ["strata-file", "info", files.info(path)],
    queryFn: () => fetchJson<FileDetails>(files.info(path)),
  });
  return (
    <DataView state={state} isEmpty={() => false} skeleton={loading} empty={null}>
      {(file) => <Body key={file.path} file={file} api={files} attach={attach} />}
    </DataView>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { VehicleForm } from "@/lib/analysis/apply";
import type { Authority } from "@/lib/authority/types";
import { buildNoticeDocument, type NoticeDocument } from "@/lib/notice/document";
import type { OffenseId } from "@/lib/notice/offenses";
import { formatNoticeText, type Attachment, type Notice as NoticeText } from "@/lib/notice/template";
import { CopyButton } from "./CopyButton";
import { DraftEditor, harmFromLines, type DraftState } from "./DraftEditor";
import { InstallCard } from "./InstallCard";
import { Notice } from "./Notice";
import { NoticePreview } from "./NoticePreview";
import type { PhotoItem } from "./PhotoPicker";
import type { DraftRequest, Located, PlaceState, ReporterState } from "./ReportFlow";
import { ShareAttachments } from "./ShareAttachments";
import { ScreenHeader, Spinner } from "./ui";

const PORTAL_URL = "https://www.mojedatovaschranka.cz/";

function replaceBlobUrl(ref: { current: string | null }, nextUrl: string | null) {
  if (ref.current && ref.current !== nextUrl) {
    URL.revokeObjectURL(ref.current);
  }
  ref.current = nextUrl;
}

interface Props {
  photos: PhotoItem[];
  place: PlaceState;
  takenAt: Date | null;
  form: VehicleForm;
  driverPresent: boolean;
  reporterState: ReporterState;
  draft: DraftState | null;
  onDraftChange: (draft: DraftState | null) => void;
  draftRequest: DraftRequest;
  currentDraftKey: string | null;
  onWriteDraft: () => void;
  onBack: () => void;
}

type PdfState =
  | { status: "idle" }
  | { status: "ready"; key: string; file: File; url: string }
  | { status: "error"; key: string };

export function NoticeScreen(props: Props) {
  const authority = props.place.authority?.match?.authority;
  if (!authority || !props.place.location || !props.takenAt || !props.form.offense) {
    // The review screen doesn't let the user here without these; guards against stale state
    return (
      <div>
        <ScreenHeader step={3} title="Podnět" onBack={props.onBack} />
        <Notice tone="warning">Některé údaje chybí. Vraťte se prosím a doplňte je.</Notice>
      </div>
    );
  }

  return (
    <NoticeReady
      {...props}
      authority={authority}
      location={props.place.location}
      takenAt={props.takenAt}
      offense={props.form.offense}
    />
  );
}

function NoticeReady(
  props: Props & {
    authority: Authority;
    location: Located;
    takenAt: Date;
    offense: OffenseId;
  },
) {
  const { photos, place, takenAt, form, reporterState, draftRequest, authority, location, offense } = props;
  const [editing, setEditing] = useState(false);
  const [createdAt] = useState(() => new Date());
  const [pdfState, setPdfState] = useState<PdfState>({ status: "idle" });

  const activeUrlRef = useRef<string | null>(null);

  const draft = props.draft && props.draft.key === props.currentDraftKey ? props.draft : null;
  const isEditingDraft = Boolean(draft && editing);
  const draftCaptions = draft?.captions;
  const draftFacts = draft?.facts;
  const draftHarm = draft?.harm;

  const photoFiles = useMemo(() => photos.map((p) => p.file), [photos]);

  const attachments = useMemo<Attachment[]>(
    () =>
      photos.map((p) => ({
        name: p.file.name,
        takenAt: p.takenAt ?? null,
        caption: draftCaptions?.[p.id],
      })),
    [photos, draftCaptions],
  );

  const doc = useMemo<NoticeDocument>(
    () =>
      buildNoticeDocument({
        authority,
        plate: form.plate,
        vehicle: form.vehicle,
        offense,
        details: form.details,
        address: place.address,
        point: location.point,
        takenAt,
        attachments,
        driverPresent: props.driverPresent,
        draft: draftFacts?.trim() ? { facts: draftFacts.trim(), harm: harmFromLines(draftHarm ?? "") } : undefined,
        reporter: reporterState.anonymous ? null : reporterState.reporter,
        createdAt,
      }),
    [
      authority,
      form.plate,
      form.vehicle,
      offense,
      form.details,
      place.address,
      location.point,
      takenAt,
      attachments,
      props.driverPresent,
      draftFacts,
      draftHarm,
      reporterState.anonymous,
      reporterState.reporter,
      createdAt,
    ],
  );

  const notice = useMemo<NoticeText>(() => formatNoticeText(doc), [doc]);
  const docSignature = useMemo(() => JSON.stringify(doc), [doc]);

  const latestDocRef = useRef(doc);
  useEffect(() => {
    latestDocRef.current = doc;
  });

  useEffect(() => {
    return () => {
      replaceBlobUrl(activeUrlRef, null);
      setPdfState({ status: "idle" });
    };
  }, []);

  const pdfStatus = pdfState.status;
  const pdfKey = pdfState.status === "idle" ? null : pdfState.key;

  useEffect(() => {
    if (draftRequest.kind === "loading" || isEditingDraft) return;
    if (pdfStatus === "ready" && pdfKey === docSignature && activeUrlRef.current !== null) return;
    if (pdfStatus === "error" && pdfKey === docSignature) return;

    let cancelled = false;
    void import("@/lib/notice/pdf")
      .then(({ generateNoticePdf }) => generateNoticePdf(latestDocRef.current))
      .then((file) => {
        if (cancelled) return;
        const url = URL.createObjectURL(file);
        replaceBlobUrl(activeUrlRef, url);
        setPdfState({ status: "ready", key: docSignature, file, url });
      })
      .catch(() => {
        if (cancelled) return;
        replaceBlobUrl(activeUrlRef, null);
        setPdfState({ status: "error", key: docSignature });
      });

    return () => {
      cancelled = true;
    };
  }, [docSignature, draftRequest.kind, isEditingDraft, pdfStatus, pdfKey]);

  if (draftRequest.kind === "loading") {
    return (
      <div>
        <ScreenHeader step={3} title="Podnět" onBack={props.onBack} />
        <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface px-6 py-12 text-center">
          <Spinner />
          <p className="font-medium">Píšu text podnětu na míru…</p>
          <p className="text-sm text-muted">Obvykle to trvá do 20 sekund.</p>
        </div>
      </div>
    );
  }

  const activePdf = pdfState.status === "ready" && pdfState.key === docSignature ? pdfState : null;
  const pdfFailed = pdfState.status === "error" && pdfState.key === docSignature;
  const pdfEditingPaused = isEditingDraft && !activePdf;
  const pdfPreparing = !activePdf && !pdfFailed && !pdfEditingPaused;

  function retryPdf() {
    setPdfState({ status: "idle" });
  }

  return (
    <div>
      <ScreenHeader step={3} title="Podnět je připravený" onBack={props.onBack} />
      <div className="space-y-6">
        <Notice tone="info">
          Auto tam pořád stojí a překáží? Volejte městskou nebo obecní policii na <strong>156</strong>. Podnět slouží
          k potrestání přestupku, auto neodtáhne.
        </Notice>

        {draftRequest.kind === "error" && <Notice tone="warning">{draftRequest.message}</Notice>}
        {draft && draft.warnings.length > 0 && (
          <Notice tone="warning">
            {draft.warnings.map((w) => (
              <span key={w} className="block">
                {w}
              </span>
            ))}
          </Notice>
        )}

        <SendSteps
          notice={notice}
          filename={doc.filename}
          pdfUrl={activePdf?.url ?? null}
          pdfFile={activePdf?.file ?? null}
          pdfPreparing={pdfPreparing}
          pdfEditingPaused={pdfEditingPaused}
          pdfFailed={pdfFailed}
          onRetryPdf={retryPdf}
          photos={photoFiles}
          dataBoxId={authority.dataBoxId}
          attachments={attachments}
        />

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">Náhled podnětu</p>
            <div className="flex flex-wrap gap-3 text-sm">
              {draft && (
                <button
                  type="button"
                  onClick={() => setEditing((e) => !e)}
                  className="font-medium text-sign-blue underline-offset-4 hover:underline"
                >
                  {editing ? "Hotovo" : "Upravit text"}
                </button>
              )}
              {draft ? (
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    props.onDraftChange(null);
                  }}
                  className="text-muted underline-offset-4 hover:underline"
                >
                  Použít základní text
                </button>
              ) : (
                <button
                  type="button"
                  onClick={props.onWriteDraft}
                  className="font-medium text-sign-blue underline-offset-4 hover:underline"
                >
                  Napsat na míru pomocí AI
                </button>
              )}
            </div>
          </div>
          {draft && (
            <p className="mt-1 text-xs text-muted">
              Popis jednání napsala AI. Přečtěte si ho a opravte vše, co neodpovídá skutečnosti.
            </p>
          )}
          {draft && editing ? (
            <div className="mt-3 rounded-xl border border-border bg-surface p-4">
              <DraftEditor draft={draft} photos={photos} onChange={props.onDraftChange} />
            </div>
          ) : (
            <div className="mt-3">
              <NoticePreview doc={doc} />
            </div>
          )}
        </div>

        <InstallCard />
      </div>
    </div>
  );
}

function SendSteps({
  notice,
  filename,
  pdfUrl,
  pdfFile,
  pdfPreparing,
  pdfEditingPaused,
  pdfFailed,
  onRetryPdf,
  photos,
  dataBoxId,
  attachments,
}: {
  notice: NoticeText;
  filename: string;
  pdfUrl: string | null;
  pdfFile: File | null;
  pdfPreparing: boolean;
  pdfEditingPaused: boolean;
  pdfFailed: boolean;
  onRetryPdf: () => void;
  photos: File[];
  dataBoxId: string;
  attachments: Attachment[];
}) {
  return (
    <ol className="space-y-3 text-sm">
      <SendStep n={1}>
        Otevřete{" "}
        <a href={PORTAL_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-sign-blue underline">
          mojedatovaschranka.cz
        </a>{" "}
        (nebo aplikaci Datovka) a vytvořte novou zprávu.
      </SendStep>
      <SendStep n={2}>
        Adresát: <span className="font-mono font-semibold">{dataBoxId}</span>
        <div className="mt-2">
          <CopyButton text={dataBoxId} label="Kopírovat ID schránky" />
        </div>
      </SendStep>
      <SendStep n={3}>
        Věc: <span className="text-muted">{notice.subject}</span>
        <div className="mt-2">
          <CopyButton text={notice.subject} label="Kopírovat předmět" />
        </div>
      </SendStep>
      <SendStep n={4}>
        Stáhněte si hotový podnět jako PDF a přiložte ho k datové zprávě, případně zkopírujte text.
        <div className="mt-2 flex flex-wrap gap-2">
          {pdfUrl ? (
            <>
              <a
                href={pdfUrl}
                download={filename}
                className="inline-flex items-center rounded-lg bg-sign-blue px-3 py-1.5 text-sm font-medium text-white transition hover:opacity-90"
              >
                Stáhnout PDF
              </a>
              <a
                href={pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-lg border border-border bg-surface px-3 py-1.5 text-sm font-medium transition hover:border-sign-blue"
              >
                Otevřít PDF
              </a>
            </>
          ) : pdfFailed ? (
            <button
              type="button"
              onClick={onRetryPdf}
              className="rounded-lg bg-sign-blue px-3 py-1.5 text-sm font-medium text-white transition hover:opacity-90"
            >
              Zkusit vygenerovat PDF znovu
            </button>
          ) : pdfEditingPaused ? (
            <button
              type="button"
              disabled
              className="inline-flex items-center rounded-lg bg-sign-blue px-3 py-1.5 text-sm font-medium text-white opacity-50"
            >
              Dokončete úpravy textu
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="inline-flex items-center gap-2 rounded-lg bg-sign-blue px-3 py-1.5 text-sm font-medium text-white opacity-50"
            >
              <Spinner />
              Připravuji PDF…
            </button>
          )}
          <CopyButton text={notice.body} label="Kopírovat text" />
        </div>
        {pdfFailed && (
          <div className="mt-2">
            <Notice tone="warning">
              PDF se nepodařilo vygenerovat. Můžete to zkusit znovu nebo zkopírovat text podnětu.
            </Notice>
          </div>
        )}
      </SendStep>
      <SendStep n={5}>
        Přiložte fotky v původní podobě z telefonu:{" "}
        <span className="text-muted">{attachments.map((a) => a.name).join(", ")}</span>
        <ShareAttachments photos={photos} notice={pdfFile} preparing={pdfPreparing} subject={notice.subject} />
      </SendStep>
      <SendStep n={6}>Odešlete. Zprávy úřadům jsou zdarma.</SendStep>
    </ol>
  );
}

function SendStep({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 rounded-xl border border-border bg-surface p-4">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-line-yellow text-xs font-bold text-black">
        {n}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </li>
  );
}

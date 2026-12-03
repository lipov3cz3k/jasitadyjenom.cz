"use client";

import { useState } from "react";
import { canShareFiles, shareableAttachments, shareFiles } from "@/lib/pwa/share";

/** "Share" button handing the photos and pre-generated notice PDF to Datovka, e-mail or Files in one go. */
export function ShareAttachments({
  photos,
  notice,
  preparing = false,
  subject,
}: {
  photos: File[];
  notice: File | null;
  preparing?: boolean;
  subject: string;
}) {
  const [state, setState] = useState<"idle" | "sharing" | "failed">("idle");
  // Rendered only after the user has gone through the form, never on the server
  const share = typeof navigator === "undefined" ? null : shareableAttachments(photos, notice);
  const canSharePhotos = typeof navigator !== "undefined" && canShareFiles(photos);

  if (preparing && !notice) {
    if (!canSharePhotos) return null;
    return (
      <div className="mt-2 space-y-1">
        <button
          type="button"
          disabled
          className="rounded-lg bg-sign-blue px-3 py-1.5 text-sm font-medium text-white opacity-40"
        >
          Připravuji PDF…
        </button>
        <p className="text-xs text-muted">Připravujeme PDF podnětu pro sdílení s fotkami.</p>
      </div>
    );
  }

  if (!share) return null;

  async function onShare() {
    if (!share) return;
    setState("sharing");
    const result = await shareFiles(share.files, subject);
    setState(result === "failed" ? "failed" : "idle");
  }

  return (
    <div className="mt-2 space-y-1">
      <button
        type="button"
        onClick={onShare}
        disabled={state === "sharing"}
        className="rounded-lg bg-sign-blue px-3 py-1.5 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-40"
      >
        {share.withNotice ? "Sdílet fotky a PDF podnětu" : "Sdílet fotky"}
      </button>
      <p className="text-xs text-muted">
        Pošle {share.withNotice ? "fotky i PDF podnětu" : "fotky"} rovnou do Datovky, e-mailu nebo souborů, bez
        hledání v galerii.
      </p>
      {state === "failed" && (
        <p className="text-xs text-muted">Sdílení se nepodařilo. Přiložte prosím přílohy ručně.</p>
      )}
    </div>
  );
}

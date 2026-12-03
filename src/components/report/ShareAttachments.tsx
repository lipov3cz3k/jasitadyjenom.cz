"use client";

import { useState } from "react";
import { shareableAttachments, shareFiles } from "@/lib/pwa/share";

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
  const share = typeof navigator === "undefined" ? null : shareableAttachments(photos, notice, navigator, subject);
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
        {share.withNotice
          ? "Pošle fotky i PDF podnětu rovnou do Datovky, e-mailu nebo souborů, bez hledání v galerii."
          : preparing
            ? "Pošle fotky rovnou do Datovky, e-mailu nebo souborů. PDF podnětu se připravuje – za chvíli půjde sdílet spolu s fotkami."
            : "Pošle fotky rovnou do Datovky, e-mailu nebo souborů, bez hledání v galerii."}
      </p>
      {state === "failed" && (
        <p className="text-xs text-muted">Sdílení se nepodařilo. Přiložte prosím přílohy ručně.</p>
      )}
    </div>
  );
}

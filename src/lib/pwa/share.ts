// Handing the finished notice to another app (Datovka, e-mail, Files) through the system share sheet.
// A data box message is only a subject and attachments, so we share the photos plus the notice PDF.

type ShareNavigator = Pick<Navigator, "share" | "canShare">;

/** Rejects empty or parameterized MIME types that pass `canShare` in Blink but fail in Chromium's ShareService. */
function hasShareableMime(file: Pick<File, "type">): boolean {
  return Boolean(file.type) && !file.type.includes(";");
}

/** Whether this browser can share these files (Chrome on Android, Safari; not Firefox or most desktops). */
export function canShareFiles(
  files: File[],
  nav: Partial<ShareNavigator> | undefined = globalThis.navigator,
  title?: string,
): boolean {
  if (!files.length || !files.every(hasShareableMime) || typeof nav?.share !== "function" || typeof nav.canShare !== "function") {
    return false;
  }
  try {
    return nav.canShare(title ? { files, title } : { files });
  } catch {
    return false;
  }
}

/**
 * What to put in the share sheet: photos with the notice PDF, or only the photos where the browser
 * refuses the PDF (or when the PDF is not ready yet). `null` when sharing files isn't possible here at all.
 */
export function shareableAttachments(
  photos: File[],
  noticePdf: File | null,
  nav: Partial<ShareNavigator> | undefined = globalThis.navigator,
  title?: string,
): { files: File[]; withNotice: boolean } | null {
  if (noticePdf && canShareFiles([...photos, noticePdf], nav, title)) {
    return { files: [...photos, noticePdf], withNotice: true };
  }
  if (canShareFiles(photos, nav, title)) return { files: photos, withNotice: false };
  return null;
}

export type ShareResult = "shared" | "cancelled" | "failed";

export async function shareFiles(
  files: File[],
  title: string,
  nav: Pick<ShareNavigator, "share"> = globalThis.navigator,
): Promise<ShareResult> {
  try {
    await nav.share({ files, title });
    return "shared";
  } catch (e) {
    // AbortError: the user closed the share sheet (check name directly so cross-realm DOMExceptions match)
    const isAbort = typeof e === "object" && e !== null && "name" in e && e.name === "AbortError";
    return isAbort ? "cancelled" : "failed";
  }
}

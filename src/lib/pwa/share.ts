// Handing the finished notice to another app (Datovka, e-mail, Files) through the system share sheet.
// A data box message is only a subject and attachments, so we share the photos plus the notice PDF.

import { normalizePhotoFile } from "../photos/rules";

type ShareNavigator = Pick<Navigator, "share" | "canShare">;

/** Rejects empty, generic, or parameterized MIME types that pass `canShare` in Blink but fail in Chromium's ShareService. */
function hasShareableMime(file: Pick<File, "type">): boolean {
  return Boolean(file.type) && file.type !== "application/octet-stream" && !file.type.includes(";");
}

function buildShareData(files: File[], title: string): ShareData {
  return title ? { files, title } : { files };
}

/** Whether this browser can share these files with the given title (Chrome on Android, Safari; not Firefox or most desktops). */
export function canShareFiles(
  files: File[],
  title: string,
  nav: Partial<ShareNavigator> | undefined = globalThis.navigator,
): boolean {
  if (!files.length || !files.every(hasShareableMime) || typeof nav?.share !== "function" || typeof nav.canShare !== "function") {
    return false;
  }
  try {
    return nav.canShare(buildShareData(files, title));
  } catch {
    return false;
  }
}

export interface ShareableAttachments {
  files: File[];
  withPhotos: boolean;
  withNotice: boolean;
}

/**
 * What to put in the share sheet: photos with the notice PDF, only photos where the browser refuses
 * the PDF (or when the PDF is not ready yet), or only the PDF when photos cannot be shared.
 * `null` when sharing files isn't possible here at all.
 */
export function shareableAttachments(
  photos: File[],
  noticePdf: File | null,
  title: string,
  nav: Partial<ShareNavigator> | undefined = globalThis.navigator,
): ShareableAttachments | null {
  const normalizedPhotos = photos.map(normalizePhotoFile);
  const normalizedNotice = noticePdf ? normalizePhotoFile(noticePdf) : null;

  if (normalizedNotice && normalizedPhotos.length > 0 && canShareFiles([...normalizedPhotos, normalizedNotice], title, nav)) {
    return { files: [...normalizedPhotos, normalizedNotice], withPhotos: true, withNotice: true };
  }
  if (canShareFiles(normalizedPhotos, title, nav)) {
    return { files: normalizedPhotos, withPhotos: true, withNotice: false };
  }
  if (normalizedNotice && canShareFiles([normalizedNotice], title, nav)) {
    return { files: [normalizedNotice], withPhotos: false, withNotice: true };
  }
  return null;
}

export type ShareResult = "shared" | "cancelled" | "failed";

export async function shareFiles(
  files: File[],
  title: string,
  nav: Pick<ShareNavigator, "share"> = globalThis.navigator,
): Promise<ShareResult> {
  try {
    await nav.share(buildShareData(files, title));
    return "shared";
  } catch (e) {
    // AbortError: the user closed the share sheet (check name directly so cross-realm DOMExceptions match)
    const isAbort = typeof e === "object" && e !== null && "name" in e && e.name === "AbortError";
    return isAbort ? "cancelled" : "failed";
  }
}

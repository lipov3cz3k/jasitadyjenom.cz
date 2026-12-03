// Handing the finished notice to another app (Datovka, e-mail, Files) through the system share sheet.
// A data box message is only a subject and attachments, so we share the photos plus the notice PDF.

type ShareNavigator = Pick<Navigator, "share" | "canShare">;

/** Whether this browser can share these files (Chrome on Android, Safari; not Firefox or most desktops). */
export function canShareFiles(files: File[], nav: Partial<ShareNavigator> | undefined = globalThis.navigator): boolean {
  if (!files.length || typeof nav?.share !== "function" || typeof nav.canShare !== "function") return false;
  try {
    return nav.canShare({ files });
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
): { files: File[]; withNotice: boolean } | null {
  if (noticePdf && canShareFiles([...photos, noticePdf], nav)) {
    return { files: [...photos, noticePdf], withNotice: true };
  }
  if (canShareFiles(photos, nav)) return { files: photos, withNotice: false };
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
    // AbortError: the user closed the share sheet
    return e instanceof Error && e.name === "AbortError" ? "cancelled" : "failed";
  }
}

import { describe, expect, it } from "vitest";
import { canShareFiles, shareableAttachments, shareFiles } from "./share";

const photo = new File(["x"], "a.jpg", { type: "image/jpeg" });
const noticePdf = new File(["%PDF-1.4"], "podnet-2026-11-05-1AB2345.pdf", { type: "application/pdf" });

describe("canShareFiles", () => {
  const share = async () => {};

  it("needs both share and canShare", () => {
    expect(canShareFiles([photo], undefined)).toBe(false);
    expect(canShareFiles([photo], { share })).toBe(false);
    expect(canShareFiles([photo], { share, canShare: () => true })).toBe(true);
  });

  it("respects canShare and survives it throwing", () => {
    expect(canShareFiles([photo], { share, canShare: () => false })).toBe(false);
    expect(
      canShareFiles([photo], {
        share,
        canShare: () => {
          throw new TypeError("nope");
        },
      }),
    ).toBe(false);
  });

  it("is false for no files", () => {
    expect(canShareFiles([], { share, canShare: () => true })).toBe(false);
  });
});

describe("shareableAttachments", () => {
  const share = async () => {};

  it("shares photos with the PDF notice when allowed", () => {
    expect(shareableAttachments([photo], noticePdf, { share, canShare: () => true })).toEqual({
      files: [photo, noticePdf],
      withNotice: true,
    });
  });

  it("drops the PDF when the browser refuses application/pdf", () => {
    const canShare = (data?: ShareData) => !data?.files?.some((f) => f.type === "application/pdf");
    expect(shareableAttachments([photo], noticePdf, { share, canShare })).toEqual({
      files: [photo],
      withNotice: false,
    });
  });

  it("shares only photos when PDF is null", () => {
    expect(shareableAttachments([photo], null, { share, canShare: () => true })).toEqual({
      files: [photo],
      withNotice: false,
    });
    expect(shareableAttachments([], null, { share, canShare: () => true })).toBeNull();
  });

  it("is null when files can't be shared", () => {
    expect(shareableAttachments([photo], noticePdf, { share, canShare: () => false })).toBeNull();
    expect(shareableAttachments([], noticePdf, { share, canShare: () => true })?.files).toEqual([noticePdf]);
  });
});

describe("shareFiles", () => {
  it("tells a closed share sheet from a failure", async () => {
    expect(await shareFiles([photo], "t", { share: async () => {} })).toBe("shared");
    const abort = Object.assign(new Error("closed"), { name: "AbortError" });
    expect(await shareFiles([photo], "t", { share: () => Promise.reject(abort) })).toBe("cancelled");
    expect(await shareFiles([photo], "t", { share: () => Promise.reject(new Error("NotAllowed")) })).toBe("failed");
  });
});

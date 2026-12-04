import { describe, expect, it } from "vitest";
import { canShareFiles, shareableAttachments, shareFiles } from "./share";

const photo = new File(["x"], "a.jpg", { type: "image/jpeg" });
const noticePdf = new File(["%PDF-1.4"], "podnet-2026-11-05-1AB2345.pdf", { type: "application/pdf" });

describe("canShareFiles", () => {
  const share = async () => {};

  it("needs both share and canShare", () => {
    expect(canShareFiles([photo], "Předmět", undefined)).toBe(false);
    expect(canShareFiles([photo], "Předmět", { share })).toBe(false);
    expect(canShareFiles([photo], "Předmět", { share, canShare: () => true })).toBe(true);
  });

  it("respects canShare and survives it throwing", () => {
    expect(canShareFiles([photo], "Předmět", { share, canShare: () => false })).toBe(false);
    expect(
      canShareFiles([photo], "Předmět", {
        share,
        canShare: () => {
          throw new TypeError("nope");
        },
      }),
    ).toBe(false);
  });

  it("is false for no files", () => {
    expect(canShareFiles([], "Předmět", { share, canShare: () => true })).toBe(false);
  });

  it("rejects empty, octet-stream, or parameterized MIME types before calling canShare", () => {
    let called = false;
    const canShare = () => {
      called = true;
      return true;
    };
    const emptyType = new File(["x"], "a.heic", { type: "" });
    const octetStream = new File(["x"], "a.heic", { type: "application/octet-stream" });
    const parameterized = new File(["x"], "a.txt", { type: "text/plain;charset=utf-8" });
    expect(canShareFiles([emptyType], "Předmět", { share, canShare })).toBe(false);
    expect(canShareFiles([octetStream], "Předmět", { share, canShare })).toBe(false);
    expect(canShareFiles([parameterized], "Předmět", { share, canShare })).toBe(false);
    expect(called).toBe(false);
  });

  it("sends the exact ShareData matching shareFiles (including or omitting empty title)", () => {
    const seen: (ShareData | undefined)[] = [];
    const canShare = (data?: ShareData) => {
      seen.push(data);
      return true;
    };
    expect(canShareFiles([photo], "Předmět", { share, canShare })).toBe(true);
    expect(canShareFiles([photo], "", { share, canShare })).toBe(true);
    expect(seen).toEqual([{ files: [photo], title: "Předmět" }, { files: [photo] }]);
  });
});

describe("shareableAttachments", () => {
  const share = async () => {};

  it("shares photos with the PDF notice when allowed", () => {
    expect(shareableAttachments([photo], noticePdf, "Předmět", { share, canShare: () => true })).toEqual({
      files: [photo, noticePdf],
      withPhotos: true,
      withNotice: true,
    });
  });

  it("normalizes HEIC photos with empty or octet-stream MIME types before sharing", () => {
    const heicEmpty = new File(["x"], "IMG_1.HEIC", { type: "" });
    const heicOctet = new File(["x"], "IMG_2.HEIC", { type: "application/octet-stream" });
    const result = shareableAttachments([heicEmpty, heicOctet], noticePdf, "Předmět", {
      share,
      canShare: () => true,
    });
    expect(result?.withPhotos).toBe(true);
    expect(result?.withNotice).toBe(true);
    expect(result?.files.map((f) => f.type)).toEqual(["image/heic", "image/heic", "application/pdf"]);
  });

  it("strips MIME parameters from the notice PDF", () => {
    const parameterizedPdf = new File(["%PDF-1.4"], "podnet.pdf", { type: "application/pdf;charset=utf-8" });
    const result = shareableAttachments([photo], parameterizedPdf, "Předmět", { share, canShare: () => true });
    expect(result?.withPhotos).toBe(true);
    expect(result?.withNotice).toBe(true);
    expect(result?.files.map((f) => f.type)).toEqual(["image/jpeg", "application/pdf"]);
  });

  it("drops the PDF when the browser refuses application/pdf", () => {
    const canShare = (data?: ShareData) => !data?.files?.some((f) => f.type === "application/pdf");
    expect(shareableAttachments([photo], noticePdf, "Předmět", { share, canShare })).toEqual({
      files: [photo],
      withPhotos: true,
      withNotice: false,
    });
  });

  it("shares only photos when PDF is null", () => {
    expect(shareableAttachments([photo], null, "Předmět", { share, canShare: () => true })).toEqual({
      files: [photo],
      withPhotos: true,
      withNotice: false,
    });
    expect(shareableAttachments([], null, "Předmět", { share, canShare: () => true })).toBeNull();
  });

  it("falls back to PDF alone when photos cannot be shared", () => {
    const unknownPhoto = new File(["x"], "photo.unknown", { type: "application/octet-stream" });
    expect(shareableAttachments([unknownPhoto], noticePdf, "Předmět", { share, canShare: () => true })).toEqual({
      files: [noticePdf],
      withPhotos: false,
      withNotice: true,
    });

    const canShareOnlyPdf = (data?: ShareData) => data?.files?.every((f) => f.type === "application/pdf") ?? false;
    expect(shareableAttachments([photo], noticePdf, "Předmět", { share, canShare: canShareOnlyPdf })).toEqual({
      files: [noticePdf],
      withPhotos: false,
      withNotice: true,
    });
  });

  it("forwards title to canShare", () => {
    const seen: (ShareData | undefined)[] = [];
    const canShare = (data?: ShareData) => {
      seen.push(data);
      return true;
    };
    expect(shareableAttachments([photo], noticePdf, "Předmět", { share, canShare })).toEqual({
      files: [photo, noticePdf],
      withPhotos: true,
      withNotice: true,
    });
    expect(seen).toEqual([{ files: [photo, noticePdf], title: "Předmět" }]);
  });

  it("is null when neither photos nor PDF can be shared", () => {
    expect(shareableAttachments([photo], noticePdf, "Předmět", { share, canShare: () => false })).toBeNull();
    expect(shareableAttachments([], noticePdf, "Předmět", { share, canShare: () => true })).toEqual({
      files: [noticePdf],
      withPhotos: false,
      withNotice: true,
    });
  });
});

describe("shareFiles", () => {
  it("passes title when non-empty and omits it when empty", async () => {
    const seen: (ShareData | undefined)[] = [];
    const share = async (data?: ShareData) => {
      seen.push(data);
    };
    expect(await shareFiles([photo], "t", { share })).toBe("shared");
    expect(await shareFiles([photo], "", { share })).toBe("shared");
    expect(seen).toEqual([{ files: [photo], title: "t" }, { files: [photo] }]);
  });

  it("tells a closed share sheet from a failure", async () => {
    expect(await shareFiles([photo], "t", { share: async () => {} })).toBe("shared");
    const abort = Object.assign(new Error("closed"), { name: "AbortError" });
    expect(await shareFiles([photo], "t", { share: () => Promise.reject(abort) })).toBe("cancelled");
    expect(await shareFiles([photo], "t", { share: () => Promise.reject(new DOMException("closed", "AbortError")) })).toBe(
      "cancelled",
    );
    expect(await shareFiles([photo], "t", { share: () => Promise.reject(new Error("NotAllowed")) })).toBe("failed");
  });
});

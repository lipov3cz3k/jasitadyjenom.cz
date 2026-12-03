import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Authority } from "../../lib/authority/types";
import { buildNoticeDocument } from "../../lib/notice/document";
import { NoticePreview } from "./NoticePreview";

const authority: Authority = {
  name: "Městská část Praha 10",
  dataBoxId: "irnb7wg",
  ico: "00063941",
  verification: "verified",
};

describe("NoticePreview", () => {
  it("renders unified light-paper preview with all sections, clickable Mapy.com links, and no internal scroll", () => {
    const doc = buildNoticeDocument({
      authority,
      plate: "1AB 2345",
      vehicle: "Škoda Octavia",
      offense: "chodnik",
      address: "Bulharská 615/5, Praha 10",
      point: { lat: 50.0718, lon: 14.457 },
      takenAt: new Date("2026-11-05T07:30:00Z"),
      attachments: [
        { name: "IMG_1.jpg", takenAt: new Date("2026-11-05T07:30:12Z"), caption: "pohled" },
        { name: "IMG_1.jpg", takenAt: new Date("2026-11-05T07:35:00Z") },
      ],
      draft: {
        facts: "Auto stálo na chodníku.",
        harm: [{ title: "Omezení chodců", text: "Nedá se projít." }],
      },
      reporter: {
        fullName: "Jana Nováková",
        address: "Ruská 1, Praha 10",
        dataBoxId: "abc1234",
        email: "jana@example.cz",
      },
      createdAt: new Date("2026-11-05T09:00:00Z"),
    });

    const html = renderToStaticMarkup(createElement(NoticePreview, { doc }));

    expect(html).toContain("bg-white");
    expect(html).toContain("color-scheme:light");
    expect(html).toContain("whitespace-pre-line");
    expect(html).not.toContain("max-h-");
    expect(html).not.toContain("overflow-auto");
    expect(html).toContain("PŘÍJEMCE");
    expect(html).toContain("OZNAMOVATEL");
    expect(html).toContain("I. Popis skutkového děje");
    expect(html).toContain("II. Právní posouzení a materiální znak přestupku");
    expect(html).toContain("III. Důkazní návrhy");
    expect(html).toContain("IV. Žádost o vyrozumění");
    expect(html).toContain(
      'href="https://mapy.com/fnc/v1/showmap?center=14.457000,50.071800&amp;zoom=18&amp;marker=true"',
    );
    expect(html).toContain("50.071800, 14.457000 (Mapy.com)");
    expect(html).toContain("Omezení chodců: ");
    expect(html).toContain("<em");
    expect(html).toContain("IMG_1.jpg");
    expect(html).not.toContain("pravé tlačítko");
  });

  it("omits Section IV and datovka note for anonymous reports", () => {
    const doc = buildNoticeDocument({
      authority,
      plate: "1AB 2345",
      offense: "chodnik",
      address: "Bulharská 615/5, Praha 10",
      point: { lat: 50.0718, lon: 14.457 },
      takenAt: new Date("2026-11-05T07:30:00Z"),
      attachments: [{ name: "a.jpg", takenAt: null }],
      reporter: null,
      createdAt: new Date("2026-11-05T09:00:00Z"),
    });

    const html = renderToStaticMarkup(createElement(NoticePreview, { doc }));
    expect(html).toContain("Anonymní oznamovatel");
    expect(html).not.toContain("IV. Žádost o vyrozumění");
    expect(html).not.toContain("odesláno elektronicky");
  });

  it("omits RZ row and Fotodokumentace heading when plate and attachments are empty", () => {
    const doc = buildNoticeDocument({
      authority,
      plate: "  ",
      offense: "chodnik",
      address: "Bulharská 615/5, Praha 10",
      point: { lat: 50.0718, lon: 14.457 },
      takenAt: new Date("2026-11-05T07:30:00Z"),
      attachments: [],
      reporter: null,
      createdAt: new Date("2026-11-05T09:00:00Z"),
    });

    const html = renderToStaticMarkup(createElement(NoticePreview, { doc }));
    expect(html).not.toContain(">RZ:<");
    expect(html).not.toContain("Fotodokumentace");
    expect(html).toContain("Odkaz na mapový podklad:");
  });
});

import { describe, expect, it } from "vitest";
import type { Authority } from "../authority/types";
import { buildNoticeDocument, formatNoticeFilename, mapyComUrl } from "./document";
import type { NoticeInput } from "./template";

const authority: Authority = {
  name: "Městská část Praha 10",
  dataBoxId: "irnb7wg",
  ico: "00063941",
  verification: "verified",
};

const base: NoticeInput = {
  authority,
  plate: " 1ab  2345 ",
  vehicle: "Škoda Octavia, stříbrná",
  offense: "chodnik",
  details: "Pro kočárek zbýval průchod asi 50 cm.",
  address: "Bulharská 615/5, Vršovice, 10100 Praha 10",
  point: { lat: 50.0718, lon: 14.457 },
  takenAt: new Date("2026-11-05T07:30:00Z"),
  attachments: [
    { name: "IMG_0002.jpg", takenAt: new Date("2026-11-05T07:36:05Z") },
    { name: "IMG_0001.jpg", takenAt: new Date("2026-11-05T07:30:12Z") },
  ],
  reporter: {
    fullName: " Jana Nováková ",
    address: " Ruská 1, 101 00 Praha 10 ",
    dataBoxId: " abc1234 ",
    email: "   ",
  },
  createdAt: new Date("2026-11-05T09:00:00Z"),
};

describe("mapyComUrl", () => {
  it("formats lon,lat in 6 decimals for Mapy.com", () => {
    expect(mapyComUrl({ lat: 50.0718, lon: 14.457 })).toBe(
      "https://mapy.com/fnc/v1/showmap?center=14.457000,50.071800&zoom=18&marker=true",
    );
  });
});

describe("formatNoticeFilename", () => {
  it("formats podnet-YYYY-MM-DD-<RZ>.pdf in Europe/Prague timezone", () => {
    // 23:30 UTC on 2026-11-05 is 00:30 CET on 2026-11-06 in Prague
    expect(formatNoticeFilename(new Date("2026-11-05T23:30:00Z"), " 1ab 23-45 ")).toBe("podnet-2026-11-06-1AB2345.pdf");
    // 22:30 UTC on 2026-07-15 (CEST = UTC+2) is 00:30 on 2026-07-16 in Prague
    expect(formatNoticeFilename(new Date("2026-07-15T22:30:00Z"), "5A2 3456")).toBe("podnet-2026-07-16-5A23456.pdf");
  });

  it("transliterates diacritic characters in plate for filename", () => {
    expect(formatNoticeFilename(new Date("2026-11-05T10:00:00Z"), "ČA1 2345")).toBe("podnet-2026-11-05-CA12345.pdf");
    expect(formatNoticeFilename(new Date("2026-11-05T10:00:00Z"), "  ž1b 99-00 ")).toBe("podnet-2026-11-05-Z1B9900.pdf");
  });

  it("falls back to bez-RZ when plate has no alphanumeric characters", () => {
    expect(formatNoticeFilename(new Date("2026-11-05T10:00:00Z"), "  ---  ")).toBe("podnet-2026-11-05-bez-RZ.pdf");
    expect(formatNoticeFilename(new Date("2026-11-05T10:00:00Z"), "")).toBe("podnet-2026-11-05-bez-RZ.pdf");
  });
});

describe("buildNoticeDocument", () => {
  it("builds complete structured document for non-anonymous notice", () => {
    const doc = buildNoticeDocument(base);

    expect(doc.filename).toBe("podnet-2026-11-05-1AB2345.pdf");
    expect(doc.subject).toBe("Podnět k zahájení řízení o přestupku – neoprávněné stání vozidla RZ 1AB 2345");

    expect(doc.recipient).toEqual({
      label: "PŘÍJEMCE",
      name: "Městská část Praha 10",
      office: "k rukám odboru příslušného k projednávání přestupků v dopravě",
      dataBoxId: "irnb7wg",
    });

    expect(doc.reporter).toEqual({
      anonymous: false,
      label: "OZNAMOVATEL",
      fullName: "Jana Nováková",
      address: "Ruská 1, 101 00 Praha 10",
      dataBoxId: "abc1234",
      email: null,
    });

    expect(doc.titleBlock).toEqual({
      title: "PODNĚT K ZAHÁJENÍ ŘÍZENÍ O PŘESTUPKU Z MOCI ÚŘEDNÍ",
      subtitle: "podle § 42 zákona č. 500/2004 Sb., správní řád",
    });

    expect(doc.factsSection).toEqual({
      heading: "I. Popis skutkového děje",
      dateTime: "5. 11. 2026 8:30",
      timeSpan: "od 5. 11. 2026 8:30:12 do 8:36:05 (5 min)",
      address: "Bulharská 615/5, Vršovice, 10100 Praha 10",
      gpsCoords: "50.071800, 14.457000",
      gpsLabel: "50.071800, 14.457000 (Mapy.com)",
      mapUrl: "https://mapy.com/fnc/v1/showmap?center=14.457000,50.071800&zoom=18&marker=true",
      vehicle: "Škoda Octavia, stříbrná",
      plate: "1AB 2345",
      conductParagraphs: ["Vozidlo stálo na chodníku, který smějí užívat pouze chodci. Pro kočárek zbýval průchod asi 50 cm."],
    });

    expect(doc.legalSection.stoppingBanNote).toContain("zakazuje i zastavení");
    expect(doc.legalSection.operatorNote).toContain("Řidič nebyl v době pořízení fotografií u vozidla.");
    expect(doc.legalSection.operatorNote).toContain("§ 125f odst. 2 písm. a)");

    expect(doc.evidenceSection.photos.map((p) => p.name)).toEqual(["IMG_0001.jpg", "IMG_0002.jpg"]);
    expect(doc.evidenceSection.exifNote).toBe(
      "Časy pořízení pocházejí z metadat EXIF (údaj DateTimeOriginal) přiložených souborů.",
    );
    expect(doc.evidenceSection.exifNote).not.toContain("pravé tlačítko");
    expect(doc.evidenceSection.mapCoords).toBe("50.071800, 14.457000");
    expect(doc.evidenceSection.witnessStatement).toContain("svědeckou výpověď");

    expect(doc.notificationSection).not.toBeNull();
    expect(doc.notificationSection?.text).toContain("30 dnů");
    expect(doc.signature).toEqual({
      dateLine: "Dne 5. 11. 2026",
      signerName: "Jana Nováková",
      deliveryNote: "(odesláno elektronicky prostřednictvím datové schránky)",
    });
  });

  it("handles anonymous notice without Section IV, witness statement, or datovka note", () => {
    const doc = buildNoticeDocument({ ...base, reporter: null });

    expect(doc.reporter).toEqual({
      anonymous: true,
      label: "OZNAMOVATEL",
      fullName: "Anonymní oznamovatel",
      address: null,
      dataBoxId: null,
      email: null,
    });
    expect(doc.evidenceSection.witnessStatement).toBeNull();
    expect(doc.notificationSection).toBeNull();
    expect(doc.signature).toEqual({
      dateLine: "Dne 5. 11. 2026",
      signerName: "Anonymní oznamovatel",
      deliveryNote: null,
    });
  });

  it("handles optional email, empty vehicle, driverPresent, and AI draft with untitled harm point", () => {
    const doc = buildNoticeDocument({
      ...base,
      vehicle: "   ",
      driverPresent: true,
      offense: "zakaz-stani",
      reporter: {
        fullName: "Jan Novák",
        address: "Sirotkova 39, Brno",
        email: " jan@example.cz ",
      },
      draft: {
        facts: "První odstavec.\n\nDruhý odstavec.",
        harm: [
          { title: "  Blokování  ", text: "  Překážka na chodníku.  " },
          { title: "", text: "Bez názvu." },
          { title: "Prázdný text", text: "   " },
        ],
      },
    });

    expect(doc.reporter.dataBoxId).toBeNull();
    expect(doc.reporter.email).toBe("jan@example.cz");
    expect(doc.factsSection.vehicle).toBeNull();
    expect(doc.factsSection.conductParagraphs).toEqual(["První odstavec.", "Druhý odstavec."]);
    expect(doc.legalSection.stoppingBanNote).toBeNull();
    expect(doc.legalSection.operatorNote).not.toContain("Řidič nebyl");
    expect(doc.legalSection.harmPoints).toEqual([
      { title: "Blokování", text: "Překážka na chodníku." },
      { title: "", text: "Bez názvu." },
    ]);
  });

  it("omits EXIF note and time span when no photos have EXIF timestamps", () => {
    const doc = buildNoticeDocument({
      ...base,
      attachments: [
        { name: "photo.jpg", takenAt: null },
        { name: "photo.jpg", takenAt: null, caption: "  detail  " },
      ],
    });
    expect(doc.factsSection.timeSpan).toBeNull();
    expect(doc.evidenceSection.exifNote).toBeNull();
    expect(doc.evidenceSection.photos).toHaveLength(2);
    expect(doc.evidenceSection.photos[1].caption).toBe("detail");
  });

  it("handles empty plate and empty attachments cleanly", () => {
    const doc = buildNoticeDocument({
      ...base,
      plate: "   ",
      attachments: [],
    });

    expect(doc.filename).toBe("podnet-2026-11-05-bez-RZ.pdf");
    expect(doc.subject).toBe("Podnět k zahájení řízení o přestupku – neoprávněné stání vozidla");
    expect(doc.factsSection.plate).toBeNull();
    expect(doc.factsSection.timeSpan).toBeNull();
    expect(doc.evidenceSection.photos).toEqual([]);
    expect(doc.evidenceSection.exifNote).toBeNull();
  });
});

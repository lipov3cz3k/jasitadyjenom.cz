import { describe, expect, it } from "vitest";
import type { Authority } from "../authority/types";
import { OFFENSES } from "./offenses";
import { buildNoticeDocument, formatNoticeText, looksLikeCzechPlate, normalizePlate, type NoticeInput } from "./template";

const buildNotice = (input: NoticeInput) => formatNoticeText(buildNoticeDocument(input));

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
  reporter: { fullName: "Jana Nováková", address: "Ruská 1, 101 00 Praha 10", dataBoxId: "abc1234", email: "" },
  createdAt: new Date("2026-11-05T09:00:00Z"),
};

describe("formatNoticeText", () => {
  it("produces unified I.–IV. plain-text notice with full Mapy.com URLs and no Windows EXIF tip", () => {
    const doc = buildNoticeDocument(base);
    const { subject, body } = buildNotice(base);
    expect(formatNoticeText(doc)).toEqual({ subject, body });
    expect(subject).toBe("Podnět k zahájení řízení o přestupku – neoprávněné stání vozidla RZ 1AB 2345");
    expect(body).toBe(`PŘÍJEMCE
Městská část Praha 10
k rukám odboru příslušného k projednávání přestupků v dopravě
ID datové schránky: irnb7wg

OZNAMOVATEL
Jana Nováková
Ruská 1, 101 00 Praha 10
ID datové schránky: abc1234

Věc: Podnět k zahájení řízení o přestupku – neoprávněné stání vozidla RZ 1AB 2345

PODNĚT K ZAHÁJENÍ ŘÍZENÍ O PŘESTUPKU Z MOCI ÚŘEDNÍ
podle § 42 zákona č. 500/2004 Sb., správní řád

I. Popis skutkového děje
Datum a čas: 5. 11. 2026 8:30
Časové rozmezí: od 5. 11. 2026 8:30:12 do 8:36:05 (5 min)
Místo: Bulharská 615/5, Vršovice, 10100 Praha 10
Mapa/GPS: 50.071800, 14.457000 (https://mapy.com/fnc/v1/showmap?center=14.457000,50.071800&zoom=18&marker=true)
Vozidlo: Škoda Octavia, stříbrná
RZ: 1AB 2345

Vozidlo stálo na chodníku, který smějí užívat pouze chodci. Pro kočárek zbýval průchod asi 50 cm.

II. Právní posouzení a materiální znak přestupku
Tím mohlo dojít k porušení § 53 odst. 2 zákona č. 361/2000 Sb., o provozu na pozemních komunikacích.
Na tomto místě zákon zakazuje i zastavení vozidla, pro naplnění skutkové podstaty proto není rozhodné, jak dlouho vozidlo stálo.
Řidič nebyl v době pořízení fotografií u vozidla. Pokud se řidiče nepodaří zjistit, navrhuji postupovat vůči provozovateli vozidla podle § 125f odst. 2 písm. a) zákona č. 361/2000 Sb., o provozu na pozemních komunikacích (neoprávněné zastavení nebo stání).

III. Důkazní návrhy
• Fotodokumentace (přiložena k datové zprávě):
  ◦ IMG_0001.jpg (pořízena 5. 11. 2026 8:30:12)
  ◦ IMG_0002.jpg (pořízena 5. 11. 2026 8:36:05)
  Časy pořízení pocházejí z metadat EXIF (údaj DateTimeOriginal) přiložených souborů.
• Odkaz na mapový podklad: 50.071800, 14.457000 (https://mapy.com/fnc/v1/showmap?center=14.457000,50.071800&zoom=18&marker=true)
• V případě potřeby mohu ve věci podat svědeckou výpověď.

IV. Žádost o vyrozumění
Podle § 42 zákona č. 500/2004 Sb., správní řád žádám o vyrozumění, zda bylo řízení zahájeno, ve lhůtě 30 dnů ode dne doručení tohoto podnětu.

Dne 5. 11. 2026
Jana Nováková
(odesláno elektronicky prostřednictvím datové schránky)`);
    expect(body).not.toContain("pravé tlačítko myši");
  });

  it("anonymous notice omits Section IV, witness statement, and datovka note", () => {
    const { body } = buildNotice({ ...base, reporter: null });
    expect(body).toContain("OZNAMOVATEL\nAnonymní oznamovatel");
    expect(body).not.toContain("IV. Žádost o vyrozumění");
    expect(body).not.toContain("svědeckou");
    expect(body).not.toContain("datové schránky)");
    expect(body.endsWith("Anonymní oznamovatel")).toBe(true);
  });

  it("omits empty optional fields cleanly", () => {
    const { body } = buildNotice({ ...base, vehicle: "  ", details: undefined });
    expect(body).not.toContain("Vozidlo:");
    expect(body).toContain("pouze chodci.\n\nII. Právní posouzení");
  });

  it("omits RZ row, trailing RZ in subject, and Fotodokumentace when plate and attachments are empty", () => {
    const { subject, body } = buildNotice({ ...base, plate: "  ", attachments: [] });
    expect(subject).toBe("Podnět k zahájení řízení o přestupku – neoprávněné stání vozidla");
    expect(body).not.toContain("RZ:");
    expect(body).not.toContain("Fotodokumentace");
    expect(body).toContain("III. Důkazní návrhy\n• Odkaz na mapový podklad:");
  });

  it("photos without an EXIF time: no span, no EXIF note, listed last", () => {
    const { body } = buildNotice({
      ...base,
      attachments: [
        { name: "forwarded.jpg", takenAt: null },
        { name: "IMG_0001.jpg", takenAt: new Date("2026-11-05T07:30:12Z") },
      ],
    });
    expect(body).not.toContain("Časové rozmezí:");
    expect(body).toContain("  ◦ IMG_0001.jpg (pořízena 5. 11. 2026 8:30:12)\n  ◦ forwarded.jpg\n");
    expect(body).toContain("metadat EXIF");
    const none = buildNotice({ ...base, attachments: [{ name: "a.jpg", takenAt: null }] }).body;
    expect(none).not.toContain("EXIF");
  });

  it("span across midnight shows both dates", () => {
    const { body } = buildNotice({
      ...base,
      attachments: [
        { name: "a.jpg", takenAt: new Date("2026-11-05T22:58:00Z") },
        { name: "b.jpg", takenAt: new Date("2026-11-05T23:10:30Z") },
      ],
    });
    expect(body).toContain("Časové rozmezí: od 5. 11. 2026 23:58:00 do 6. 11. 2026 0:10:30 (12 min)");
  });

  it("AI draft replaces the generic description and adds harm and captions", () => {
    const { body } = buildNotice({
      ...base,
      driverPresent: true,
      draft: {
        facts: "Dodávka stála všemi koly na chodníku.\n\nŘidič byl upozorněn a odešel.",
        harm: [
          { title: "Omezení průchodu chodců", text: "Zůstalo méně než 0,8 m." },
          { title: "", text: "Vozidlo tvořilo rozhledovou překážku." },
        ],
      },
      attachments: [{ name: "PXL_1.jpg", takenAt: new Date("2026-11-05T07:30:12Z"), caption: "celkový pohled" }],
    });
    expect(body).toContain("RZ: 1AB 2345\n\nDodávka stála všemi koly na chodníku.\n\nŘidič byl upozorněn a odešel.\n\nII.");
    expect(body).not.toContain("Pro kočárek zbýval");
    expect(body).not.toContain("Řidič nebyl");
    expect(body).toContain("Pokud se řidiče nepodaří zjistit");
    expect(body).toContain(
      "Materiální znak přestupku (společenská škodlivost):\n• Omezení průchodu chodců: Zůstalo méně než 0,8 m.\n• Vozidlo tvořilo rozhledovou překážku.\n\nIII. Důkazní návrhy",
    );
    expect(body).toContain("  ◦ PXL_1.jpg (pořízena 5. 11. 2026 8:30:12) – celkový pohled\n");
  });

  it("only offences that ban stopping say the duration doesn't matter", () => {
    expect(buildNotice({ ...base, offense: "zakaz-zastaveni" }).body).toContain("zakazuje i zastavení");
    expect(buildNotice({ ...base, offense: "zakaz-stani" }).body).not.toContain("zakazuje i zastavení");
    expect(buildNotice({ ...base, offense: "jine", details: "x" }).body).not.toContain("zakazuje i zastavení");
  });

  it("names the department when known", () => {
    const { body } = buildNotice({ ...base, authority: { ...authority, office: "Odbor přestupků v dopravě" } });
    expect(body.split("\n")[2]).toBe("Odbor přestupků v dopravě");
  });

  it("'other' without a specific provision uses the user's description", () => {
    const { body } = buildNotice({ ...base, offense: "jine", details: "Vozidlo stálo ve druhé řadě." });
    expect(body).toContain(
      "Vozidlo stálo ve druhé řadě.\n\nII. Právní posouzení a materiální znak přestupku\nTím mohlo dojít k porušení pravidel zastavení a stání",
    );
  });

  it("subject fits the data box message limit (255 characters)", () => {
    expect(buildNotice({ ...base, plate: "ABCDEFGH" }).subject.length).toBeLessThanOrEqual(255);
  });

  it.each(OFFENSES.filter((o) => o.provision))("$id: text obsahuje $provision", (offense) => {
    expect(buildNotice({ ...base, offense: offense.id }).body).toContain(`porušení ${offense.provision} zákona`);
  });
});

describe("plate", () => {
  it.each([
    ["1ab 2345", "1AB 2345", true],
    ["5A2 3456", "5A2 3456", true],
    ["  1ab   2345", "1AB 2345", true],
    ["B-MW 1234", "B-MW 1234", true],
    ["ab", "AB", false],
  ])("%j → %j (česká: %s)", (input, normalized, czech) => {
    expect(normalizePlate(input)).toBe(normalized);
    expect(looksLikeCzechPlate(input)).toBe(czech);
  });
});

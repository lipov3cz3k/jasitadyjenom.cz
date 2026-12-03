import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Authority } from "../authority/types";
import { buildNoticeDocument } from "./document";
import { buildPdfDefinition } from "./pdf";
import type { NoticeInput } from "./template";

const authority: Authority = {
  name: "Statutární město Brno – Magistrát města Brna",
  office: "Odbor dopravně-správních činností",
  dataBoxId: "a7kbrrn",
  ico: "44992785",
  verification: "verified",
};

const base: NoticeInput = {
  authority,
  plate: "6M5 6711",
  vehicle: "IVECO Daily, skříňová dodávka",
  offense: "chodnik",
  address: "Mezníkova / Minská, Brno",
  point: { lat: 49.211123, lon: 16.578456 },
  takenAt: new Date("2026-09-15T07:21:43Z"),
  attachments: [
    { name: "20260915_092143.jpg", takenAt: new Date("2026-09-15T07:21:43Z"), caption: "celkový pohled" },
    { name: "20260915_092423.jpg", takenAt: new Date("2026-09-15T07:24:23Z") },
  ],
  draft: {
    facts: "Řidič stál všemi čtyřmi koly na chodníku.\n\nPříliš úzký průchod.",
    harm: [
      { title: "Omezení průchodu chodců", text: "Zůstalo méně než 0,8 m." },
      { title: "", text: "Vědomé protiprávní jednání." },
    ],
  },
  reporter: {
    fullName: "Tomáš Lipovský",
    address: "Sirotkova 39, Brno 616 00",
    dataBoxId: "umd6er4",
  },
  createdAt: new Date("2026-09-15T10:00:00Z"),
};

describe("buildPdfDefinition", () => {
  it("configures A4 page, 20mm margins, LiberationSans font, and footer pagination", () => {
    const doc = buildNoticeDocument(base);
    const def = buildPdfDefinition(doc);

    expect(def.pageSize).toBe("A4");
    expect(def.pageMargins).toEqual([56.69, 56.69, 56.69, 56.69]);
    expect(def.defaultStyle?.font).toBe("LiberationSans");
    expect(def.info?.title).toBe(doc.subject);

    const footerFn = def.footer as (currentPage: number, pageCount: number) => { text: string; alignment: string };
    expect(footerFn(1, 2).text).toBe("1 / 2");
    expect(footerFn(1, 2).alignment).toBe("right");

    const serialized = JSON.stringify(def.content);
    expect(serialized).toContain("PŘÍJEMCE");
    expect(serialized).toContain("OZNAMOVATEL");
    expect(serialized).toContain("I. Popis skutkového děje");
    expect(serialized).toContain("II. Právní posouzení a materiální znak přestupku");
    expect(serialized).toContain("III. Důkazní návrhy");
    expect(serialized).toContain("IV. Žádost o vyrozumění");
    expect(serialized).toContain(doc.factsSection.mapUrl);
    expect(serialized).not.toContain("pravé tlačítko myši");
  });

  it("omits Section IV and datovka note for anonymous reports", () => {
    const doc = buildNoticeDocument({ ...base, reporter: null });
    const serialized = JSON.stringify(buildPdfDefinition(doc).content);
    expect(serialized).toContain("Anonymní oznamovatel");
    expect(serialized).not.toContain("IV. Žádost o vyrozumění");
    expect(serialized).not.toContain("odesláno elektronicky");
  });

  it("handles minimal notice with no vehicle, no plate, no draft, driverPresent, and no attachments", () => {
    const doc = buildNoticeDocument({
      ...base,
      plate: "  ",
      vehicle: undefined,
      draft: undefined,
      driverPresent: true,
      offense: "zakaz-stani",
      attachments: [],
    });
    const def = buildPdfDefinition(doc);
    const serialized = JSON.stringify(def.content);
    expect(serialized).not.toContain("Vozidlo:");
    expect(serialized).not.toContain('"RZ:"');
    expect(serialized).not.toContain("Materiální znak");
    expect(serialized).not.toContain("Řidič nebyl");
    expect(serialized).not.toContain("Fotodokumentace");
    expect(serialized).not.toContain('"type":"circle"');
    expect(serialized).toContain("Odkaz na mapový podklad:");
  });

  it("binds harmHeading with the first harm bullet inside an unbreakable stack", () => {
    const doc = buildNoticeDocument(base);
    const def = buildPdfDefinition(doc);
    const content = def.content as Array<{ stack?: unknown[] }>;
    // content: [headerTable, titleBand, sectionI, sectionII, sectionIII, ...sectionIV, signature]
    const sectionII = content[3];
    const harmGroup = sectionII.stack?.at(-1) as {
      stack: [
        { stack: [{ text: string }, { ul: unknown[]; margin: number[] }]; unbreakable?: boolean },
        { ul: unknown[]; margin: number[] },
      ];
    };

    expect(harmGroup.stack).toHaveLength(2);
    const [firstGroup, continuationList] = harmGroup.stack;
    expect(firstGroup.unbreakable).toBe(true);
    expect(firstGroup.stack[0].text).toBe(doc.legalSection.harmHeading);
    expect(firstGroup.stack[1].ul).toHaveLength(1);
    expect(firstGroup.stack[1].margin).toEqual([8, 0, 0, 0]);
    expect(continuationList.ul).toHaveLength(1);
    expect(continuationList.margin).toEqual([8, 0, 0, 6]);
  });

  it("keeps single harm point inside the unbreakable stack with standard bottom margin", () => {
    const doc = buildNoticeDocument({
      ...base,
      draft: {
        facts: "Krátký popis.",
        harm: [{ title: "Jediný bod", text: "Zůstalo méně než 0,8 m." }],
      },
    });
    const def = buildPdfDefinition(doc);
    const content = def.content as Array<{ stack?: unknown[] }>;
    const sectionII = content[3];
    const harmGroup = sectionII.stack?.at(-1) as {
      stack: [{ stack: [{ text: string }, { ul: unknown[]; margin: number[] }]; unbreakable?: boolean }];
    };

    expect(harmGroup.stack).toHaveLength(1);
    expect(harmGroup.stack[0].unbreakable).toBe(true);
    expect(harmGroup.stack[0].stack[1].ul).toHaveLength(1);
    expect(harmGroup.stack[0].stack[1].margin).toEqual([8, 0, 0, 6]);
  });

  it("never orphans harmHeading at the bottom of page 1 when harm bullets spill to page 2", async () => {
    const pdfMakeModule = await import("pdfmake");
    const pdfMake = ("default" in pdfMakeModule ? pdfMakeModule.default : pdfMakeModule) as unknown as {
      addFonts: (fonts: Record<string, { normal: string; bold: string; italics: string; bolditalics: string }>) => void;
      setLocalAccessPolicy?: (cb: (p: string) => boolean) => void;
      setUrlAccessPolicy?: (cb: (url: string) => boolean) => void;
      createPdf: (def: ReturnType<typeof buildPdfDefinition>) => {
        getStream: () => Promise<{ _pdfMakePages: Array<{ items: Array<{ type: string; item: { inlines?: Array<{ text: string }> } }> }> }>;
      };
    };

    const fontsDir = resolve(process.cwd(), "public/fonts");
    pdfMake.setLocalAccessPolicy?.((p) => p.startsWith(fontsDir));
    pdfMake.setUrlAccessPolicy?.(() => false);
    pdfMake.addFonts({
      LiberationSans: {
        normal: resolve(fontsDir, "LiberationSans-Regular.ttf"),
        bold: resolve(fontsDir, "LiberationSans-Bold.ttf"),
        italics: resolve(fontsDir, "LiberationSans-Italic.ttf"),
        bolditalics: resolve(fontsDir, "LiberationSans-Bold.ttf"),
      },
    });

    // Long enough Section I facts so harmHeading would otherwise sit alone at the bottom of page 1
    const doc = buildNoticeDocument({
      ...base,
      draft: {
        facts: Array.from({ length: 3 }, () =>
          "Vozidlo stálo celým svým profilem na chodníku v prostoru křižovatky, kde stání není dovoleno dopravním značením a bránilo průchodu chodců i osob s kočárkem.",
        ).join("\n\n"),
        harm: [
          { title: "Omezení průchodu chodců", text: "Zůstalo méně než 0,8 m průchozí šířky chodníku." },
          { title: "Ohrožení bezpečnosti", text: "Chodci byli nuceni vstupovat do vozovky." },
          { title: "Rozhledová překážka", text: "Vozidlo snižovalo rozhledové poměry v křižovatce." },
          { title: "Poškozování povrchu", text: "Zatěžování dlážděného chodníku těžkou dodávkou." },
        ],
      },
    });

    const stream = await pdfMake.createPdf(buildPdfDefinition(doc)).getStream();
    expect(stream._pdfMakePages.length).toBeGreaterThanOrEqual(2);

    const pageTexts = stream._pdfMakePages.map((page) =>
      page.items
        .filter((item) => item.type === "line")
        .map((item) => item.item.inlines?.map((inline) => inline.text).join("") ?? "")
        .join("\n"),
    );

    const headingPageIdx = pageTexts.findIndex((t) => t.includes(doc.legalSection.harmHeading));
    const firstBulletPageIdx = pageTexts.findIndex((t) => t.includes("Omezení průchodu chodců:"));
    expect(headingPageIdx).toBeGreaterThanOrEqual(0);
    expect(headingPageIdx).toBe(firstBulletPageIdx);
  });

  it("generates a real PDF buffer with subsetted LiberationSans Czech fonts", async () => {
    const pdfMakeModule = await import("pdfmake");
    const pdfMake = ("default" in pdfMakeModule ? pdfMakeModule.default : pdfMakeModule) as unknown as {
      addFonts: (fonts: Record<string, { normal: string; bold: string; italics: string; bolditalics: string }>) => void;
      setLocalAccessPolicy?: (cb: (p: string) => boolean) => void;
      setUrlAccessPolicy?: (cb: (url: string) => boolean) => void;
      createPdf: (def: ReturnType<typeof buildPdfDefinition>) => { getBuffer: () => Promise<Buffer> };
    };

    const fontsDir = resolve(process.cwd(), "public/fonts");
    pdfMake.setLocalAccessPolicy?.((p) => p.startsWith(fontsDir));
    pdfMake.setUrlAccessPolicy?.(() => false);
    pdfMake.addFonts({
      LiberationSans: {
        normal: resolve(fontsDir, "LiberationSans-Regular.ttf"),
        bold: resolve(fontsDir, "LiberationSans-Bold.ttf"),
        italics: resolve(fontsDir, "LiberationSans-Italic.ttf"),
        bolditalics: resolve(fontsDir, "LiberationSans-Bold.ttf"),
      },
    });

    const doc = buildNoticeDocument({
      ...base,
      details: "Příliš žluťoučký kůň úpěl ďábelské ódy – ěščřžýáíéúůďťňĚŠČŘŽÝÁÍÉÚŮĎŤŇ.",
    });
    const buffer = await pdfMake.createPdf(buildPdfDefinition(doc)).getBuffer();
    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(buffer.byteLength).toBeGreaterThan(5_000);
  });
});

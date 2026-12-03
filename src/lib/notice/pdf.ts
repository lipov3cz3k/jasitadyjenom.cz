import type { Content, ContentText, TDocumentDefinitions } from "pdfmake/interfaces";
import type { NoticeDocument } from "./document";

const FONT_NAME = "LiberationSans";

const FONT_PATHS = {
  "LiberationSans-Regular.ttf": "/fonts/LiberationSans-Regular.ttf",
  "LiberationSans-Bold.ttf": "/fonts/LiberationSans-Bold.ttf",
  "LiberationSans-Italic.ttf": "/fonts/LiberationSans-Italic.ttf",
} as const;

type PdfMakeInstance = {
  addVirtualFileSystem: (vfs: Record<string, string>) => void;
  addFonts: (fonts: Record<string, { normal: string; bold: string; italics: string; bolditalics: string }>) => void;
  createPdf: (docDefinition: TDocumentDefinitions) => { getBlob: () => Promise<Blob> };
};

let browserPdfMakePromise: Promise<PdfMakeInstance> | null = null;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function fetchFontBytes(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Nepodařilo se načíst písmo (${response.status}): ${url}`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

async function loadBrowserPdfMake(): Promise<PdfMakeInstance> {
  if (!browserPdfMakePromise) {
    browserPdfMakePromise = (async () => {
      const [mod, fontEntries] = await Promise.all([
        import("pdfmake/build/pdfmake"),
        Promise.all(
          (Object.entries(FONT_PATHS) as [keyof typeof FONT_PATHS, string][]).map(async ([filename, url]) => {
            const bytes = await fetchFontBytes(url);
            return [filename, bytesToBase64(bytes)] as const;
          }),
        ),
      ]);

      const pdfMake = ("default" in mod ? mod.default : mod) as unknown as PdfMakeInstance;
      pdfMake.addVirtualFileSystem(Object.fromEntries(fontEntries));
      pdfMake.addFonts({
        [FONT_NAME]: {
          normal: "LiberationSans-Regular.ttf",
          bold: "LiberationSans-Bold.ttf",
          italics: "LiberationSans-Italic.ttf",
          bolditalics: "LiberationSans-Bold.ttf",
        },
      });
      return pdfMake;
    })().catch((err) => {
      browserPdfMakePromise = null;
      throw err;
    });
  }
  return browserPdfMakePromise;
}

function headerLabel(label: string): Content {
  return {
    table: {
      widths: ["*"],
      body: [[{ text: label, fontSize: 8.5, bold: true, color: "#1a365d" }]],
    },
    layout: {
      hLineWidth: (i: number) => (i === 1 ? 0.75 : 0),
      vLineWidth: () => 0,
      hLineColor: () => "#cbd5e1",
      paddingLeft: () => 0,
      paddingRight: () => 0,
      paddingTop: () => 0,
      paddingBottom: () => 4,
    },
    margin: [0, 0, 0, 6],
  };
}

function sectionHeading(title: string, marginTop = 14): Content {
  return {
    table: {
      widths: ["*"],
      body: [[{ text: title, fontSize: 11, bold: true, color: "#0f172a" }]],
    },
    layout: {
      hLineWidth: (i: number) => (i === 1 ? 0.75 : 0),
      vLineWidth: () => 0,
      hLineColor: () => "#cbd5e1",
      paddingLeft: () => 0,
      paddingRight: () => 0,
      paddingTop: () => 0,
      paddingBottom: () => 4,
    },
    margin: [0, marginTop, 0, 8],
  };
}

/** Pure, unit-testable `pdfmake` document definition matching the reference A4 notice layout. */
export function buildPdfDefinition(doc: NoticeDocument): TDocumentDefinitions {
  const { recipient, reporter, titleBlock, factsSection, legalSection, evidenceSection, notificationSection, signature } =
    doc;

  const recipientLines: Content[] = [
    { text: recipient.name, bold: true, color: "#0f172a" },
    { text: recipient.office },
    {
      text: [{ text: "ID datové schránky: " }, { text: recipient.dataBoxId, bold: true, color: "#0f172a" }],
    },
  ];

  const reporterLines: Content[] = [
    { text: reporter.fullName, bold: true, color: "#0f172a" },
    ...(reporter.address ? [{ text: reporter.address }] : []),
    ...(reporter.dataBoxId
      ? [{ text: [{ text: "ID datové schránky: " }, { text: reporter.dataBoxId, bold: true, color: "#0f172a" }] }]
      : []),
    ...(reporter.email ? [{ text: `E-mail: ${reporter.email}` }] : []),
  ];

  const factRows: [Content, Content][] = [
    [
      { text: "Datum a čas:", bold: true, color: "#475569" },
      { text: factsSection.dateTime },
    ],
    ...(factsSection.timeSpan
      ? [
          [
            { text: "Časové rozmezí:", bold: true, color: "#475569" },
            { text: factsSection.timeSpan },
          ] as [Content, Content],
        ]
      : []),
    [
      { text: "Místo:", bold: true, color: "#475569" },
      { text: factsSection.address },
    ],
    [
      { text: "Mapa/GPS:", bold: true, color: "#475569" },
      {
        text: factsSection.gpsLabel,
        link: factsSection.mapUrl,
        color: "#1d4ed8",
        decoration: "underline",
      },
    ],
    ...(factsSection.vehicle
      ? [
          [
            { text: "Vozidlo:", bold: true, color: "#475569" },
            { text: factsSection.vehicle },
          ] as [Content, Content],
        ]
      : []),
    ...(factsSection.plate
      ? [
          [
            { text: "RZ:", bold: true, color: "#475569" },
            { text: factsSection.plate, bold: true, color: "#0f172a" },
          ] as [Content, Content],
        ]
      : []),
  ];

  const factsTable: Content = {
    table: {
      widths: [105, "*"],
      body: factRows,
    },
    layout: {
      fillColor: () => "#f8fafc",
      hLineWidth: (i: number, node) => (i === 0 || i === node.table.body.length ? 0.75 : 0.5),
      vLineWidth: (i: number, node) => (i === 0 || i === node.table.widths?.length ? 0.75 : 0),
      hLineColor: () => "#e2e8f0",
      vLineColor: () => "#e2e8f0",
      paddingLeft: () => 8,
      paddingRight: () => 8,
      paddingTop: () => 4,
      paddingBottom: () => 4,
    },
    fontSize: 9.5,
    margin: [0, 0, 0, 10],
  };

  const sectionI: Content = {
    stack: [
      {
        stack: [sectionHeading(factsSection.heading, 0), factsTable],
        unbreakable: true,
      },
      ...factsSection.conductParagraphs.map(
        (paragraph): Content => ({
          text: paragraph,
          alignment: "justify",
          margin: [0, 0, 0, 8],
        }),
      ),
    ],
  };

  const harmBullet = (point: NoticeDocument["legalSection"]["harmPoints"][number]): Content => ({
    text: point.title ? [{ text: `${point.title}: `, bold: true, color: "#0f172a" }, point.text] : point.text,
    alignment: "justify",
    margin: [0, 0, 0, 4],
  });
  const [firstHarmPoint, ...restHarmPoints] = legalSection.harmPoints;

  const sectionII: Content = {
    stack: [
      {
        stack: [
          sectionHeading(legalSection.heading),
          { text: legalSection.qualification, alignment: "justify", margin: [0, 0, 0, 8] },
        ],
        unbreakable: true,
      },
      ...(legalSection.stoppingBanNote
        ? [{ text: legalSection.stoppingBanNote, alignment: "justify", margin: [0, 0, 0, 8] } satisfies Content]
        : []),
      { text: legalSection.operatorNote, alignment: "justify", margin: [0, 0, 0, 8] },
      ...(firstHarmPoint
        ? [
            {
              stack: [
                {
                  stack: [
                    { text: legalSection.harmHeading, bold: true, color: "#0f172a", margin: [0, 2, 0, 6] },
                    {
                      ul: [harmBullet(firstHarmPoint)],
                      margin: [8, 0, 0, restHarmPoints.length > 0 ? 0 : 6],
                    },
                  ],
                  unbreakable: true,
                },
                ...(restHarmPoints.length > 0
                  ? [
                      {
                        ul: restHarmPoints.map(harmBullet),
                        margin: [8, 0, 0, 6],
                      } satisfies Content,
                    ]
                  : []),
              ],
            } satisfies Content,
          ]
        : []),
    ],
  };

  const photoItems: Content[] = evidenceSection.photos.map((photo) => {
    const parts: (string | ContentText)[] = [{ text: photo.name, italics: true }];
    if (photo.takenAtFormatted) parts.push(` (pořízena ${photo.takenAtFormatted})`);
    if (photo.caption) parts.push(` – ${photo.caption}`);
    return { text: parts, margin: [0, 0, 0, 3] };
  });

  const evidenceTailItems: Content[] = [
    {
      text: [
        { text: "Odkaz na mapový podklad: ", bold: true, color: "#0f172a" },
        {
          text: evidenceSection.mapLabel,
          link: evidenceSection.mapUrl,
          color: "#1d4ed8",
          decoration: "underline",
        },
      ],
      margin: [0, 0, 0, 4],
    },
    ...(evidenceSection.witnessStatement
      ? [{ text: evidenceSection.witnessStatement, bold: true, color: "#0f172a", margin: [0, 0, 0, 4] } satisfies Content]
      : []),
  ];

  const sectionIII: Content =
    photoItems.length > 0
      ? {
          stack: [
            {
              stack: [
                sectionHeading(evidenceSection.heading),
                {
                  ul: [
                    {
                      stack: [
                        {
                          text: "Fotodokumentace (přiložena k datové zprávě):",
                          bold: true,
                          color: "#0f172a",
                          margin: [0, 0, 0, 4],
                        },
                        {
                          ul: photoItems,
                          type: "circle",
                          margin: [10, 0, 0, 4],
                        },
                        ...(evidenceSection.exifNote
                          ? [
                              {
                                text: evidenceSection.exifNote,
                                fontSize: 9,
                                color: "#475569",
                                margin: [0, 2, 0, 4],
                              } satisfies Content,
                            ]
                          : []),
                      ],
                    },
                  ],
                  margin: [8, 0, 0, 4],
                },
              ],
              unbreakable: true,
            },
            {
              ul: evidenceTailItems,
              margin: [8, 0, 0, 4],
            },
          ],
        }
      : {
          stack: [
            {
              stack: [
                sectionHeading(evidenceSection.heading),
                {
                  ul: evidenceTailItems,
                  margin: [8, 0, 0, 4],
                },
              ],
              unbreakable: true,
            },
          ],
        };

  const sectionIV: Content[] = notificationSection
    ? [
        {
          stack: [
            sectionHeading(notificationSection.heading),
            { text: notificationSection.text, alignment: "justify", margin: [0, 0, 0, 8] },
          ],
          unbreakable: true,
        },
      ]
    : [];

  const signatureBlock: Content = {
    columns: [
      { text: signature.dateLine, fontSize: 9.5, width: "*" },
      {
        stack: [
          { text: signature.signerName, bold: true, fontSize: 9.5, color: "#0f172a", alignment: "right" },
          ...(signature.deliveryNote
            ? [
                {
                  text: signature.deliveryNote,
                  fontSize: 8.5,
                  color: "#64748b",
                  alignment: "right",
                  margin: [0, 2, 0, 0],
                } satisfies Content,
              ]
            : []),
        ],
        width: "*",
      },
    ],
    margin: [0, 22, 0, 0],
    unbreakable: true,
  };

  return {
    pageSize: "A4",
    // 20 mm margins on all four sides (56.69 pt)
    pageMargins: [56.69, 56.69, 56.69, 56.69],
    info: {
      title: doc.subject,
      subject: doc.subject,
    },
    defaultStyle: {
      font: FONT_NAME,
      fontSize: 10,
      lineHeight: 1.45,
      color: "#2d3748",
    },
    content: [
      // 2-column header
      {
        table: {
          widths: ["*", "*"],
          body: [
            [
              {
                stack: [headerLabel(recipient.label), { stack: recipientLines, fontSize: 9.5, lineHeight: 1.45 }],
              },
              {
                stack: [headerLabel(reporter.label), { stack: reporterLines, fontSize: 9.5, lineHeight: 1.45 }],
              },
            ],
          ],
        },
        layout: {
          fillColor: () => "#f8fafc",
          hLineWidth: () => 0.75,
          vLineWidth: () => 0.75,
          hLineColor: () => "#e2e8f0",
          vLineColor: () => "#e2e8f0",
          paddingLeft: () => 11,
          paddingRight: () => 11,
          paddingTop: () => 8,
          paddingBottom: () => 10,
        },
        margin: [0, 0, 0, 18],
      },
      // Framed title band
      {
        table: {
          widths: ["*"],
          body: [
            [
              {
                stack: [
                  { text: titleBlock.title, fontSize: 13, bold: true, color: "#0f172a", alignment: "center" },
                  {
                    text: titleBlock.subtitle,
                    fontSize: 10,
                    color: "#475569",
                    alignment: "center",
                    margin: [0, 4, 0, 0],
                  },
                ],
              },
            ],
          ],
        },
        layout: {
          fillColor: () => "#f1f5f9",
          hLineWidth: () => 1.5,
          vLineWidth: () => 0,
          hLineColor: () => "#0f172a",
          paddingLeft: () => 12,
          paddingRight: () => 12,
          paddingTop: () => 10,
          paddingBottom: () => 10,
        },
        margin: [0, 0, 0, 18],
      },
      sectionI,
      sectionII,
      sectionIII,
      ...sectionIV,
      signatureBlock,
    ],
    footer: (currentPage: number, pageCount: number) => ({
      text: `${currentPage} / ${pageCount}`,
      alignment: "right",
      fontSize: 9,
      color: "#718096",
      margin: [56.69, 16, 56.69, 0],
    }),
  };
}

/** Lazy-loads `pdfmake` + self-hosted Czech TTF fonts in the browser and builds the A4 PDF `File`. */
export async function generateNoticePdf(doc: NoticeDocument): Promise<File> {
  const pdfMake = await loadBrowserPdfMake();
  const definition = buildPdfDefinition(doc);
  const blob = await pdfMake.createPdf(definition).getBlob();
  return new File([blob], doc.filename, { type: "application/pdf" });
}

import {
  buildNoticeDocument,
  looksLikeCzechPlate,
  normalizePlate,
  type Attachment,
  type DraftText,
  type Notice,
  type NoticeDocument,
  type NoticeInput,
  type Reporter,
} from "./document";

export {
  buildNoticeDocument,
  looksLikeCzechPlate,
  normalizePlate,
  type Attachment,
  type DraftText,
  type Notice,
  type NoticeDocument,
  type NoticeInput,
  type Reporter,
};

function gpsWithFullUrl(label: string, url: string): string {
  const coords = label.replace(/\s*\(Mapy\.com\)$/, "");
  return `${coords} (${url})`;
}

export function formatNoticeText(doc: NoticeDocument): Notice {
  const { recipient, reporter, titleBlock, factsSection, legalSection, evidenceSection, notificationSection, signature } =
    doc;

  const lines: (string | undefined)[] = [
    recipient.label,
    recipient.name,
    recipient.office,
    `ID datové schránky: ${recipient.dataBoxId}`,
    "",
    reporter.label,
    reporter.fullName,
    reporter.address ?? undefined,
    reporter.dataBoxId ? `ID datové schránky: ${reporter.dataBoxId}` : undefined,
    reporter.email ? `E-mail: ${reporter.email}` : undefined,
    "",
    titleBlock.title,
    titleBlock.subtitle,
    "",
    factsSection.heading,
    `Datum a čas: ${factsSection.dateTime}`,
    factsSection.timeSpan ? `Časové rozmezí: ${factsSection.timeSpan}` : undefined,
    `Místo: ${factsSection.address}`,
    `Mapa/GPS: ${gpsWithFullUrl(factsSection.gpsLabel, factsSection.mapUrl)}`,
    factsSection.vehicle ? `Vozidlo: ${factsSection.vehicle}` : undefined,
    factsSection.plate ? `RZ: ${factsSection.plate}` : undefined,
    ...(factsSection.conductParagraphs.length > 0 ? ["", factsSection.conductParagraphs.join("\n\n")] : []),
    "",
    legalSection.heading,
    legalSection.qualification,
    legalSection.stoppingBanNote ?? undefined,
    legalSection.operatorNote,
    ...(legalSection.harmPoints.length > 0
      ? [
          "",
          legalSection.harmHeading,
          ...legalSection.harmPoints.map((h) => (h.title ? `• ${h.title}: ${h.text}` : `• ${h.text}`)),
        ]
      : []),
    "",
    evidenceSection.heading,
    ...(evidenceSection.photos.length > 0
      ? [
          "• Fotodokumentace (přiložena k datové zprávě):",
          ...evidenceSection.photos.map(
            (p) =>
              `  ◦ ${p.name}${p.takenAtFormatted ? ` (pořízena ${p.takenAtFormatted})` : ""}` +
              (p.caption ? ` – ${p.caption}` : ""),
          ),
          evidenceSection.exifNote ? `  ${evidenceSection.exifNote}` : undefined,
        ]
      : []),
    `• Odkaz na mapový podklad: ${gpsWithFullUrl(evidenceSection.mapLabel, evidenceSection.mapUrl)}`,
    evidenceSection.witnessStatement ? `• ${evidenceSection.witnessStatement}` : undefined,
    ...(notificationSection ? ["", notificationSection.heading, notificationSection.text] : []),
    "",
    signature.dateLine,
    signature.signerName,
    signature.deliveryNote ?? undefined,
  ];

  return {
    subject: doc.subject,
    body: lines.filter((l) => l !== undefined).join("\n"),
  };
}

export function buildNotice(input: NoticeInput): Notice {
  return formatNoticeText(buildNoticeDocument(input));
}

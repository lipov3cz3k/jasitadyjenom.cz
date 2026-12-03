import type { Authority } from "../authority/types";
import type { HarmPoint } from "../draft/schema";
import type { LatLon } from "../photos/metadata";
import { offenseById, type OffenseId } from "./offenses";

export interface Reporter {
  fullName: string;
  address: string;
  dataBoxId?: string;
  email?: string;
}

export interface Attachment {
  name: string;
  /** Capture time from EXIF (DateTimeOriginal); `null` when the file doesn't have it. */
  takenAt: Date | null;
  /** What the photo shows (AI-written, reviewed by the user). */
  caption?: string;
}

/** AI-written prose that replaces the generic description of the conduct. */
export interface DraftText {
  facts: string;
  harm: HarmPoint[];
}

export interface NoticeInput {
  authority: Authority;
  plate: string;
  vehicle?: string;
  offense: OffenseId;
  details?: string;
  address: string;
  point: LatLon;
  takenAt: Date;
  attachments: Attachment[];
  /** The driver was at the vehicle (e.g. the reporter spoke to them). */
  driverPresent?: boolean;
  draft?: DraftText;
  /** `null` = anonymous notice */
  reporter: Reporter | null;
  createdAt: Date;
}

export interface Notice {
  subject: string;
  body: string;
}

export interface NoticeRecipient {
  label: "PŘÍJEMCE";
  name: string;
  office: string;
  dataBoxId: string;
}

export interface NoticeReporter {
  anonymous: boolean;
  label: "OZNAMOVATEL";
  fullName: string;
  address: string | null;
  dataBoxId: string | null;
  email: string | null;
}

export interface NoticeAttachmentDoc {
  name: string;
  takenAt: Date | null;
  takenAtFormatted: string | null;
  caption: string | null;
}

export interface NoticeDocument {
  filename: string;
  subject: string;
  recipient: NoticeRecipient;
  reporter: NoticeReporter;
  titleBlock: {
    title: string;
    subtitle: string;
  };
  factsSection: {
    heading: string;
    dateTime: string;
    timeSpan: string | null;
    address: string;
    gpsCoords: string;
    gpsLabel: string;
    mapUrl: string;
    vehicle: string | null;
    plate: string | null;
    conductParagraphs: string[];
  };
  legalSection: {
    heading: string;
    qualification: string;
    stoppingBanNote: string | null;
    operatorNote: string;
    harmHeading: string;
    harmPoints: HarmPoint[];
  };
  evidenceSection: {
    heading: string;
    photos: NoticeAttachmentDoc[];
    exifNote: string | null;
    mapCoords: string;
    mapLabel: string;
    mapUrl: string;
    witnessStatement: string | null;
  };
  notificationSection: {
    heading: string;
    text: string;
  } | null;
  signature: {
    dateLine: string;
    signerName: string;
    deliveryNote: string | null;
  };
}

const TRAFFIC_ACT = "zákona č. 361/2000 Sb., o provozu na pozemních komunikacích";
const PRAGUE = "Europe/Prague";
const DEFAULT_OFFICE = "k rukám odboru příslušného k projednávání přestupků v dopravě";
const MAX_DATABOX_SUBJECT = 255;

/** "1ab 2345" → "1AB 2345"; normalises spaces, otherwise leaves the plate as is (may be foreign). */
export function normalizePlate(plate: string): string {
  return plate.trim().replace(/\s+/g, " ").toLocaleUpperCase("cs");
}

/** Czech plate: 5–8 characters, letters and digits (without spaces). Foreign plates only get a warning. */
export function looksLikeCzechPlate(plate: string): boolean {
  return /^[0-9A-Z]{5,8}$/.test(normalizePlate(plate).replace(/[\s-]/g, ""));
}

/** `https://mapy.com/fnc/v1/showmap?center=<lon>,<lat>&zoom=18&marker=true` (6 decimals). */
export function mapyComUrl(point: LatLon): string {
  const lat = point.lat.toFixed(6);
  const lon = point.lon.toFixed(6);
  return `https://mapy.com/fnc/v1/showmap?center=${lon},${lat}&zoom=18&marker=true`;
}

function formatDateIsoPrague(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: PRAGUE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** `podnet-YYYY-MM-DD-<RZ>.pdf` using `Europe/Prague` date and sanitized plate (`bez-RZ` fallback). */
export function formatNoticeFilename(takenAt: Date, plate: string): string {
  const datePart = formatDateIsoPrague(takenAt);
  const platePart =
    normalizePlate(plate)
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^0-9A-Za-z]/g, "")
      .toUpperCase() || "bez-RZ";
  return `podnet-${datePart}-${platePart}.pdf`;
}

function formatDate(date: Date): string {
  return date.toLocaleDateString("cs-CZ", { timeZone: PRAGUE });
}

function formatDateTime(date: Date): string {
  return date.toLocaleString("cs-CZ", {
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: PRAGUE,
  });
}

function formatDateTimeSeconds(date: Date): string {
  return date.toLocaleString("cs-CZ", {
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    timeZone: PRAGUE,
  });
}

function formatTimeSeconds(date: Date): string {
  return date.toLocaleTimeString("cs-CZ", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    timeZone: PRAGUE,
  });
}

/** "od 15. 9. 2026 9:21:43 do 9:24:23 (3 min)" – the second date only when it differs. */
function formatSpan(from: Date, to: Date): string {
  const sameDay = formatDate(from) === formatDate(to);
  const minutes = Math.floor((to.getTime() - from.getTime()) / 60_000);
  const duration = minutes >= 1 ? ` (${minutes} min)` : "";
  return `od ${formatDateTimeSeconds(from)} do ${sameDay ? formatTimeSeconds(to) : formatDateTimeSeconds(to)}${duration}`;
}

/** Chronological order, files without a capture time last (stable otherwise). */
function sortByTime(attachments: Attachment[]): Attachment[] {
  return [...attachments].sort((a, b) => {
    if (!a.takenAt || !b.takenAt) return Number(!a.takenAt) - Number(!b.takenAt);
    return a.takenAt.getTime() - b.takenAt.getTime();
  });
}

/** Pure deterministic builder feeding PDF, HTML preview, and plain-text outputs. */
export function buildNoticeDocument(input: NoticeInput): NoticeDocument {
  const plate = normalizePlate(input.plate);
  const offense = offenseById(input.offense);
  const { authority, reporter } = input;
  const details = input.details?.trim();
  const vehicle = input.vehicle?.trim() || null;

  const rawSubject = plate
    ? `Podnět k zahájení řízení o přestupku – neoprávněné stání vozidla RZ ${plate}`
    : "Podnět k zahájení řízení o přestupku – neoprávněné stání vozidla";
  const subject = rawSubject.length > MAX_DATABOX_SUBJECT ? rawSubject.slice(0, MAX_DATABOX_SUBJECT) : rawSubject;

  const recipient: NoticeRecipient = {
    label: "PŘÍJEMCE",
    name: authority.name.trim(),
    office: authority.office?.trim() || DEFAULT_OFFICE,
    dataBoxId: authority.dataBoxId.trim(),
  };

  const normalizedReporter: NoticeReporter = reporter
    ? {
        anonymous: false,
        label: "OZNAMOVATEL",
        fullName: reporter.fullName.trim(),
        address: reporter.address.trim(),
        dataBoxId: reporter.dataBoxId?.trim() || null,
        email: reporter.email?.trim() || null,
      }
    : {
        anonymous: true,
        label: "OZNAMOVATEL",
        fullName: "Anonymní oznamovatel",
        address: null,
        dataBoxId: null,
        email: null,
      };

  const attachments = sortByTime(input.attachments);
  const timed = attachments.filter((a): a is Attachment & { takenAt: Date } => a.takenAt !== null);
  const first = timed[0]?.takenAt;
  const last = timed.at(-1)?.takenAt;
  const timeSpan = first && last && last > first ? formatSpan(first, last) : null;

  const lat = input.point.lat.toFixed(6);
  const lon = input.point.lon.toFixed(6);
  const gpsCoords = `${lat}, ${lon}`;
  const mapUrl = mapyComUrl(input.point);
  const gpsLabel = `${gpsCoords} (Mapy.com)`;

  const draftFacts = input.draft?.facts.trim();
  const conductParagraphs = draftFacts
    ? draftFacts
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean)
    : (() => {
        const fallback = [offense.fact, details].filter(Boolean).join(" ").trim();
        return fallback ? [fallback] : [];
      })();

  const qualification = offense.provision
    ? `Tím mohlo dojít k porušení ${offense.provision} ${TRAFFIC_ACT}.`
    : `Tím mohlo dojít k porušení pravidel zastavení a stání podle ${TRAFFIC_ACT}.`;

  const stoppingBanNote =
    offense.bans === "stopping"
      ? "Na tomto místě zákon zakazuje i zastavení vozidla, pro naplnění skutkové podstaty proto není rozhodné, jak dlouho vozidlo stálo."
      : null;

  const operatorNote =
    (input.driverPresent ? "" : "Řidič nebyl v době pořízení fotografií u vozidla. ") +
    "Pokud se řidiče nepodaří zjistit, navrhuji postupovat " +
    `vůči provozovateli vozidla podle § 125f odst. 2 písm. a) ${TRAFFIC_ACT} (neoprávněné zastavení nebo stání).`;

  const harmPoints: HarmPoint[] = (input.draft?.harm ?? [])
    .map((h) => ({ title: h.title.trim(), text: h.text.trim() }))
    .filter((h) => h.text.length > 0);

  const photos: NoticeAttachmentDoc[] = attachments.map((a) => ({
    name: a.name,
    takenAt: a.takenAt,
    takenAtFormatted: a.takenAt ? formatDateTimeSeconds(a.takenAt) : null,
    caption: a.caption?.trim() || null,
  }));

  return {
    filename: formatNoticeFilename(input.takenAt, input.plate),
    subject,
    recipient,
    reporter: normalizedReporter,
    titleBlock: {
      title: "PODNĚT K ZAHÁJENÍ ŘÍZENÍ O PŘESTUPKU Z MOCI ÚŘEDNÍ",
      subtitle: "podle § 42 zákona č. 500/2004 Sb., správní řád",
    },
    factsSection: {
      heading: "I. Popis skutkového děje",
      dateTime: formatDateTime(input.takenAt),
      timeSpan,
      address: input.address.trim(),
      gpsCoords,
      gpsLabel,
      mapUrl,
      vehicle,
      plate: plate || null,
      conductParagraphs,
    },
    legalSection: {
      heading: "II. Právní posouzení a materiální znak přestupku",
      qualification,
      stoppingBanNote,
      operatorNote,
      harmHeading: "Materiální znak přestupku (společenská škodlivost):",
      harmPoints,
    },
    evidenceSection: {
      heading: "III. Důkazní návrhy",
      photos,
      exifNote:
        timed.length > 0
          ? "Časy pořízení pocházejí z metadat EXIF (údaj DateTimeOriginal) přiložených souborů."
          : null,
      mapCoords: gpsCoords,
      mapLabel: gpsLabel,
      mapUrl,
      witnessStatement: reporter ? "V případě potřeby mohu ve věci podat svědeckou výpověď." : null,
    },
    notificationSection: reporter
      ? {
          heading: "IV. Žádost o vyrozumění",
          text: "Podle § 42 zákona č. 500/2004 Sb., správní řád žádám o vyrozumění, zda bylo řízení zahájeno, ve lhůtě 30 dnů ode dne doručení tohoto podnětu.",
        }
      : null,
    signature: {
      dateLine: `Dne ${formatDate(input.createdAt)}`,
      signerName: normalizedReporter.fullName,
      deliveryNote: reporter ? "(odesláno elektronicky prostřednictvím datové schránky)" : null,
    },
  };
}

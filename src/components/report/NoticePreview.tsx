"use client";

import type { NoticeDocument } from "@/lib/notice/document";

/**
 * Unified HTML preview rendered from `NoticeDocument`.
 * Styled as a white A4-like paper sheet at full height (no internal scroll) that remains
 * readable on light paper even when the app is in dark mode.
 */
export function NoticePreview({ doc }: { doc: NoticeDocument }) {
  const { recipient, reporter, titleBlock, factsSection, legalSection, evidenceSection, notificationSection, signature } =
    doc;

  return (
    <article
      aria-label="Náhled podnětu"
      style={{ colorScheme: "light" }}
      className="rounded-xl border border-[#e2e8f0] bg-white p-5 text-[#2d3748] shadow-sm sm:p-8"
    >
      {/* 2-column header */}
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded border border-[#e2e8f0] bg-[#e2e8f0] sm:grid-cols-2">
        <div className="bg-[#f8fafc] p-3.5 text-[13px] leading-relaxed text-[#2d3748]">
          <p className="border-b border-[#cbd5e1] pb-1 text-[11px] font-bold tracking-wide text-[#1a365d] uppercase">
            {recipient.label}
          </p>
          <p className="mt-1.5 font-bold text-[#0f172a]">{recipient.name}</p>
          <p>{recipient.office}</p>
          <p>
            ID datové schránky: <strong className="font-bold text-[#0f172a]">{recipient.dataBoxId}</strong>
          </p>
        </div>

        <div className="bg-[#f8fafc] p-3.5 text-[13px] leading-relaxed text-[#2d3748]">
          <p className="border-b border-[#cbd5e1] pb-1 text-[11px] font-bold tracking-wide text-[#1a365d] uppercase">
            {reporter.label}
          </p>
          <p className="mt-1.5 font-bold text-[#0f172a]">{reporter.fullName}</p>
          {reporter.address && <p>{reporter.address}</p>}
          {reporter.dataBoxId && (
            <p>
              ID datové schránky: <strong className="font-bold text-[#0f172a]">{reporter.dataBoxId}</strong>
            </p>
          )}
          {reporter.email && <p className="break-words">E-mail: {reporter.email}</p>}
        </div>
      </div>

      {/* Framed title band */}
      <div className="mt-5 border-y-2 border-[#0f172a] bg-[#f1f5f9] px-4 py-3 text-center">
        <h3 className="text-sm font-bold tracking-wide text-[#0f172a] sm:text-base">{titleBlock.title}</h3>
        <p className="mt-1 text-xs text-[#475569] sm:text-[13px]">{titleBlock.subtitle}</p>
      </div>

      {/* Section I */}
      <section className="mt-6">
        <h4 className="border-b border-[#cbd5e1] pb-1 text-sm font-bold text-[#0f172a] sm:text-[15px]">
          {factsSection.heading}
        </h4>
        <dl className="mt-3 grid grid-cols-1 gap-y-1.5 rounded border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2.5 text-[13px] leading-relaxed sm:grid-cols-[9.5rem_1fr] sm:gap-x-3">
          <dt className="font-semibold text-[#475569]">Datum a čas:</dt>
          <dd>{factsSection.dateTime}</dd>

          {factsSection.timeSpan && (
            <>
              <dt className="font-semibold text-[#475569]">Časové rozmezí:</dt>
              <dd>{factsSection.timeSpan}</dd>
            </>
          )}

          <dt className="font-semibold text-[#475569]">Místo:</dt>
          <dd className="break-words">{factsSection.address}</dd>

          <dt className="font-semibold text-[#475569]">Mapa/GPS:</dt>
          <dd>
            <a
              href={factsSection.mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="break-words text-[#1d4ed8] underline underline-offset-2 hover:opacity-80"
            >
              {factsSection.gpsLabel}
            </a>
          </dd>

          {factsSection.vehicle && (
            <>
              <dt className="font-semibold text-[#475569]">Vozidlo:</dt>
              <dd className="break-words">{factsSection.vehicle}</dd>
            </>
          )}

          {factsSection.plate && (
            <>
              <dt className="font-semibold text-[#475569]">RZ:</dt>
              <dd className="font-bold text-[#0f172a]">{factsSection.plate}</dd>
            </>
          )}
        </dl>

        {factsSection.conductParagraphs.length > 0 && (
          <div className="mt-3 space-y-2.5 text-sm leading-relaxed text-[#2d3748]">
            {factsSection.conductParagraphs.map((paragraph, i) => (
              <p key={i} className="whitespace-pre-line">
                {paragraph}
              </p>
            ))}
          </div>
        )}
      </section>

      {/* Section II */}
      <section className="mt-6">
        <h4 className="border-b border-[#cbd5e1] pb-1 text-sm font-bold text-[#0f172a] sm:text-[15px]">
          {legalSection.heading}
        </h4>
        <div className="mt-3 space-y-2.5 text-sm leading-relaxed text-[#2d3748]">
          <p>{legalSection.qualification}</p>
          {legalSection.stoppingBanNote && <p>{legalSection.stoppingBanNote}</p>}
          <p>{legalSection.operatorNote}</p>
        </div>

        {legalSection.harmPoints.length > 0 && (
          <div className="mt-3">
            <p className="text-sm font-bold text-[#0f172a]">{legalSection.harmHeading}</p>
            <ul className="mt-1.5 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[#2d3748]">
              {legalSection.harmPoints.map((point, i) => (
                <li key={i}>
                  {point.title ? (
                    <>
                      <strong className="font-bold text-[#0f172a]">{point.title}: </strong>
                      {point.text}
                    </>
                  ) : (
                    point.text
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Section III */}
      <section className="mt-6">
        <h4 className="border-b border-[#cbd5e1] pb-1 text-sm font-bold text-[#0f172a] sm:text-[15px]">
          {evidenceSection.heading}
        </h4>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#2d3748]">
          {evidenceSection.photos.length > 0 && (
            <li>
              <span className="font-bold text-[#0f172a]">Fotodokumentace (přiložena k datové zprávě):</span>
              <ul className="mt-1.5 list-[circle] space-y-1 pl-5">
                {evidenceSection.photos.map((photo, i) => (
                  <li key={i} className="break-words">
                    <em className="italic break-all">{photo.name}</em>
                    {photo.takenAtFormatted && ` (pořízena ${photo.takenAtFormatted})`}
                    {photo.caption && ` – ${photo.caption}`}
                  </li>
                ))}
              </ul>
              {evidenceSection.exifNote && <p className="mt-1.5 text-xs text-[#475569]">{evidenceSection.exifNote}</p>}
            </li>
          )}
          <li>
            <strong className="font-bold text-[#0f172a]">Odkaz na mapový podklad: </strong>
            <a
              href={evidenceSection.mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="break-words text-[#1d4ed8] underline underline-offset-2 hover:opacity-80"
            >
              {evidenceSection.mapLabel}
            </a>
          </li>
          {evidenceSection.witnessStatement && (
            <li className="font-bold text-[#0f172a]">{evidenceSection.witnessStatement}</li>
          )}
        </ul>
      </section>

      {/* Section IV (non-anonymous only) */}
      {notificationSection && (
        <section className="mt-6">
          <h4 className="border-b border-[#cbd5e1] pb-1 text-sm font-bold text-[#0f172a] sm:text-[15px]">
            {notificationSection.heading}
          </h4>
          <p className="mt-3 text-sm leading-relaxed text-[#2d3748]">{notificationSection.text}</p>
        </section>
      )}

      {/* 2-column signature */}
      <footer className="mt-8 flex flex-col gap-3 text-[13px] text-[#2d3748] sm:flex-row sm:items-start sm:justify-between">
        <p>{signature.dateLine}</p>
        <div className="sm:text-right">
          <p className="font-bold text-[#0f172a]">{signature.signerName}</p>
          {signature.deliveryNote && <p className="mt-0.5 text-xs text-[#64748b]">{signature.deliveryNote}</p>}
        </div>
      </footer>
    </article>
  );
}

import * as React from "react";
import { splitBoldSegments } from "@/app/lib/reportText/markdownBlocks";
import {
  FIRST_LINE_INDENT,
  markerWidth,
  type FullReportBlock,
  type FullReportDoc,
  type LpTable,
} from "@/app/lib/fullReport/model";
import styles from "./fullReport.module.css";

/** Render Full Report (model netral) ke HTML yang meniru tata letak laporan.pdf. */

function Inline({ text }: { text: string }) {
  return (
    <>
      {splitBoldSegments(text).map((seg, i) =>
        seg.bold ? <strong key={i}>{seg.text}</strong> : <React.Fragment key={i}>{seg.text}</React.Fragment>
      )}
    </>
  );
}

/** Posisi kiri teks (inline style agar tidak tertimpa aturan margin lain). */
const at = (indent: number, marker?: string): React.CSSProperties => ({
  marginLeft: `${indent}in`,
  ...(marker ? { ["--marker" as string]: `${markerWidth(marker)}in` } : {}),
});

function LpTableView({ table }: { table: LpTable }) {
  return (
    <div className={styles.lpWrap}>
      <p className={styles.lpCaption}>{table.code}</p>
      <p className={`${styles.lpCaption} ${styles.lpStrong}`}>{table.program}</p>
      <p className={`${styles.lpCaption} ${styles.lpStrong}`}>{table.subtitle}</p>
      <div className={styles.lpLayout}>
        <table className={styles.lpTable}>
          <thead>
            <tr>
              <th style={{ width: "6%" }}>NO</th>
              <th>URAIAN</th>
              <th style={{ width: "16%" }}>{table.headers.gross}</th>
              <th style={{ width: "15%" }}>{table.headers.afterDeadweight}</th>
              <th style={{ width: "16%" }}>{table.headers.net}</th>
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r, i) => {
              const strong = r.group || r.total ? styles.lpStrong : "";
              const numCls = `${styles.lpNum} ${r.total ? styles.lpStrong : ""}`;
              return (
                <tr key={i}>
                  <td className={styles.lpCenter}>{r.no ?? ""}</td>
                  <td className={strong}>{r.label}</td>
                  <td className={numCls}>{r.gross ?? ""}</td>
                  <td className={numCls}>{r.afterDeadweight ?? ""}</td>
                  <td className={numCls}>{r.net ?? ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <table className={`${styles.lpTable} ${styles.lpSummary}`}>
          <thead>
            <tr>
              <th>Perhitungan SROI</th>
              <th>Nilai</th>
            </tr>
          </thead>
          <tbody>
            {table.summary.map((s) => (
              <tr key={s.label}>
                <td>{s.label}</td>
                <td className={`${styles.lpNum} ${styles.lpStrong}`}>{s.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Block({ block }: { block: FullReportBlock }) {
  switch (block.kind) {
    case "para":
      return (
        <p
          className={styles.para}
          style={{ ...at(block.indent), textIndent: block.firstLineIndent === false ? 0 : `${FIRST_LINE_INDENT}in` }}
        >
          <Inline text={block.text} />
        </p>
      );
    case "label":
      return (
        <p
          className={`${styles.label} ${block.bold !== false ? styles.labelBold : ""}`}
          style={at(block.indent, block.marker)}
        >
          {block.marker && <span className={styles.marker}>{block.marker}</span>}
          <span>
            <Inline text={block.text} />
          </span>
        </p>
      );
    case "list":
      return (
        <ul className={styles.list} style={at(block.indent, block.marker)}>
          {block.items.map((item, i) => (
            <li key={i} className={styles.listItem}>
              <span className={styles.marker}>{block.marker}</span>
              <span>
                <Inline text={item} />
              </span>
            </li>
          ))}
        </ul>
      );
    case "calc":
      return (
        <div className={styles.calc} style={at(block.indent)}>
          {block.lines.map((line, i) => (
            <p key={i}>
              <Inline text={line} />
            </p>
          ))}
        </div>
      );
    case "lpTable":
      return <LpTableView table={block.table} />;
    case "spacer":
      return <div style={{ height: "1em" }} />;
  }
}

export function FullReportDocument({ doc }: { doc: FullReportDoc }) {
  return (
    <div className={styles.document}>
      <section className={`${styles.sheet} ${styles.cover}`}>
        <div className={styles.coverHeading}>{doc.cover.heading}</div>
        {doc.cover.titleLines.map((line) => (
          <div key={line} className={styles.coverTitle}>
            {line}
          </div>
        ))}
        {/* eslint-disable-next-line @next/next/no-img-element -- logo statis untuk cetak */}
        <img className={styles.coverLogo} src={doc.cover.logoSrc} alt="Logo Surveyor Indonesia" />
        <div className={styles.coverYear}>{doc.cover.year}</div>
      </section>

      {doc.chapters.map((chapter) => (
        <section key={chapter.label} className={styles.sheet}>
          <div className={styles.chapterHeading}>
            <p>{chapter.label}</p>
            {chapter.title && <p>{chapter.title}</p>}
          </div>
          {chapter.sections.map((section, si) => {
            const deep = (section.number ?? "").split(".").filter(Boolean).length >= 3;
            return (
              <React.Fragment key={`${section.number ?? ""}-${si}`}>
                {section.title && (
                  <h3 className={`${styles.sectionHeading} ${deep ? styles.sectionHeadingDeep : ""}`}>
                    {section.number && <span className={styles.sectionNumber}>{section.number}</span>}
                    <span>{section.title}</span>
                  </h3>
                )}
                {section.blocks.map((block, bi) => (
                  <Block key={bi} block={block} />
                ))}
              </React.Fragment>
            );
          })}
        </section>
      ))}
    </div>
  );
}

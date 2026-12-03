"use client";

import { useEffect, useState } from "react";
import { ArrowDownToLine, FileCheck2, Loader2, Printer } from "lucide-react";
import { generateScoreSheet } from "@/lib/pdf";
import { downloadBlob, formatDate } from "@/lib/utils";
import type { Match } from "@/lib/types";
import { matchResult, oversLabel, statsFor, teamById } from "@/lib/scoring";
import { Button } from "./ui/button";

export function ScoreSheet({ match }: { match: Match }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    let disposed = false;
    let objectUrl = "";
    setBusy(true);
    setError("");
    generateScoreSheet(match)
      .then((bytes) => {
        if (disposed) return;
        objectUrl = URL.createObjectURL(
          new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
        );
        setUrl(objectUrl);
      })
      .catch((error) => {
        if (!disposed)
          setError(
            error instanceof Error
              ? error.message
              : "Unable to generate score sheet.",
          );
      })
      .finally(() => {
        if (!disposed) setBusy(false);
      });
    return () => {
      disposed = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [match]);
  const download = async () => {
    if (url)
      downloadBlob(
        await (await fetch(url)).blob(),
        `${match.name.replace(/[^a-z0-9]/gi, "-")}-score-sheet.pdf`,
      );
  };
  return (
    <section className="sheet-screen">
      <div className="sheet-toolbar">
        <div className="panel-title">
          <FileCheck2 size={20} />
          <div>
            <h2>Official match score sheet</h2>
            <p>
              A4 landscape <span className="separator">/</span> Traditional
              ruled scorebook
            </p>
          </div>
        </div>
        <div className="button-group">
          <Button
            variant="outline"
            disabled={!url}
            onClick={() => {
              if (url) window.open(url, "_blank", "noopener,noreferrer");
            }}
          >
            <Printer size={16} /> Print
          </Button>
          <Button disabled={!url || busy} onClick={download}>
            <ArrowDownToLine size={16} /> Download PDF
          </Button>
        </div>
      </div>
      <div className="pdf-stage">
        {busy ? (
          <div className="pdf-loading">
            <Loader2 className="spin" size={28} />
            <h3>Preparing your score sheet</h3>
          </div>
        ) : error ? (
          <div className="empty-state" role="alert">
            <FileCheck2 size={32} />
            <h3>Export unavailable</h3>
            <p>{error}</p>
          </div>
        ) : (
          <>
            <iframe
              className="pdf-frame"
              title="Traditional cricket scorebook preview"
              src={`${url}#toolbar=0&navpanes=0&view=FitH`}
            />
            <div className="mobile-pdf-summary">
              <FileCheck2 size={32} />
              <h2>{match.name}</h2>
              <p>
                {formatDate(match.date)} · {match.venue}
              </p>
              {match.innings.map((innings, index) => {
                const stats = statsFor(match, index);
                return (
                  <div key={index}>
                    <span>{teamById(match, innings.battingTeamId).name}</span>
                    <strong>
                      {stats.runs}/{stats.wickets}{" "}
                      <small>({oversLabel(stats.balls)})</small>
                    </strong>
                  </div>
                );
              })}
              <p>{matchResult(match)}</p>
              <Button onClick={download}>
                <ArrowDownToLine size={16} /> Download score sheet
              </Button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

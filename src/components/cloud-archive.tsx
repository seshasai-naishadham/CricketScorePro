"use client";

import { useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Cloud,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useMatchStore } from "@/lib/store";
import type { Match } from "@/lib/types";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";

type ArchivedMatch = {
  id: string;
  name: string;
  venue: string;
  revision: number;
  status: string;
};

export function CloudArchive({ match }: { match?: Match }) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(false);
  const [message, setMessage] = useState("");
  const [entries, setEntries] = useState<ArchivedMatch[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const importMatch = useMatchStore((state) => state.importMatch);
  const request = async (path: string, init?: RequestInit) => {
    const response = await fetch(path, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
        ...init?.headers,
      },
      cache: "no-store",
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Archive request failed.");
    return data;
  };
  const load = async (nextPage = page) => {
    const data = await request(`/api/matches?page=${nextPage}`);
    setEntries(data.matches);
    setTotal(data.total);
    setPage(nextPage);
    setConnected(true);
  };
  const action = async (operation: () => Promise<void>) => {
    setBusy(true);
    setMessage("");
    try {
      await operation();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to connect to the archive.",
      );
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (!match) return;
    const existing = entries.find((entry) => entry.id === match.id);
    if (!existing && total > 25)
      throw new Error(
        "Find this match on its archive page before updating, or archive a new match.",
      );
    await request(existing ? `/api/matches/${match.id}` : "/api/matches", {
      method: existing ? "PUT" : "POST",
      body: JSON.stringify(
        existing ? { match, revision: existing.revision } : match,
      ),
    });
    await load(1);
    setMessage("Match archived successfully.");
  };
  return (
    <>
      <Button
        variant="outline"
        className="cloud-archive-trigger"
        onClick={() => setOpen(true)}
        title="Cloud match archive"
      >
        <Cloud size={15} />
        <span>Cloud archive</span>
      </Button>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          setOpen(value);
          if (!value) {
            setKey("");
            setConnected(false);
            setEntries([]);
            setMessage("");
          }
        }}
        title="Club match archive"
        description="Save or restore a match using your club's PostgreSQL archive."
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void action(() => load(1));
          }}
        >
          <label>
            Workspace archive key
            <input
              type="password"
              autoComplete="off"
              value={key}
              onChange={(event) => {
                setKey(event.target.value);
                setConnected(false);
              }}
              placeholder="Enter your club's archive key"
              required
            />
          </label>
          <div className="dialog-actions">
            <Button variant="outline" type="submit" disabled={busy || !key}>
              {busy ? (
                <Loader2 className="spin" size={14} />
              ) : (
                <RefreshCw size={14} />
              )}
              {connected ? "Refresh archive" : "Connect"}
            </Button>
            {connected && (
              <Button
                type="button"
                disabled={busy || !match}
                onClick={() => void action(save)}
              >
                <ArrowUpToLine size={14} />
                Save current match
              </Button>
            )}
          </div>
        </form>
        {message && (
          <p className="archive-message" role="status">
            {message}
          </p>
        )}
        {connected && (
          <div className="archive-list">
            {entries.map((entry) => (
              <div key={entry.id}>
                <span>
                  <strong>{entry.name}</strong>
                  <small>
                    {entry.venue} · revision {entry.revision}
                  </small>
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={busy}
                  title={`Restore ${entry.name}`}
                  aria-label={`Restore ${entry.name}`}
                  onClick={() =>
                    void action(async () => {
                      const data = await request(`/api/matches/${entry.id}`);
                      importMatch(data.match);
                      setMessage("Match restored to this device.");
                    })
                  }
                >
                  <ArrowDownToLine size={17} />
                </Button>
              </div>
            ))}
            {!entries.length && <p>No archived matches yet.</p>}
            {total > 25 && (
              <div className="archive-pagination">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy || page === 1}
                  onClick={() => void action(() => load(page - 1))}
                >
                  Previous
                </Button>
                <span>
                  Page {page} / {Math.ceil(total / 25)}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy || page * 25 >= total}
                  onClick={() => void action(() => load(page + 1))}
                >
                  Next
                </Button>
              </div>
            )}
          </div>
        )}
        <p className="settings-note">
          Your archive key stays in memory only and is cleared when you close
          this dialog. Local scoring never depends on the cloud.
        </p>
      </Dialog>
    </>
  );
}

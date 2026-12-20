"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Globe,
  Save,
  Settings as SettingsIcon,
  Tv,
  XCircle,
} from "lucide-react";
import { AVAILABLE_THEMES, useApp } from "@/components/providers/AppProvider";
import { InstallAppButton } from "@/components/pwa/InstallAppButton";
import type { SourceConfig } from "@/lib/db/repositories";
import type { AnimeSourceConfig } from "@/lib/db/anime-repositories";
import type { HealthCheckResult } from "@/lib/sources/types";

export default function SettingsPage() {
  const { theme, setTheme } = useApp();

  // Comic Sources
  const [sources, setSources] = useState<SourceConfig[]>([]);
  const [urlDrafts, setUrlDrafts] = useState<Record<string, string>>({});
  const [healthMap, setHealthMap] = useState<Record<string, HealthCheckResult>>({});
  const [testingId, setTestingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  // Anime Sources
  const [animeSources, setAnimeSources] = useState<AnimeSourceConfig[]>([]);
  const [animeUrlDrafts, setAnimeUrlDrafts] = useState<Record<string, string>>({});
  const [animeHealthMap, setAnimeHealthMap] = useState<Record<string, HealthCheckResult>>({});
  const [testingAnimeId, setTestingAnimeId] = useState<string | null>(null);
  const [savingAnimeId, setSavingAnimeId] = useState<string | null>(null);

  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const notify = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    fetch("/api/sources")
      .then((r) => r.json())
      .then((data: { sources: SourceConfig[] }) => {
        setSources(data.sources || []);
        const drafts: Record<string, string> = {};
        for (const s of data.sources || []) {
          drafts[s.id] = s.baseUrl;
        }
        setUrlDrafts(drafts);
      });

    fetch("/api/anime/sources")
      .then((r) => r.json())
      .then((data: { sources: AnimeSourceConfig[] }) => {
        setAnimeSources(data.sources || []);
        const drafts: Record<string, string> = {};
        for (const s of data.sources || []) {
          drafts[s.id] = s.baseUrl;
        }
        setAnimeUrlDrafts(drafts);
      });
  }, []);

  // Comic source handlers
  const handleToggle = async (src: SourceConfig) => {
    const nextEnabled = !src.enabled;
    const res = await fetch("/api/sources", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: src.id, enabled: nextEnabled }),
    });
    if (res.ok) {
      const data = (await res.json()) as { source: SourceConfig };
      setSources((prev) =>
        prev.map((s) => (s.id === src.id ? data.source : s))
      );
      notify(
        "success",
        `${src.name} ${nextEnabled ? "diaktifkan" : "dinonaktifkan"}`
      );
    }
  };

  const handleSaveUrl = async (src: SourceConfig) => {
    const baseUrl = (urlDrafts[src.id] || "").trim();
    setSavingId(src.id);
    try {
      const res = await fetch("/api/sources", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: src.id, baseUrl }),
      });
      const data = (await res.json()) as { source?: SourceConfig; error?: string };
      if (!res.ok || !data.source) {
        notify("error", data.error || "Gagal menyimpan Base URL");
        return;
      }
      setSources((prev) =>
        prev.map((s) => (s.id === src.id ? data.source! : s))
      );
      notify("success", `Base URL ${src.name} berhasil diperbarui`);
    } finally {
      setSavingId(null);
    }
  };

  const handleTest = async (id: string) => {
    setTestingId(id);
    try {
      const res = await fetch(`/api/sources/${encodeURIComponent(id)}/test`, {
        method: "POST",
      });
      if (res.ok) {
        const data = (await res.json()) as { result: HealthCheckResult };
        setHealthMap((prev) => ({ ...prev, [id]: data.result }));
      }
    } finally {
      setTestingId(null);
    }
  };

  // Anime source handlers
  const handleToggleAnime = async (src: AnimeSourceConfig) => {
    const nextEnabled = !src.enabled;
    const res = await fetch("/api/anime/sources", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: src.id, enabled: nextEnabled }),
    });
    if (res.ok) {
      const data = (await res.json()) as { source: AnimeSourceConfig };
      setAnimeSources((prev) =>
        prev.map((s) => (s.id === src.id ? data.source : s))
      );
      notify(
        "success",
        `${src.name} ${nextEnabled ? "diaktifkan" : "dinonaktifkan"}`
      );
    }
  };

  const handleSaveAnimeUrl = async (src: AnimeSourceConfig) => {
    const baseUrl = (animeUrlDrafts[src.id] || "").trim();
    setSavingAnimeId(src.id);
    try {
      const res = await fetch("/api/anime/sources", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: src.id, baseUrl }),
      });
      const data = (await res.json()) as {
        source?: AnimeSourceConfig;
        error?: string;
      };
      if (!res.ok || !data.source) {
        notify("error", data.error || "Gagal menyimpan Base URL anime");
        return;
      }
      setAnimeSources((prev) =>
        prev.map((s) => (s.id === src.id ? data.source! : s))
      );
      notify("success", `Base URL ${src.name} berhasil diperbarui`);
    } finally {
      setSavingAnimeId(null);
    }
  };

  const handleTestAnime = async (id: string) => {
    setTestingAnimeId(id);
    try {
      const res = await fetch(
        `/api/anime/sources/${encodeURIComponent(id)}/test`,
        { method: "POST" }
      );
      if (res.ok) {
        const data = (await res.json()) as { result: HealthCheckResult };
        setAnimeHealthMap((prev) => ({ ...prev, [id]: data.result }));
      }
    } finally {
      setTestingAnimeId(null);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <SettingsIcon className="h-6 w-6 text-primary" />
          Pengaturan Sumber & Tampilan
        </h1>
        <p className="text-sm text-base-content/70 mt-1">
          Kelola provider Komik & Anime aktif serta ubah Base URL kapan saja jika domain situs sumber berganti.
        </p>
      </div>

      {/* Install Android App Card */}
      <InstallAppButton variant="card" />

      {/* Anime Sources Management */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Tv className="h-5 w-5 text-primary" />
          Manajemen Sumber Anime (Sub Indo)
        </h2>

        <div className="space-y-4">
          {animeSources.map((src) => {
            const health = animeHealthMap[src.id];
            return (
              <div
                key={src.id}
                className="card bg-base-200 border border-base-300"
              >
                <div className="card-body p-4 sm:p-5 gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-base">{src.name}</h3>
                        <span className="badge badge-xs badge-success">
                          {src.language.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-xs text-base-content/70">
                        {src.description}
                      </p>
                    </div>

                    <input
                      type="checkbox"
                      className="toggle toggle-primary"
                      checked={src.enabled}
                      onChange={() => handleToggleAnime(src)}
                      aria-label={`Aktifkan ${src.name}`}
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="url"
                      value={animeUrlDrafts[src.id] ?? src.baseUrl}
                      onChange={(e) =>
                        setAnimeUrlDrafts((prev) => ({
                          ...prev,
                          [src.id]: e.target.value,
                        }))
                      }
                      placeholder="https://domain-anime.com"
                      className="input input-sm input-bordered flex-1 font-mono text-xs"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveAnimeUrl(src)}
                        disabled={savingAnimeId === src.id}
                        className="btn btn-sm btn-primary gap-1"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Simpan
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTestAnime(src.id)}
                        disabled={testingAnimeId === src.id}
                        className="btn btn-sm btn-outline gap-1"
                      >
                        <Activity
                          className={`h-3.5 w-3.5 ${
                            testingAnimeId === src.id ? "animate-pulse" : ""
                          }`}
                        />
                        Tes Koneksi
                      </button>
                    </div>
                  </div>

                  {health && (
                    <div
                      className={`text-xs flex items-center gap-1.5 ${
                        health.ok ? "text-success" : "text-error"
                      }`}
                    >
                      {health.ok ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                      ) : (
                        <XCircle className="h-4 w-4 shrink-0" />
                      )}
                      <span>
                        {health.message} ({health.latencyMs} ms)
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Comic Sources Management */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Globe className="h-5 w-5 text-primary" />
          Manajemen Sumber Komik
        </h2>

        <div className="space-y-4">
          {sources.map((src) => {
            const health = healthMap[src.id];
            return (
              <div
                key={src.id}
                className="card bg-base-200 border border-base-300"
              >
                <div className="card-body p-4 sm:p-5 gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-base">{src.name}</h3>
                        <span
                          className={`badge badge-xs ${
                            src.language === "id" ? "badge-success" : "badge-warning"
                          }`}
                        >
                          {src.language.toUpperCase()}
                        </span>
                        {src.categories.map((cat) => (
                          <span
                            key={cat}
                            className="badge badge-xs badge-ghost capitalize"
                          >
                            {cat}
                          </span>
                        ))}
                      </div>
                      <p className="text-xs text-base-content/70">
                        {src.description}
                      </p>
                    </div>

                    <input
                      type="checkbox"
                      className="toggle toggle-primary"
                      checked={src.enabled}
                      onChange={() => handleToggle(src)}
                      aria-label={`Aktifkan ${src.name}`}
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="url"
                      value={urlDrafts[src.id] ?? src.baseUrl}
                      onChange={(e) =>
                        setUrlDrafts((prev) => ({
                          ...prev,
                          [src.id]: e.target.value,
                        }))
                      }
                      placeholder="https://domain-sumber.com"
                      className="input input-sm input-bordered flex-1 font-mono text-xs"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveUrl(src)}
                        disabled={savingId === src.id}
                        className="btn btn-sm btn-primary gap-1"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Simpan
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTest(src.id)}
                        disabled={testingId === src.id}
                        className="btn btn-sm btn-outline gap-1"
                      >
                        <Activity
                          className={`h-3.5 w-3.5 ${
                            testingId === src.id ? "animate-pulse" : ""
                          }`}
                        />
                        Tes Koneksi
                      </button>
                    </div>
                  </div>

                  {health && (
                    <div
                      className={`text-xs flex items-center gap-1.5 ${
                        health.ok ? "text-success" : "text-error"
                      }`}
                    >
                      {health.ok ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                      ) : (
                        <XCircle className="h-4 w-4 shrink-0" />
                      )}
                      <span>
                        {health.message} ({health.latencyMs} ms)
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Theme Picker Section */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Tema Warna Aplikasi</h2>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {AVAILABLE_THEMES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTheme(item.id)}
              data-theme={item.id}
              className={`rounded-box p-3 border text-left transition-all bg-base-100 text-base-content ${
                theme === item.id
                  ? "border-primary ring-2 ring-primary/40"
                  : "border-base-300 hover:border-primary/50"
              }`}
            >
              <div className="font-semibold text-xs mb-2">{item.label}</div>
              <div className="flex gap-1">
                <span className="h-3 w-3 rounded-full bg-primary" />
                <span className="h-3 w-3 rounded-full bg-secondary" />
                <span className="h-3 w-3 rounded-full bg-accent" />
                <span className="h-3 w-3 rounded-full bg-neutral" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {toast && (
        <div className="toast toast-end toast-bottom z-50">
          <div
            className={`alert text-sm shadow-lg ${
              toast.type === "success" ? "alert-success" : "alert-error"
            }`}
          >
            <span>{toast.text}</span>
          </div>
        </div>
      )}
    </div>
  );
}

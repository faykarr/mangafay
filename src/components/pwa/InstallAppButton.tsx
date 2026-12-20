"use client";

import { useState } from "react";
import { CheckCircle2, Download, MoreVertical, Smartphone, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

interface InstallAppButtonProps {
  variant?: "navbar" | "card";
}

export function InstallAppButton({ variant = "navbar" }: InstallAppButtonProps) {
  const { canPromptInstall, isInstalled, triggerInstall } = useApp();
  const [showGuide, setShowGuide] = useState(false);

  const handleClick = async () => {
    if (canPromptInstall) {
      const outcome = await triggerInstall();
      if (outcome === "unavailable") {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  if (isInstalled) {
    if (variant === "card") {
      return (
        <div className="alert alert-success text-sm">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>MangaFay sudah terpasang sebagai aplikasi di perangkat ini.</span>
        </div>
      );
    }
    return null;
  }

  return (
    <>
      {variant === "navbar" ? (
        <button
          type="button"
          onClick={handleClick}
          className="btn btn-soft btn-primary btn-sm gap-1.5"
          title="Install MangaFay di Android / HP"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline text-xs">Install App</span>
        </button>
      ) : (
        <div className="card bg-base-200 border border-primary/40">
          <div className="card-body p-4 sm:p-5 flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-box bg-primary/15 text-primary shrink-0">
                <Smartphone className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="font-bold text-base">
                  Install MangaFay di Android / HP
                </h3>
                <p className="text-xs text-base-content/70">
                  Pasang sebagai aplikasi mandiri di layar utama tanpa address bar browser — lebih cepat, layar penuh, dan bebas iklan.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClick}
              className="btn btn-primary btn-sm sm:btn-md gap-2 shrink-0"
            >
              <Download className="h-4 w-4" />
              {canPromptInstall ? "Install Sekarang" : "Cara Install di Android"}
            </button>
          </div>
        </div>
      )}

      {/* Fallback Guide Modal when native prompt isn't triggered (e.g., HTTP LAN or iOS) */}
      {showGuide && (
        <div className="modal modal-open z-50" role="dialog" aria-modal="true">
          <div className="modal-box max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-primary" />
                Install MangaFay di Android
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="btn btn-ghost btn-xs btn-circle"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <p className="text-base-content/80">
                Ikuti 3 langkah cepat di <strong>Google Chrome Android</strong>:
              </p>

              <ol className="list-decimal list-inside space-y-2 text-xs sm:text-sm bg-base-200 p-3.5 rounded-box border border-base-300">
                <li>
                  Ketuk ikon menu{" "}
                  <span className="inline-flex items-center align-middle px-1 py-0.5 rounded bg-base-300">
                    <MoreVertical className="h-3.5 w-3.5" />
                  </span>{" "}
                  di pojok kanan atas Chrome.
                </li>
                <li>
                  Pilih <strong>&ldquo;Tambahkan ke layar utama&rdquo;</strong>{" "}
                  atau <strong>&ldquo;Install app&rdquo;</strong>.
                </li>
                <li>
                  Ketuk <strong>Install / Tambahkan</strong> — ikon{" "}
                  <strong>MangaFay</strong> akan langsung muncul di layar utama HP-mu!
                </li>
              </ol>

              <div className="alert alert-info text-xs py-2.5">
                <span>
                  <strong>Tips:</strong> Tombol install 1-klik otomatis aktif bila
                  aplikasi diakses lewat <strong>HTTPS</strong> (atau{" "}
                  <code>localhost</code>). Jika kamu mengakses lewat IP Wi-Fi lokal
                  (<code>http://192.168.x.x:3000</code>), gunakan menu Chrome di atas.
                </span>
              </div>
            </div>

            <div className="modal-action">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="btn btn-primary btn-sm"
              >
                Mengerti
              </button>
            </div>
          </div>
          <div
            className="modal-backdrop bg-black/60"
            onClick={() => setShowGuide(false)}
          />
        </div>
      )}
    </>
  );
}

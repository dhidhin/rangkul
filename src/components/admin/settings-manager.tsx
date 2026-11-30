"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Lock, Send, Settings } from "lucide-react";
import { apiFetch } from "@/lib/api/client-fetch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/shared/error-state";

interface WablasConfigData {
  wablas_notifications_enabled: boolean;
  critical_sla_minutes: number;
  anonymous_token_expiry_days: number;
  emergency_hotlines: {
    sapa129?: string;
    polisi?: string;
    school_bk_label?: string;
  };
  secretsStorageNote: string;
}

export function SettingsManager() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [enabled, setEnabled] = useState(true);
  const [slaMinutes, setSlaMinutes] = useState("15");
  const [expiryDays, setExpiryDays] = useState("90");
  const [sapa129, setSapa129] = useState("129");
  const [polisi, setPolisi] = useState("110");
  const [bkLabel, setBkLabel] = useState("Guru BK Piket Sekolah");
  const [secretsNote, setSecretsNote] = useState("");

  const [testPhone, setTestPhone] = useState("");
  const [testStatus, setTestStatus] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  const [reloadTick, setReloadTick] = useState(0);

  const reloadConfig = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<WablasConfigData>("/api/admin/wablas-config")
      .then((res) => {
        if (!active) return;
        setEnabled(res.data.wablas_notifications_enabled);
        setSlaMinutes(String(res.data.critical_sla_minutes));
        setExpiryDays(String(res.data.anonymous_token_expiry_days));
        setSapa129(res.data.emergency_hotlines.sapa129 ?? "129");
        setPolisi(res.data.emergency_hotlines.polisi ?? "110");
        setBkLabel(
          res.data.emergency_hotlines.school_bk_label ?? "Guru BK Piket Sekolah",
        );
        setSecretsNote(res.data.secretsStorageNote);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Gagal memuat konfigurasi.",
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    setError(null);
    try {
      await apiFetch("/api/admin/wablas-config", {
        method: "PATCH",
        body: JSON.stringify({
          wablas_notifications_enabled: enabled,
          critical_sla_minutes: Number(slaMinutes),
          anonymous_token_expiry_days: Number(expiryDays),
          emergency_hotlines: {
            sapa129,
            polisi,
            school_bk_label: bkLabel,
          },
        }),
      });
      setSaveMessage("Pengaturan operasional berhasil disimpan.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan pengaturan.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleTestWablas(e: React.FormEvent) {
    e.preventDefault();
    setTesting(true);
    setTestStatus(null);
    try {
      await apiFetch("/api/admin/wablas-test", {
        method: "POST",
        body: JSON.stringify({ phone_e164: testPhone }),
      });
      setTestStatus("Permintaan uji koneksi Wablas berhasil dikirim.");
    } catch (err) {
      setTestStatus(
        err instanceof Error ? err.message : "Uji koneksi Wablas gagal.",
      );
    } finally {
      setTesting(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (error) {
    return <ErrorState message={error} onRetry={reloadConfig} />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#142B4A]">
          Pengaturan Sistem &amp; Operasional Wablas
        </h1>
        <p className="text-sm text-[#475569]">
          Kelola parameter operasional notifikasi WhatsApp, SLA darurat, dan
          kebijakan token anonim.
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-[#BFDBFE] bg-[#EAF2FF] p-4 text-xs leading-relaxed text-[#142B4A]">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" aria-hidden="true" />
        <span>
          {secretsNote ||
            "WABLAS_TOKEN dan WABLAS_SECRET_KEY disimpan eksklusif di Supabase Edge Function Secrets dan tidak pernah dikirim ke browser."}
        </span>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Settings className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
            <span>Parameter Operasional</span>
          </CardTitle>
          <CardDescription>
            Perubahan tercatat otomatis di audit_logs.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <label className="flex items-center gap-2.5 text-sm font-medium text-[#142B4A]">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
              />
              <span>Aktifkan Pengiriman Notifikasi WhatsApp Wablas</span>
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sla-min">SLA Respons Kritis (menit)</Label>
                <Input
                  id="sla-min"
                  type="number"
                  min={5}
                  max={60}
                  value={slaMinutes}
                  onChange={(e) => setSlaMinutes(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exp-days">
                  Masa Berlaku Token Anonim (hari)
                </Label>
                <Input
                  id="exp-days"
                  type="number"
                  min={7}
                  max={365}
                  value={expiryDays}
                  onChange={(e) => setExpiryDays(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="hotline-sapa">Hotline SAPA</Label>
                <Input
                  id="hotline-sapa"
                  value={sapa129}
                  onChange={(e) => setSapa129(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hotline-polisi">Hotline Darurat</Label>
                <Input
                  id="hotline-polisi"
                  value={polisi}
                  onChange={(e) => setPolisi(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hotline-bk">Label Layanan BK Sekolah</Label>
                <Input
                  id="hotline-bk"
                  value={bkLabel}
                  onChange={(e) => setBkLabel(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              {saveMessage ? (
                <p className="flex items-center gap-1.5 text-sm text-[#16A36A]">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>{saveMessage}</span>
                </p>
              ) : (
                <span />
              )}
              <Button type="submit" disabled={saving}>
                {saving ? "Menyimpan..." : "Simpan Pengaturan"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Uji Koneksi Wablas</CardTitle>
          <CardDescription>
            Kirim pesan uji teknis ke nomor Guru BK piket melalui Edge Function
            terproteksi (diaktifkan pada Milestone 7).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleTestWablas}
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="test-phone">Nomor Tujuan Uji (E.164)</Label>
              <Input
                id="test-phone"
                placeholder="+6281234567890"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                required
              />
            </div>
            <Button type="submit" variant="navy" disabled={testing}>
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>{testing ? "Menguji..." : "Kirim Uji Wablas"}</span>
            </Button>
          </form>
          {testStatus ? (
            <p className="mt-3 text-sm text-[#475569]">{testStatus}</p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

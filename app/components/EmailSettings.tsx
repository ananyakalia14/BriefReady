"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, Mail, RefreshCw, ShieldCheck, Unlink } from "lucide-react";
import type { AutomationSettings, EmailAccount } from "../../lib/types";

const TEMPLATE_OPTIONS: Array<{ value: AutomationSettings["default_template"]; label: string }> = [
  { value: "new_project", label: "New project questionnaire" },
  { value: "presentation_modification", label: "Presentation modification questionnaire" },
  { value: "website_change", label: "Website change questionnaire" },
  { value: "scope_clarification", label: "Scope clarification questionnaire" },
  { value: "content_revision", label: "Content revision questionnaire" },
];

export default function EmailSettings({
  token,
  onNotice,
  onError,
}: {
  token: string | undefined;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [savingAuto, setSavingAuto] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [account, setAccount] = useState<EmailAccount | null>(null);
  const [inboundDomainConfigured, setInboundDomainConfigured] = useState(false);
  const [webhookConfigured, setWebhookConfigured] = useState(false);

  const [autoSettings, setAutoSettings] = useState<Partial<AutomationSettings>>({
    auto_generate_questionnaire: true,
    auto_send_enabled: false,
    require_approval: true,
    default_template: "new_project",
    response_delay_minutes: 0,
  });

  async function loadAll() {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [statusRes, autoRes] = await Promise.all([
        fetch("/api/integrations/gmail/status", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        }),
        fetch("/api/settings/automation", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        }),
      ]);
      if (statusRes.ok) {
        const data = await statusRes.json();
        setConfigured(Boolean(data.configured));
        setAccount(data.account || null);
        setInboundDomainConfigured(Boolean(data.inboundDomainConfigured));
        setWebhookConfigured(Boolean(data.webhookConfigured));
      }
      if (autoRes.ok) {
        const autoData = await autoRes.json();
        if (autoData.settings) setAutoSettings(autoData.settings);
      }
    } catch {
      setConfigured(false);
      setAccount(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, [token]);

  async function connectGmail() {
    if (!token) return;
    setBusy(true);
    onError("");
    try {
      const res = await fetch("/api/integrations/gmail/connect", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || "Could not start Google OAuth.");
      window.location.href = data.url;
    } catch (e) {
      onError(e instanceof Error ? e.message : "Could not connect Gmail.");
      setBusy(false);
    }
  }

  async function disconnectGmail() {
    if (!token || !confirm("Disconnect your Gmail account? Outgoing emails will stop until reconnected.")) return;
    setBusy(true);
    onError("");
    try {
      const res = await fetch("/api/integrations/gmail/disconnect", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not disconnect Gmail.");
      onNotice("Gmail disconnected and stored token cleared.");
      await loadAll();
    } catch (e) {
      onError(e instanceof Error ? e.message : "Disconnect failed.");
    } finally {
      setBusy(false);
    }
  }

  async function saveAutomation() {
    if (!token) return;
    setSavingAuto(true);
    onError("");
    try {
      const res = await fetch("/api/settings/automation", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(autoSettings),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save automation settings.");
      setAutoSettings(data.settings);
      onNotice("Email automation settings saved.");
    } catch (e) {
      onError(e instanceof Error ? e.message : "Save failed.");
    } finally {
      setSavingAuto(false);
    }
  }

  const status = account?.connection_status || "disconnected";
  const statusLabel =
    status === "connected"
      ? "Connected"
      : status === "needs_reauth"
        ? "Reauthorization required"
        : "Not connected";
  const statusClass =
    status === "connected" ? "confirmed" : status === "needs_reauth" ? "unclear" : "missing";

  return (
    <>
      <section className="panel" style={{ marginTop: 18 }}>
        <div className="sectionhead" style={{ marginTop: 0 }}>
          <div>
            <h2>Email integration (Gmail OAuth)</h2>
            <p className="muted small">
              Connect your own Gmail account to send emails and sync your inbox using{" "}
              <code>gmail.send</code> and <code>gmail.readonly</code>. No Gmail passwords are ever stored.
            </p>
          </div>
          <button className="secondary" disabled={loading || busy} onClick={() => void loadAll()}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>

        {!token ? (
          <p className="muted small">Sign in to a connected Supabase workspace to link your Gmail account.</p>
        ) : loading ? (
          <p className="muted small">Checking Gmail connection status…</p>
        ) : (
          <>
            <div className="settingrow">
              <div>
                <b>Gmail sending account</b>
                <p>
                  {status === "connected" && account?.email_address
                    ? account.email_address
                    : status === "needs_reauth" && account?.email_address
                      ? `${account.email_address} — Authorization expired. Reconnect to resume sending.`
                      : configured
                        ? "No Gmail account linked to your BriefReady user yet."
                        : "Server OAuth variables are not configured yet (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI, TOKEN_ENCRYPTION_KEY)."}
                </p>
                {account?.last_synced_at && (
                  <p className="small muted">
                    Last synchronized: {new Date(account.last_synced_at).toLocaleString()}
                  </p>
                )}
              </div>
              <div className="actions" style={{ marginTop: 0 }}>
                <span className={`status ${statusClass}`}>
                  <span className="dot" />
                  {statusLabel}
                </span>
                {status === "connected" ? (
                  <button className="secondary" disabled={busy} onClick={() => void disconnectGmail()}>
                    <Unlink size={14} /> Disconnect
                  </button>
                ) : (
                  <button
                    className="primary"
                    disabled={busy || !configured}
                    onClick={() => void connectGmail()}
                  >
                    <Mail size={15} /> {status === "needs_reauth" ? "Reconnect Gmail" : "Connect Gmail"}
                  </button>
                )}
              </div>
            </div>

            <div className="settingrow">
              <div>
                <b>Resend inbound routing (free quota: 3,000/mo · 100/day)</b>
                <p>
                  Conversation-specific Reply-To aliases route replies into your isolated BriefReady inbox.
                </p>
              </div>
              <span className={`status ${inboundDomainConfigured && webhookConfigured ? "confirmed" : "unclear"}`}>
                {inboundDomainConfigured && webhookConfigured ? "Ready" : "Awaiting env vars"}
              </span>
            </div>

            <div className="privacy" style={{ marginTop: 14 }}>
              <AlertTriangle size={16} />
              <span>
                <b>Google Testing-mode note (₹0 / no verified domain):</b> External OAuth refresh tokens for{" "}
                <code>gmail.send</code> / <code>gmail.readonly</code> expire after <b>7 days</b> (up to 100 test users).
                If you connected Gmail before inbox sync was added, click <b>Disconnect → Connect Gmail</b> once to grant inbox read permission.
              </span>
            </div>

            <div className="privacy" style={{ marginTop: 10 }}>
              {status === "connected" ? <CheckCircle2 size={16} /> : <ShieldCheck size={16} />}
              <span>
                Refresh tokens are AES-256-GCM encrypted at rest, hidden from browser queries, and never stored in{" "}
                <code>localStorage</code>.
              </span>
            </div>
          </>
        )}
      </section>

      {token && !loading && (
        <section className="panel" style={{ marginTop: 18 }}>
          <div className="sectionhead" style={{ marginTop: 0 }}>
            <div>
              <h2>Email automation policy</h2>
              <p className="muted small">
                Control how BriefReady prepares and sends questionnaires for incoming client emails.
              </p>
            </div>
          </div>

          <div className="settingrow">
            <div>
              <b>Automatic questionnaire generation</b>
              <p>Classify incoming requests and prepare tailored clarification questions automatically.</p>
            </div>
            <input
              type="checkbox"
              aria-label="Automatic questionnaire generation"
              checked={Boolean(autoSettings.auto_generate_questionnaire)}
              onChange={(e) =>
                setAutoSettings({ ...autoSettings, auto_generate_questionnaire: e.target.checked })
              }
            />
          </div>

          <div className="settingrow">
            <div>
              <b>Require approval before sending (recommended)</b>
              <p>Always keep prepared questionnaires in Awaiting Approval until you review and click Send.</p>
            </div>
            <input
              type="checkbox"
              aria-label="Require approval before sending"
              checked={Boolean(autoSettings.require_approval)}
              onChange={(e) =>
                setAutoSettings({ ...autoSettings, require_approval: e.target.checked })
              }
            />
          </div>

          <div className="settingrow">
            <div>
              <b>Automatic sending</b>
              <p>
                Only sends when approval is OFF, message is non-spam, ownership is verified, and no duplicate was sent.
              </p>
            </div>
            <input
              type="checkbox"
              aria-label="Automatic sending"
              checked={Boolean(autoSettings.auto_send_enabled)}
              onChange={(e) =>
                setAutoSettings({ ...autoSettings, auto_send_enabled: e.target.checked })
              }
            />
          </div>

          {autoSettings.auto_send_enabled && !autoSettings.require_approval && (
            <div className="error" style={{ marginTop: 12 }}>
              <AlertTriangle size={16} />
              <span>
                Automatic sending is active without manual approval. Spam, duplicates, and ambiguous messages remain blocked.
              </span>
            </div>
          )}

          <div className="two" style={{ marginTop: 16 }}>
            <label>
              Default questionnaire template
              <select
                className="select-input"
                value={autoSettings.default_template || "new_project"}
                onChange={(e) =>
                  setAutoSettings({
                    ...autoSettings,
                    default_template: e.target.value as AutomationSettings["default_template"],
                  })
                }
              >
                {TEMPLATE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Response delay preference (minutes)
              <input
                type="number"
                min={0}
                max={1440}
                value={autoSettings.response_delay_minutes ?? 0}
                onChange={(e) =>
                  setAutoSettings({
                    ...autoSettings,
                    response_delay_minutes: Math.max(0, Math.min(1440, Number(e.target.value) || 0)),
                  })
                }
              />
            </label>
          </div>
          <p className="small muted" style={{ marginTop: -10, marginBottom: 14 }}>
            Note: On Vercel Hobby (₹0 tier), no persistent background worker runs; delay preferences are recorded without adding paid queue infrastructure.
          </p>

          <button className="primary" disabled={savingAuto} onClick={() => void saveAutomation()}>
            <Check size={16} /> {savingAuto ? "Saving…" : "Save automation settings"}
          </button>
        </section>
      )}
    </>
  );
}

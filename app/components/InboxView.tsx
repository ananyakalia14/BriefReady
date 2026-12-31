"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  ExternalLink,
  Mail,
  Plus,
  RefreshCw,
  Send,
  FileSearch2,
  UserPlus,
  X,
} from "lucide-react";
import type {
  AutomationEvent,
  ClientRecord,
  ConversationRecord,
  ConversationStatus,
  MessageRecord,
  Project,
} from "../../lib/types";

type ConversationWithClient = ConversationRecord & {
  br_clients?: { id: string; name: string; email: string } | Array<{ id: string; name: string; email: string }>;
};

const STATUS_LABELS: Record<ConversationStatus, string> = {
  new_inquiry: "New Inquiry",
  questionnaire_prepared: "Questionnaire Prepared",
  awaiting_approval: "Awaiting Approval",
  questionnaire_sent: "Questionnaire Sent",
  awaiting_client_reply: "Awaiting Client Reply",
  client_replied: "Client Replied",
  in_progress: "In Progress",
  completed: "Completed",
  archived: "Archived",
};

function statusTone(status: string): string {
  if (status === "completed" || status === "sent" || status === "received") return "confirmed";
  if (status === "awaiting_approval" || status === "client_replied" || status === "retryable_failed") return "unclear";
  if (status === "failed") return "missing";
  return "unclear";
}

function clientInfo(conv: ConversationWithClient | null) {
  if (!conv?.br_clients) return null;
  return Array.isArray(conv.br_clients) ? conv.br_clients[0] : conv.br_clients;
}

export default function InboxView({
  token,
  projects,
  onNotice,
  onError,
  onGoSettings,
  onPromoteToProject,
  onOpenProject,
}: {
  token: string | undefined;
  projects: Project[];
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
  onGoSettings: () => void;
  onPromoteToProject: (payload: {
    conversationId: string;
    title: string;
    client_name: string;
    client_email: string;
    original: string;
  }) => Promise<void>;
  onOpenProject: (projectId: string) => void;
}) {
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [conversations, setConversations] = useState<ConversationWithClient[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [events, setEvents] = useState<AutomationEvent[]>([]);
  const [filter, setFilter] = useState<"all" | "inbound" | "outbound" | "awaiting_approval" | "client_replied">("all");
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [inboundDomain, setInboundDomain] = useState<string | null>(null);

  const [showNewClient, setShowNewClient] = useState(false);
  const [newClient, setNewClient] = useState({ name: "", email: "" });

  const [showNewConv, setShowNewConv] = useState(false);
  const [newConv, setNewConv] = useState({ client_id: "", project_id: "", subject: "" });

  const [replyText, setReplyText] = useState("");
  const [draftKey, setDraftKey] = useState(() => `send:${Date.now()}`);
  const [manualComposeUrl, setManualComposeUrl] = useState("");
  const [preparedDraft, setPreparedDraft] = useState<{
    subject: string;
    body_text: string;
    templateLabel: string;
    classificationKind: string;
  } | null>(null);

  const selectedConv = useMemo(
    () => conversations.find((c) => c.id === selectedId) || null,
    [conversations, selectedId]
  );

  async function loadLists() {
    if (!token) return;
    setLoading(true);
    try {
      const [cRes, convRes, statusRes] = await Promise.all([
        fetch("/api/clients", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }),
        fetch("/api/conversations", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }),
        fetch("/api/integrations/gmail/status", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }),
      ]);
      if (statusRes.ok) {
        const sData = await statusRes.json();
        setInboundDomain(typeof sData.inboundDomain === "string" ? sData.inboundDomain : null);
      }
      if (cRes.ok) {
        const cData = await cRes.json();
        setClients(cData.clients || []);
      }
      if (convRes.ok) {
        const convData = await convRes.json();
        const list = (convData.conversations || []) as ConversationWithClient[];
        setConversations(list);
        if (!selectedId && list.length) setSelectedId(list[0].id);
      }
    } catch {
      onError("Could not load inbox data. Ensure database migrations 003–005 are applied.");
    } finally {
      setLoading(false);
    }
  }

  async function loadConversation(id: string) {
    if (!token) return;
    try {
      const res = await fetch(`/api/conversations/${encodeURIComponent(id)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      setMessages(data.messages || []);
      setEvents(data.events || []);
    } catch {
      onError("Failed to load conversation messages.");
    }
  }

  useEffect(() => {
    void loadLists();
  }, [token]);

  useEffect(() => {
    setPreparedDraft(null);
    setManualComposeUrl("");
    setReplyText("");
    setDraftKey(`send:${crypto.randomUUID()}`);
    if (selectedId) void loadConversation(selectedId);
    else {
      setMessages([]);
      setEvents([]);
    }
  }, [selectedId]);

  const filteredConversations = useMemo(() => {
    if (filter === "awaiting_approval") return conversations.filter((c) => c.status === "awaiting_approval");
    if (filter === "client_replied") return conversations.filter((c) => c.status === "client_replied");
    return conversations;
  }, [conversations, filter]);

  const filteredMessages = useMemo(() => {
    if (filter === "inbound") return messages.filter((m) => m.direction === "inbound");
    if (filter === "outbound") return messages.filter((m) => m.direction === "outbound");
    return messages;
  }, [messages, filter]);

  async function addClient() {
    if (!token) return;
    setBusy(true);
    onError("");
    try {
      const res = await fetch("/api/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(newClient),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create client.");
      setClients([data.client, ...clients]);
      setNewConv({ ...newConv, client_id: data.client.id });
      setNewClient({ name: "", email: "" });
      setShowNewClient(false);
      onNotice("Client created in your private workspace.");
    } catch (e) {
      onError(e instanceof Error ? e.message : "Failed to add client.");
    } finally {
      setBusy(false);
    }
  }

  async function addConversation() {
    if (!token) return;
    setBusy(true);
    onError("");
    try {
      const res = await fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          client_id: newConv.client_id,
          project_id: newConv.project_id || null,
          subject: newConv.subject,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create conversation.");
      setNewConv({ client_id: "", project_id: "", subject: "" });
      setShowNewConv(false);
      await loadLists();
      setSelectedId(data.conversation.id);
      onNotice("Conversation created with a unique Resend Reply-To alias.");
    } catch (e) {
      onError(e instanceof Error ? e.message : "Failed to create conversation.");
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(status: ConversationStatus) {
    if (!token || !selectedId) return;
    try {
      const res = await fetch(`/api/conversations/${encodeURIComponent(selectedId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Could not update status.");
      setConversations((prev) => prev.map((c) => (c.id === selectedId ? { ...c, status } : c)));
      onNotice(`Status updated to ${STATUS_LABELS[status]}.`);
    } catch (e) {
      onError(e instanceof Error ? e.message : "Update failed.");
    }
  }

  async function sendMessage(opts?: { subject?: string; body_text?: string; approveQuestionnaire?: boolean }) {
    if (!token || !selectedId) return;
    const text = opts?.body_text ?? replyText;
    if (!text.trim()) return;
    setBusy(true);
    onError("");
    setManualComposeUrl("");
    try {
      const endpoint = opts?.approveQuestionnaire
        ? "/api/communications/prepare-questionnaire"
        : "/api/communications/send";
      const payload = opts?.approveQuestionnaire
        ? {
            conversation_id: selectedId,
            approve_and_send: true,
            subject: opts.subject,
            body_text: text,
          }
        : {
            conversation_id: selectedId,
            subject: opts?.subject,
            body_text: text,
            idempotency_key: draftKey,
          };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.manualComposeUrl) setManualComposeUrl(data.manualComposeUrl);
        throw new Error(data.error || "Email send failed.");
      }
      setReplyText("");
      setPreparedDraft(null);
      setDraftKey(`send:${crypto.randomUUID()}`);
      onNotice(data.duplicate ? "Already sent (duplicate prevented)." : "Email sent from your connected Gmail!");
      await loadConversation(selectedId);
      await loadLists();
    } catch (e) {
      onError(e instanceof Error ? e.message : "Send failed.");
    } finally {
      setBusy(false);
    }
  }

  async function prepareQuestionnaire() {
    if (!token || !selectedId) return;
    setBusy(true);
    onError("");
    setManualComposeUrl("");
    try {
      const res = await fetch("/api/communications/prepare-questionnaire", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ conversation_id: selectedId }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.manualComposeUrl) setManualComposeUrl(data.manualComposeUrl);
        throw new Error(data.error || "Could not prepare questionnaire.");
      }
      if (data.status === "sent") {
        onNotice("Automatic mode sent the questionnaire via your Gmail!");
        await loadConversation(selectedId);
        await loadLists();
      } else if (data.status === "awaiting_approval" && data.draft) {
        setPreparedDraft({
          subject: data.draft.subject,
          body_text: data.draft.body_text,
          templateLabel: data.templateLabel || data.templateKey,
          classificationKind: data.classification?.kind || "inquiry",
        });
        onNotice("Questionnaire draft ready for your approval.");
        await loadConversation(selectedId);
        await loadLists();
      } else {
        onNotice(data.reason || `Policy result: ${data.status}`);
      }
    } catch (e) {
      onError(e instanceof Error ? e.message : "Preparation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function syncGmailInbox() {
    if (!token) return;
    setSyncing(true);
    onError("");
    try {
      const res = await fetch("/api/integrations/gmail/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ maxResults: 15 }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gmail inbox sync failed.");
      }
      onNotice(
        data.importedCount > 0
          ? `Synced Gmail inbox: imported ${data.importedCount} new email(s) (${data.skippedDuplicates} already synced).`
          : `Gmail inbox is up to date (checked ${data.totalChecked} recent email(s)).`
      );
      await loadLists();
      if (selectedId) await loadConversation(selectedId);
    } catch (e) {
      onError(e instanceof Error ? e.message : "Gmail sync failed.");
    } finally {
      setSyncing(false);
    }
  }

  async function moveToProject() {
    if (!selectedConv) return;
    const info = clientInfo(selectedConv);
    const inboundBodies = messages
      .filter((m) => m.direction === "inbound" && m.body_text.trim())
      .map((m) => m.body_text.trim());
    const combinedOriginal = (
      inboundBodies.length
        ? inboundBodies.join("\n\n---\n\n")
        : selectedConv.subject
    ).slice(0, 12000);
    const safeOriginal =
      combinedOriginal.length >= 10
        ? combinedOriginal
        : `${selectedConv.subject}: ${combinedOriginal}`.padEnd(12, ".");

    setBusy(true);
    onError("");
    try {
      await onPromoteToProject({
        conversationId: selectedConv.id,
        title: selectedConv.subject.slice(0, 160),
        client_name: info?.name || "",
        client_email: info?.email || "",
        original: safeOriginal,
      });
    } catch (e) {
      onError(e instanceof Error ? e.message : "Could not move conversation to a project.");
    } finally {
      setBusy(false);
    }
  }

  async function copy(val: string) {
    try {
      await navigator.clipboard.writeText(val);
      onNotice("Copied to clipboard.");
    } catch {
      onError("Clipboard unavailable.");
    }
  }

  if (!token) {
    return (
      <section className="panel empty">
        <Mail size={34} />
        <h3>Sign in to use your private Client Inbox</h3>
        <p className="muted">Multi-user email routing and Gmail OAuth require a connected Supabase account.</p>
      </section>
    );
  }

  return (
    <div className="inbox-wrap">
      <div className="heading">
        <div>
          <div className="eyebrow">CLIENT COMMUNICATIONS</div>
          <h1>Email Inbox</h1>
          <p>Isolated per-user client conversations, unique Resend Reply-To aliases, and questionnaire automation.</p>
        </div>
        <div className="actions" style={{ marginTop: 0 }}>
          <button className="primary" disabled={syncing || loading} onClick={() => void syncGmailInbox()}>
            <RefreshCw size={15} /> {syncing ? "Syncing Gmail…" : "Sync Gmail inbox"}
          </button>
          <button className="secondary" onClick={() => setShowNewClient(!showNewClient)}>
            <UserPlus size={15} /> Add client
          </button>
          <button className="secondary" onClick={() => setShowNewConv(!showNewConv)}>
            <Plus size={16} /> New conversation
          </button>
          <button className="secondary" disabled={loading} onClick={() => void loadLists()} aria-label="Refresh inbox">
            <RefreshCw size={15} />
          </button>
        </div>
      </div>

      {showNewClient && (
        <section className="panel manual-reply">
          <div className="sectionhead" style={{ marginTop: 0 }}>
            <h3>Add private client</h3>
            <button className="iconbtn" onClick={() => setShowNewClient(false)}>
              <X size={15} />
            </button>
          </div>
          <div className="two">
            <label>
              Client name
              <input
                value={newClient.name}
                onChange={(e) => setNewClient({ ...newClient, name: e.target.value })}
                placeholder="e.g. Acme Studio"
              />
            </label>
            <label>
              Client email
              <input
                type="email"
                value={newClient.email}
                onChange={(e) => setNewClient({ ...newClient, email: e.target.value })}
                placeholder="client@example.com"
              />
            </label>
          </div>
          <button className="primary" disabled={busy || !newClient.name.trim() || !newClient.email.trim()} onClick={() => void addClient()}>
            Save client
          </button>
        </section>
      )}

      {showNewConv && (
        <section className="panel manual-reply">
          <div className="sectionhead" style={{ marginTop: 0 }}>
            <h3>Start client conversation</h3>
            <button className="iconbtn" onClick={() => setShowNewConv(false)}>
              <X size={15} />
            </button>
          </div>
          {clients.length === 0 ? (
            <p className="muted small">Add a client first using the button above.</p>
          ) : (
            <>
              <div className="two">
                <label>
                  Client
                  <select
                    className="select-input"
                    value={newConv.client_id}
                    onChange={(e) => setNewConv({ ...newConv, client_id: e.target.value })}
                  >
                    <option value="">Select client…</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.email})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Link project (optional)
                  <select
                    className="select-input"
                    value={newConv.project_id}
                    onChange={(e) => setNewConv({ ...newConv, project_id: e.target.value })}
                  >
                    <option value="">No linked project</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                Subject
                <input
                  value={newConv.subject}
                  onChange={(e) => setNewConv({ ...newConv, subject: e.target.value })}
                  placeholder="e.g. Presentation Modifications"
                />
              </label>
              <button
                className="primary"
                disabled={busy || !newConv.client_id || !newConv.subject.trim()}
                onClick={() => void addConversation()}
              >
                Create conversation
              </button>
            </>
          )}
        </section>
      )}

      <div className="inbox-filters">
        {(
          [
            ["all", "All"],
            ["inbound", "Inbound"],
            ["outbound", "Outbound"],
            ["awaiting_approval", "Awaiting Approval"],
            ["client_replied", "Client Replied"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            className={filter === id ? "status-pick active confirmed" : "status-pick"}
            onClick={() => setFilter(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="inbox-grid">
        <aside className="panel inbox-list">
          <div className="sectionhead" style={{ marginTop: 0 }}>
            <h3>Conversations</h3>
            <span className="small muted">{filteredConversations.length}</span>
          </div>
          {filteredConversations.length === 0 ? (
            <p className="muted small">No conversations yet. Create one to generate a unique Reply-To alias.</p>
          ) : (
            filteredConversations.map((c) => {
              const info = clientInfo(c);
              return (
                <button
                  key={c.id}
                  className={"inbox-item" + (c.id === selectedId ? " active" : "")}
                  onClick={() => setSelectedId(c.id)}
                >
                  <div className="pointtop">
                    <b>{c.subject}</b>
                    <span className={`status ${statusTone(c.status)}`}>{STATUS_LABELS[c.status]}</span>
                  </div>
                  <p className="small muted">{info ? `${info.name} · ${info.email}` : "Client"}</p>
                  <small className="muted">{new Date(c.last_message_at).toLocaleString()}</small>
                </button>
              );
            })
          )}
        </aside>

        <section className="panel inbox-detail">
          {!selectedConv ? (
            <div className="empty" style={{ border: 0 }}>
              <Mail size={32} />
              <h3>Select a conversation</h3>
              <p className="small muted">View message history, prepare questionnaires, or reply via Gmail.</p>
            </div>
          ) : (
            <>
              <div className="inbox-detail__head">
                <div>
                  <h2>{selectedConv.subject}</h2>
                  <p className="small muted">
                    {clientInfo(selectedConv)?.name} · {clientInfo(selectedConv)?.email}
                  </p>
                </div>
                <select
                  className="select-input select-compact"
                  value={selectedConv.status}
                  onChange={(e) => void updateStatus(e.target.value as ConversationStatus)}
                >
                  {Object.entries(STATUS_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="alias-bar">
                <span className="small muted">Reply-To alias:</span>
                <code>
                  {inboundDomain
                    ? `${selectedConv.inbound_alias_token.slice(0, 10)}…@${inboundDomain}`
                    : `${selectedConv.inbound_alias_token.slice(0, 12)}…`}
                </code>
                <button
                  className="textbtn"
                  onClick={() =>
                    void copy(
                      inboundDomain
                        ? `${selectedConv.inbound_alias_token}@${inboundDomain}`
                        : selectedConv.inbound_alias_token
                    )
                  }
                >
                  <Copy size={13} /> {inboundDomain ? "Copy address" : "Copy token"}
                </button>
                {selectedConv.project_id ? (
                  <button
                    className="primary"
                    style={{ marginLeft: "auto", padding: "7px 14px", fontSize: 12 }}
                    onClick={() => onOpenProject(selectedConv.project_id!)}
                  >
                    Open linked project →
                  </button>
                ) : (
                  <button
                    className="primary"
                    disabled={busy}
                    style={{ marginLeft: "auto", padding: "7px 14px", fontSize: 12 }}
                    onClick={() => void moveToProject()}
                  >
                    <FileSearch2 size={14} /> {busy ? "Creating…" : "Move to Project & Analyze →"}
                  </button>
                )}
                <button className="secondary" disabled={busy} onClick={() => void prepareQuestionnaire()}>
                  <Mail size={14} /> Email draft
                </button>
              </div>

              {manualComposeUrl && (
                <div className="outcome-banner outcome-banner--unclear">
                  <AlertCircle size={16} />
                  <span>Gmail sending unavailable. Reconnect in Settings or send manually via Gmail.</span>
                  <button className="secondary" onClick={onGoSettings}>
                    Settings
                  </button>
                  <a className="primary" href={manualComposeUrl} target="_blank" rel="noreferrer">
                    Open Gmail <ExternalLink size={14} />
                  </a>
                </div>
              )}

              {preparedDraft && (
                <div className="manual-reply">
                  <div className="sectionhead" style={{ marginTop: 0 }}>
                    <div>
                      <h3>Approval draft — {preparedDraft.templateLabel}</h3>
                      <p className="small muted">Classified as: {preparedDraft.classificationKind}</p>
                    </div>
                    <button className="iconbtn" onClick={() => setPreparedDraft(null)}>
                      <X size={15} />
                    </button>
                  </div>
                  <label>
                    Subject
                    <input
                      value={preparedDraft.subject}
                      onChange={(e) => setPreparedDraft({ ...preparedDraft, subject: e.target.value })}
                    />
                  </label>
                  <label>
                    Email body
                    <textarea
                      rows={8}
                      value={preparedDraft.body_text}
                      onChange={(e) => setPreparedDraft({ ...preparedDraft, body_text: e.target.value })}
                    />
                  </label>
                  <div className="actions">
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() =>
                        void sendMessage({
                          subject: preparedDraft.subject,
                          body_text: preparedDraft.body_text,
                          approveQuestionnaire: true,
                        })
                      }
                    >
                      <CheckCircle2 size={15} /> Approve & send via Gmail
                    </button>
                    <button className="secondary" onClick={() => void copy(preparedDraft.body_text)}>
                      <Copy size={14} /> Copy text
                    </button>
                  </div>
                </div>
              )}

              <div className="thread-list">
                {filteredMessages.length === 0 ? (
                  <p className="muted small">No messages matching this filter yet.</p>
                ) : (
                  filteredMessages.map((m) => (
                    <article
                      key={m.id}
                      className={"msg-card " + (m.direction === "outbound" ? "msg-outbound" : "msg-inbound")}
                    >
                      <div className="pointtop">
                        <span className="small">
                          <b>{m.direction === "outbound" ? "You (Gmail)" : m.sender_email}</b> → {m.recipient_email}
                        </span>
                        <span className={`status ${statusTone(m.delivery_status)}`}>{m.delivery_status}</span>
                      </div>
                      <p className="msg-body">{m.body_text || "(No plain-text body)"}</p>
                      <small className="muted">{new Date(m.created_at).toLocaleString()}</small>
                    </article>
                  ))
                )}
              </div>

              <div className="reply-composer">
                <textarea
                  rows={3}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write a reply to send from your connected Gmail…"
                />
                <div className="actions" style={{ marginTop: 8 }}>
                  <button
                    className="primary"
                    disabled={busy || !replyText.trim()}
                    onClick={() => void sendMessage()}
                  >
                    <Send size={15} /> {busy ? "Sending…" : "Send via Gmail"}
                  </button>
                </div>
              </div>

              {events.length > 0 && (
                <div className="events-log">
                  <h4>Automation history ({events.length})</h4>
                  {events.slice(0, 8).map((ev) => (
                    <div key={ev.id} className="event-row">
                      <span className="small">
                        <b>{ev.event_type}</b> · {ev.event_status}
                        {ev.error_message ? ` — ${ev.error_message}` : ""}
                      </span>
                      <small className="muted">{new Date(ev.created_at).toLocaleTimeString()}</small>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

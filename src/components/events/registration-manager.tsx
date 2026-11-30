"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import type { ChurchEvent } from "@/lib/church-events";
import { filterRegistrations, registrationCsvFilename, registrationsCsv, type AttendeeRegistration, type RegistrationFilter } from "@/lib/registration-export";

type Registration = AttendeeRegistration & {
  email_status: "pending" | "sending" | "sent" | "failed" | "cancelled" | "review" | null;
  confirmation_sent_at: string | null;
};

type RegistrationList = {
  registrations: Registration[];
  managementReady: boolean;
  emailConfigured: boolean;
};

type Mutation =
  | { action: "attendance"; attended: boolean }
  | { action: "details"; name: string; email: string }
  | { action: "cancel" | "restore" };

class RegistrationError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function requestJson<T>(url: string, signal: AbortSignal, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, signal, credentials: "same-origin", cache: "no-store" });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new RegistrationError(result.error ?? "The request could not be completed.", response.status);
  return result as T;
}

function confirmationLabel(status: Registration["email_status"]) {
  switch (status) {
    case "sent": return "Confirmation sent";
    case "sending": return "Confirmation being sent";
    case "failed": return "Confirmation needs retry";
    case "review": return "Confirmation status needs review";
    case "cancelled": return "Confirmation cancelled";
    default: return "Confirmation not sent";
  }
}

export function RegistrationManager({ event, onClose, onSessionExpired }: {
  event: ChurchEvent;
  onClose: () => void;
  onSessionExpired: () => void;
}) {
  const [data, setData] = useState<RegistrationList | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<{ id: string; action: string } | null>(null);
  const [filter, setFilter] = useState<RegistrationFilter>("active");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string; email: string } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [observedTime, setObservedTime] = useState<number | null>(null);
  const lifetime = useRef<AbortController | null>(null);
  const inFlight = useRef(false);
  const endpoint = `/api/admin/events/${event.id}/registrations`;

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    requestJson<RegistrationList>(endpoint, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) { setData(result); setObservedTime(Date.now()); }
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        if (reason instanceof RegistrationError && reason.status === 401) {
          setData(null); onSessionExpired();
        } else {
          setError(reason instanceof Error ? reason.message : "Unable to load registrations.");
        }
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [endpoint, onSessionExpired]);

  function reportError(reason: unknown, signal: AbortSignal) {
    if (signal.aborted) return;
    if (reason instanceof RegistrationError && reason.status === 401) {
      setData(null); setEditing(null); onSessionExpired();
      return;
    }
    setError(reason instanceof Error ? reason.message : "The request could not be completed.");
  }

  async function refresh() {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || inFlight.current) return;
    inFlight.current = true;
    setLoading(true); setError(""); setNotice(""); setEditing(null);
    try {
      const result = await requestJson<RegistrationList>(endpoint, signal);
      if (!signal.aborted) { setData(result); setObservedTime(Date.now()); }
    } catch (reason) { reportError(reason, signal); }
    finally {
      inFlight.current = false;
      if (!signal.aborted) setLoading(false);
    }
  }

  async function updateRegistration(registrationId: string, mutation: Mutation, successMessage: string) {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || inFlight.current) return;
    inFlight.current = true;
    setBusy({ id: registrationId, action: mutation.action }); setError(""); setNotice("");
    try {
      await requestJson(endpoint, signal, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registrationId, ...mutation }),
      });
      if (signal.aborted) return;
      setNotice(successMessage); setEditing(null); setData(null);
      const result = await requestJson<RegistrationList>(endpoint, signal);
      if (!signal.aborted) setData(result);
    } catch (reason) { reportError(reason, signal); }
    finally {
      inFlight.current = false;
      if (!signal.aborted) setBusy(null);
    }
  }

  async function sendConfirmation(registrationId: string) {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || inFlight.current) return;
    inFlight.current = true;
    setBusy({ id: registrationId, action: "confirmation" }); setError(""); setNotice("");
    try {
      const result = await requestJson<{ message: string }>(`${endpoint}/${registrationId}/confirmation`, signal, { method: "POST" });
      if (signal.aborted) return;
      setNotice(result.message); setData(null);
      const registrations = await requestJson<RegistrationList>(endpoint, signal);
      if (!signal.aborted) setData(registrations);
    } catch (reason) {
      reportError(reason, signal);
      // A provider failure can still update the stored retry/review state.
      if (!signal.aborted && !(reason instanceof RegistrationError && reason.status === 401)) {
        try {
          const registrations = await requestJson<RegistrationList>(endpoint, signal);
          if (!signal.aborted) setData(registrations);
        } catch (reloadError) { reportError(reloadError, signal); }
      }
    } finally {
      inFlight.current = false;
      if (!signal.aborted) setBusy(null);
    }
  }

  function saveDetails(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!editing) return;
    void updateRegistration(editing.id, {
      action: "details", name: editing.name.trim(), email: editing.email.trim(),
    }, "Attendee details saved.");
  }

  function cancelRegistration(registration: Registration) {
    if (!window.confirm(`Cancel the registration for ${registration.attendee_name}? Their attendance mark will be cleared. You can restore this registration later.`)) return;
    void updateRegistration(registration.id, { action: "cancel" }, "Registration cancelled. You can find it under Cancelled and restore it anytime.");
  }

  function exportCsv() {
    if (!data || controlsDisabled || visible.length === 0) return;
    let downloadUrl: string | undefined;
    let link: HTMLAnchorElement | undefined;
    setError(""); setNotice("");
    try {
      downloadUrl = URL.createObjectURL(new Blob([registrationsCsv(event, visible)], { type: "text/csv;charset=utf-8" }));
      link = document.createElement("a");
      link.href = downloadUrl;
      link.download = registrationCsvFilename(event.title, filter, hasSearch);
      document.body.appendChild(link);
      link.click();
      setNotice(`CSV download started for ${visible.length} registration${visible.length === 1 ? "" : "s"}.`);
    } catch {
      setError("The CSV could not be downloaded. Please try again.");
    } finally {
      link?.remove();
      // Give the browser time to start reading the download before releasing it.
      const urlToRevoke = downloadUrl;
      if (urlToRevoke) window.setTimeout(() => URL.revokeObjectURL(urlToRevoke), 1_000);
    }
  }

  const active = data?.registrations.filter((registration) => !registration.cancelled_at) ?? [];
  const cancelledCount = (data?.registrations.length ?? 0) - active.length;
  const visible = filterRegistrations(data?.registrations ?? [], filter, search);
  const statusCount = filter === "all" ? (data?.registrations.length ?? 0) : filter === "active" ? active.length : cancelledCount;
  const hasSearch = search.trim().length > 0;
  const controlsDisabled = loading || Boolean(busy);
  const canSendForEvent = event.status === "published" && observedTime !== null && Date.parse(event.starts_at) > observedTime;

  return <section className="church-admin-panel church-registration-manager" aria-labelledby={`registrations-heading-${event.id}`}>
    <div className="church-admin-toolbar church-registration-heading">
      <div><h2 id={`registrations-heading-${event.id}`}>Registrations — {event.title}</h2>
        {data && <p>{active.length} active · {active.filter((registration) => registration.checked_in_at).length} attended · {cancelledCount} cancelled</p>}
      </div>
      <div className="church-registration-header-actions">
        <button type="button" disabled={controlsDisabled} onClick={() => void refresh()}>Refresh</button>
        <button type="button" onClick={onClose}>Close</button>
      </div>
    </div>

    {data && !data.managementReady && <p className="church-registration-setup" role="status">Attendance tracking is available. Ask your site administrator to finish setup for editing and cancelling registrations.</p>}
    {data?.managementReady && !data.emailConfigured && <p className="church-registration-setup">Confirmation emails are not enabled yet. Registrations and attendance are still saved.</p>}
    {data?.managementReady && data.emailConfigured && !canSendForEvent && <p className="church-registration-setup">Confirmation emails can be sent for upcoming published events. Registration updates and attendance tracking are still available.</p>}

    {data && <div className="church-admin-toolbar church-registration-filters" role="group" aria-label="Filter registrations">
      {(["active", "cancelled", "all"] as const).map((value) => <button key={value} type="button"
        disabled={controlsDisabled} aria-pressed={filter === value}
        onClick={() => { setFilter(value); setEditing(null); setNotice(""); }}>
        {value === "active" ? `Active (${active.length})` : value === "cancelled" ? `Cancelled (${cancelledCount})` : `All (${data.registrations.length})`}
      </button>)}
    </div>}

    {data && <>
      <div className="church-admin-toolbar church-registration-tools">
        <div className="church-registration-search">
          <label htmlFor={`registration-search-${event.id}`}>Search attendees</label>
          <div className="church-registration-search-controls">
            <input id={`registration-search-${event.id}`} type="search" placeholder="Name or email" autoComplete="off"
              disabled={controlsDisabled} value={search} aria-describedby={`registration-results-${event.id}`}
              onChange={(input) => { setSearch(input.target.value); setEditing(null); setNotice(""); }}/>
            {search && <button type="button" disabled={controlsDisabled}
              onClick={() => { setSearch(""); setEditing(null); setNotice(""); }}>Clear search</button>}
          </div>
        </div>
        <button type="button" className="church-registration-export" disabled={controlsDisabled || visible.length === 0}
          aria-describedby={`registration-export-help-${event.id}`} onClick={exportCsv}>Export CSV ({visible.length})</button>
      </div>
      <p id={`registration-export-help-${event.id}`} className="church-form-hint church-registration-export-help">
        Exports the list shown below, including your status filter and search. Choose All and clear the search to export everyone.
      </p>
      {!loading && <p id={`registration-results-${event.id}`} className="church-registration-results" role="status">
        Showing {visible.length}{hasSearch ? ` of ${statusCount}` : ""} {filter === "all" ? "" : `${filter} `}
        {(!hasSearch && visible.length === 1) || (hasSearch && statusCount === 1) ? "registration" : "registrations"}{hasSearch ? " matching your search" : ""}.
      </p>}
    </>}

    {loading && <p role="status">Loading registrations…</p>}
    {busy && <p role="status">{busy.action === "confirmation" ? "Sending confirmation…" : "Saving registration…"}</p>}
    {error && <p role="alert" className="church-admin-error">{error}</p>}
    {notice && <p role="status" className="church-admin-notice">{notice}</p>}

    {data && !loading && (visible.length === 0 ? <p className="church-registration-empty">
      {data.registrations.length === 0 ? "No registrations yet." : hasSearch ? "No registrations match your search. Try another name or email, clear the search, or choose a different status." : filter === "cancelled" ? "No cancelled registrations." : "No active registrations. Choose Cancelled to view or restore a registration."}
    </p> : <div className="church-registration-list">
      {visible.map((registration) => <article key={registration.id} className={`church-registration-row${registration.cancelled_at ? " church-registration-row--cancelled" : ""}`}>
        <div className="church-registration-summary">
          <div className="church-registration-person"><strong>{registration.attendee_name}</strong>
            <span className={`church-registration-badge${registration.cancelled_at ? " church-registration-badge--cancelled" : ""}`}>
              {registration.cancelled_at ? "Cancelled" : registration.checked_in_at ? "Attended" : "Registered"}
            </span>
          </div>
          <p>{registration.attendee_email}</p>
          {data.managementReady && <small>{confirmationLabel(registration.email_status)}</small>}
          {registration.email_status === "review" && <p className="church-form-hint">Check this message in the Resend dashboard before taking further action.</p>}
        </div>

        {editing?.id === registration.id ? <form className="church-event-form church-registration-edit" onSubmit={saveDetails}>
          <div className="church-form-pair">
            <label>Full name<input autoFocus required minLength={2} maxLength={120} autoComplete="off" disabled={controlsDisabled}
              value={editing.name} onChange={(input) => setEditing({ ...editing, name: input.target.value })}/></label>
            <label>Email address<input required type="email" maxLength={254} autoComplete="off" disabled={controlsDisabled}
              value={editing.email} onChange={(input) => setEditing({ ...editing, email: input.target.value })}/></label>
          </div>
          <p className="church-form-hint">Saving changes does not send an email. Use Send confirmation afterward if needed.</p>
          <div className="church-admin-toolbar church-registration-actions">
            <button type="submit" disabled={controlsDisabled}>{busy?.id === registration.id ? "Saving…" : "Save attendee"}</button>
            <button type="button" disabled={controlsDisabled} onClick={() => setEditing(null)}>Cancel editing</button>
          </div>
        </form> : <div className="church-admin-toolbar church-registration-actions">
          {!registration.cancelled_at && <button type="button" disabled={controlsDisabled}
            onClick={() => void updateRegistration(registration.id, { action: "attendance", attended: !registration.checked_in_at }, registration.checked_in_at ? "Attendance mark removed." : "Attendee marked as attended.")}>
            {registration.checked_in_at ? "Undo check-in" : "Mark attended"}
          </button>}
          <button type="button" disabled={controlsDisabled || !data.managementReady}
            onClick={() => { setEditing({ id: registration.id, name: registration.attendee_name, email: registration.attendee_email }); setError(""); setNotice(""); }}>Edit attendee</button>
          {registration.cancelled_at ? <button type="button" disabled={controlsDisabled || !data.managementReady}
            onClick={() => void updateRegistration(registration.id, { action: "restore" }, "Registration restored. Attendance has not been marked.")}>Restore registration</button>
            : <button type="button" disabled={controlsDisabled || !data.managementReady} onClick={() => cancelRegistration(registration)}>Cancel registration</button>}
          {!registration.cancelled_at && canSendForEvent && registration.email_status !== "sent" && registration.email_status !== "review" && <button type="button"
            disabled={controlsDisabled || !data.managementReady || !data.emailConfigured}
            onClick={() => void sendConfirmation(registration.id)}>
            {registration.email_status === "failed" || registration.email_status === "sending" ? "Retry confirmation" : "Send confirmation"}
          </button>}
        </div>}
      </article>)}
    </div>)}
  </section>;
}

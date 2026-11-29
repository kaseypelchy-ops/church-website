"use client";

import { FormEvent, useEffect, useState } from "react";
import { ChurchEvent, eventDate } from "@/lib/church-events";

type Editable = {
  title: string;
  description: string;
  category: string;
  location: string;
  starts_at: string;
  ends_at: string;
  registration_url: string;
  registration_enabled: boolean;
  status: "draft" | "published";
};

const emptyForm: Editable = {
  title: "", description: "", category: "", location: "", starts_at: "",
  ends_at: "", registration_url: "", registration_enabled: false, status: "draft",
};

function toDatetimeLocal(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

async function requestJson(url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, credentials: "same-origin", cache: "no-store" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status}).`);
  return data;
}

export default function EventManager() {
  const [signedIn, setSignedIn] = useState(false);
  const [events, setEvents] = useState<ChurchEvent[]>([]);
  const [form, setForm] = useState<Editable>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [frequency, setFrequency] = useState<"none" | "weekly" | "monthly">("none");
  const [repeatCount, setRepeatCount] = useState(8);
  const [login, setLogin] = useState({ email: "", password: "" });
  const [attendeeEvent, setAttendeeEvent] = useState<ChurchEvent | null>(null);
  const [registrations, setRegistrations] = useState<{id:string;attendee_name:string;attendee_email:string;checked_in_at:string|null;created_at:string}[]>([]);
  const [registrationBusy, setRegistrationBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    requestJson("/api/admin/events")
      .then((rows) => { setEvents(rows as ChurchEvent[]); setSignedIn(true); })
      .catch(() => { setSignedIn(false); });
  }, []);

  const refresh = async () => {
    setEvents(await requestJson("/api/admin/events") as ChurchEvent[]);
    setSignedIn(true);
  };

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      await requestJson("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(login) });
      await refresh();
      setLogin({ email: "", password: "" });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not sign in."); }
    finally { setBusy(false); }
  }

  async function signOut() {
    setBusy(true);
    try { await requestJson("/api/admin/logout", { method: "POST" }); }
    finally { setSignedIn(false); setEvents([]); setBusy(false); setForm(emptyForm); setEditingId(null); }
  }

  function edit(event: ChurchEvent) {
    setEditingId(event.id);
    setFrequency("none");
    setForm({ title: event.title, description: event.description, category: event.category, location: event.location,
      starts_at: toDatetimeLocal(event.starts_at), ends_at: toDatetimeLocal(event.ends_at),
      registration_url: event.registration_url ?? "", registration_enabled: event.registration_enabled ?? false, status: event.status });
    setNotice(""); setError("");
    document.getElementById("event-editor")?.scrollIntoView({ behavior: "smooth" });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      if (!form.starts_at) throw new Error("Enter an event date.");
      const body = {
        ...form, starts_at: new Date(form.starts_at).toISOString(),
        ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
        registration_url: form.registration_url.trim() || null,
      };
      const recurring = !editingId && frequency !== "none";
      await requestJson(recurring ? "/api/admin/events/series" : editingId ? `/api/admin/events/${editingId}` : "/api/admin/events", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(recurring ? { event: body, frequency, count: repeatCount } : body),
      });
      await refresh(); setForm(emptyForm); setEditingId(null); setFrequency("none");
      setNotice(recurring ? `${repeatCount} occurrences created successfully.` : "Event saved successfully.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save event."); }
    finally { setBusy(false); }
  }

  async function loadRegistrations(event: ChurchEvent) {
    setAttendeeEvent(event); setRegistrationBusy(true); setError("");
    try { setRegistrations(await requestJson(`/api/admin/events/${event.id}/registrations`)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to load registrations."); }
    finally { setRegistrationBusy(false); }
  }
  async function checkIn(registrationId: string, attended: boolean) {
    if (!attendeeEvent) return;
    setRegistrationBusy(true); setError("");
    try {
      await requestJson(`/api/admin/events/${attendeeEvent.id}/registrations`, {method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({registrationId,attended})});
      setRegistrations(await requestJson(`/api/admin/events/${attendeeEvent.id}/registrations`));
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to update attendance."); }
    finally { setRegistrationBusy(false); }
  }
  async function remove(event: ChurchEvent) {
    if (!window.confirm(`Delete "${event.title}" permanently? This cannot be undone.`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await requestJson(`/api/admin/events/${event.id}`, { method: "DELETE" });
      await refresh();
      if (editingId === event.id) { setEditingId(null); setForm(emptyForm); }
      setNotice("Event deleted.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not delete event."); }
    finally { setBusy(false); }
  }

  return <div className="church-admin-wrap">
    <div className="church-admin-header">
      <p className="eyebrow dark">SALT & LIGHT CHURCH</p>
      <h1>Event management</h1>
      <p>Manage upcoming events without editing website code.</p>
    </div>
    {!signedIn ? (
      <section className="church-admin-panel">
        <h2>Administrator sign in</h2>
        <p>Church staff must be approved as event administrators before signing in.</p>
        <form onSubmit={signIn} className="church-event-form">
          <label>Email<input type="email" autoComplete="username" required value={login.email} onChange={(e) => setLogin({ ...login, email: e.target.value })}/></label>
          <label>Password<input type="password" autoComplete="current-password" required value={login.password} onChange={(e) => setLogin({ ...login, password: e.target.value })}/></label>
          <button type="submit" disabled={busy} className="salt-button salt-button--dark">{busy ? "Signing in…" : "Sign in"}</button>
        </form>
      </section>
    ) : (
      <>
        <div className="church-admin-toolbar"><a href="/events" target="_blank" rel="noopener noreferrer">View public calendar ↗</a><button type="button" disabled={busy} onClick={signOut}>Sign out</button></div>
        <section className="church-admin-panel" id="event-editor">
          <h2>{editingId ? "Edit event" : "Create an event"}</h2>
          <p>Draft events stay private. Published events appear publicly when their start date is upcoming.</p>
          <form onSubmit={save} className="church-event-form">
            <label>Event name *<input required maxLength={150} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}/></label>
            <label>Description<textarea rows={5} maxLength={5000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}/></label>
            <div className="church-form-pair">
              <label>Category<input maxLength={80} placeholder="Worship, Study, Outreach…" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}/></label>
              <label>Location<input maxLength={200} placeholder="Sanctuary, Fellowship Hall…" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })}/></label>
            </div>
            <div className="church-form-pair">
              <label>Starts *<input type="datetime-local" required value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })}/></label>
              <label>Ends (optional)<input type="datetime-local" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })}/></label>
            </div>
            <p className="church-form-hint">Enter times in your device’s time zone. Public event times are displayed in Eastern Time.</p>
            {!editingId && <div className="church-recurrence-options">
              <label>Repeat event
                <select value={frequency} onChange={(e) => setFrequency(e.target.value as "none" | "weekly" | "monthly")}>
                  <option value="none">Does not repeat</option>
                  <option value="weekly">Every week</option>
                  <option value="monthly">Every month</option>
                </select>
              </label>
              {frequency !== "none" && <>
                <label>Number of occurrences (including first)
                  <input type="number" min={2} max={52} step={1} required value={repeatCount} onChange={(e) => setRepeatCount(Number(e.target.value))}/>
                </label>
                <p className="church-form-hint">This will create {repeatCount || 0} separate {frequency} events at the same Eastern Time. Each can be edited or deleted individually afterward. Monthly dates on the 29th–31st use the last day of shorter months.</p>
              </>}
            </div>}
            <label className="church-admin-checkbox"><input type="checkbox" checked={form.registration_enabled} disabled={Boolean(form.registration_url)} onChange={(e) => setForm({ ...form, registration_enabled: e.target.checked })}/> Enable on-site event registration</label>
            <p className="church-form-hint">Attendee names and emails will only be visible to approved church administrators.</p>
            <label>External registration link (optional, HTTPS)<input type="url" placeholder="https://…" disabled={form.registration_enabled} value={form.registration_url} onChange={(e) => setForm({ ...form, registration_url: e.target.value })}/></label>
            <label>Publication status<select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Editable["status"] })}><option value="draft">Draft — staff only</option><option value="published">Published — visible on website</option></select></label>
            <div className="church-admin-toolbar"><button type="submit" disabled={busy} className="salt-button salt-button--dark">{busy ? "Saving…" : editingId ? "Save changes" : frequency !== "none" ? `Create ${repeatCount} events` : "Create event"}</button>{editingId && <button type="button" onClick={() => { setEditingId(null); setForm(emptyForm); }}>Cancel editing</button>}</div>
          </form>
        </section>
        <section className="church-admin-panel">
          <h2>All events ({events.length})</h2>
          {events.length === 0 ? <p>No events have been created yet.</p> : <div className="church-admin-events">
            {events.map((event) => <article className="church-admin-event" key={event.id}>
              <div><strong>{event.title}</strong><p>{eventDate(event.starts_at)}</p><small>{event.status === "published" ? "Published" : "Draft"}</small></div>
              <div className="church-admin-toolbar">{event.registration_enabled && <button type="button" disabled={busy} onClick={() => loadRegistrations(event)}>Registrations</button>}<button type="button" disabled={busy} onClick={() => edit(event)}>Edit</button><button type="button" disabled={busy} onClick={() => remove(event)}>Delete</button></div>
            </article>)}
          </div>}
        </section>
        {attendeeEvent && <section className="church-admin-panel" aria-label="Event registrations">
          <div className="church-admin-toolbar"><h2>Registrations — {attendeeEvent.title}</h2><button type="button" onClick={() => {setAttendeeEvent(null);setRegistrations([]);}}>Close</button></div>
          <p>{registrations.length} registered · {registrations.filter(r => r.checked_in_at).length} attended</p>
          {registrationBusy && <p>Updating…</p>}
          {registrations.length === 0 ? <p>No registrations yet.</p> : <div className="church-admin-events">{registrations.map((r) => <article key={r.id} className="church-admin-event"><div><strong>{r.attendee_name}</strong><p>{r.attendee_email}</p><small>{r.checked_in_at ? "Attended" : "Not checked in"}</small></div><div className="church-admin-toolbar"><button type="button" disabled={registrationBusy} onClick={() => checkIn(r.id,!r.checked_in_at)}>{r.checked_in_at ? "Undo check-in" : "Mark attended"}</button></div></article>)}</div>}
        </section>}
      </>
    )}
    {error && <p role="alert" className="church-admin-error">{error}</p>}
    {notice && <p role="status" className="church-admin-notice">{notice}</p>}
  </div>;
}

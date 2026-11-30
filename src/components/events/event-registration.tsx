"use client";

import { FormEvent, useState } from "react";

export function EventRegistration({ eventId, confirmationEnabled = false }: { eventId: string; confirmationEnabled?: boolean }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/events/${eventId}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, website }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "Registration could not be completed.");
      setMessage("Registration request received. Keep the event details for your records. For changes to an existing registration, contact church leadership.");
      setName(""); setEmail(""); setWebsite("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to register.");
    } finally { setBusy(false); }
  }

  return <section className="church-registration">
    <h2>Register for this event</h2>
    <p>Provide your name and email so church organizers can plan for attendees.
      This registration does not create a church membership account.</p>
    <form onSubmit={submit} className="church-event-form">
      <label>Full name<input required autoComplete="name" minLength={2} maxLength={120}
        value={name} onChange={(e) => setName(e.target.value)}/></label>
      <label>Email address<input required type="email" autoComplete="email" maxLength={254}
        value={email} onChange={(e) => setEmail(e.target.value)}/></label>
      <div className="church-honeypot" aria-hidden="true">
        <label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)}/></label>
      </div>
      <p className="church-form-hint">Church event administrators use your details to manage this registration.
        {confirmationEnabled && " New registrations also receive a confirmation through our email service."}
        {" "}Contact church leadership if you need your registration changed or cancelled.</p>
      <button type="submit" disabled={busy} className="salt-button salt-button--dark">{busy ? "Submitting…" : "Register"}</button>
    </form>
    {message && <p role="status" className="church-admin-notice">{message}</p>}
    {error && <p role="alert" className="church-admin-error">{error}</p>}
  </section>;
}

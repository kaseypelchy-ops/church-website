export type ConfirmationSnapshot = {
  registration_id: string;
  event_id: string;
  attendee_name: string;
  attendee_email: string;
  title: string;
  starts_at: string;
  ends_at: string | null;
  location: string;
};

export type ConfirmationPayload = {
  from: string;
  to: string[];
  reply_to?: string;
  subject: string;
  text: string;
  html: string;
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]!);
}

export function buildConfirmation(snapshot: ConfirmationSnapshot, settings: {
  from: string; replyTo?: string; siteUrl: string;
}): ConfirmationPayload {
  const formatDate = (iso: string) => new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric",
    year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
  }).format(new Date(iso));
  const eventUrl = new URL(`/events/${encodeURIComponent(snapshot.event_id)}`, settings.siteUrl).toString();
  const starts = formatDate(snapshot.starts_at);
  const ends = snapshot.ends_at ? formatDate(snapshot.ends_at) : null;
  const followUp = settings.replyTo
    ? "Need to change or cancel your registration? Reply to this email and our church team can help."
    : "Need to change or cancel your registration? Contact church leadership.";
  const lines = [
    `Hi ${snapshot.attendee_name},`, "",
    `You're registered for ${snapshot.title} at Salt & Light Church.`, "",
    `When: ${starts}`, ...(ends ? [`Ends: ${ends}`] : []),
    ...(snapshot.location ? [`Where: ${snapshot.location}`] : []), "",
    `Event details: ${eventUrl}`, "", followUp, "",
    "We look forward to seeing you!", "Salt & Light Church",
  ];
  return {
    from: settings.from, to: [snapshot.attendee_email],
    ...(settings.replyTo ? { reply_to: settings.replyTo } : {}),
    subject: `Registration confirmed: ${snapshot.title.replace(/[\r\n]+/g, " ")}`,
    text: lines.join("\n"),
    html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#17352d;max-width:600px;margin:auto;padding:24px"><p style="font-size:12px;letter-spacing:2px">SALT &amp; LIGHT CHURCH</p><h1 style="font-family:Georgia,serif;font-size:28px">You're registered.</h1><p>Hi ${escapeHtml(snapshot.attendee_name)},</p><p>Thank you for registering for <strong>${escapeHtml(snapshot.title)}</strong>.</p><p><strong>When:</strong> ${escapeHtml(starts)}${ends ? `<br><strong>Ends:</strong> ${escapeHtml(ends)}` : ""}${snapshot.location ? `<br><strong>Where:</strong> ${escapeHtml(snapshot.location)}` : ""}</p><p><a href="${escapeHtml(eventUrl)}" style="color:#17352d">View event details</a></p><p>${escapeHtml(followUp)}</p><p>We look forward to seeing you!<br>Salt &amp; Light Church</p></div>`,
  };
}

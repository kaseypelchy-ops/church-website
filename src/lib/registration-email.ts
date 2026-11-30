import "server-only";
import { buildConfirmation, type ConfirmationPayload, type ConfirmationSnapshot } from "@/lib/registration-confirmation";

type EmailConfig = { apiKey: string; from: string; replyTo?: string; siteUrl: string; supabaseUrl: string; secret: string };

function emailConfig(): EmailConfig | null {
  if (process.env.REGISTRATION_EMAIL_ENABLED !== "true" || process.env.VERCEL_ENV === "preview") return null;
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.REGISTRATION_EMAIL_FROM?.trim();
  const replyTo = process.env.REGISTRATION_EMAIL_REPLY_TO?.trim() || undefined;
  const secret = process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const siteUrl = process.env.SITE_URL;
  if (!apiKey || !from || !secret || !supabaseUrl || !siteUrl || /[\r\n]/.test(from)
    || (replyTo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyTo))) return null;
  try {
    const site = new URL(siteUrl);
    const database = new URL(supabaseUrl);
    if (site.protocol !== "https:" || database.protocol !== "https:" || site.username || site.password) return null;
    return { apiKey, from, replyTo, siteUrl: site.origin, supabaseUrl: database.origin, secret };
  } catch { return null; }
}

export function registrationEmailConfigured() { return emailConfig() !== null; }

export class RegistrationStorageError extends Error {
  constructor(public status: number, public code?: string) { super("Registration storage is unavailable."); }
}

type EmailRpc = "register_for_church_event_with_confirmation" | "claim_registration_confirmation"
  | "prepare_registration_confirmation" | "finish_registration_confirmation";

async function emailRpc<T>(config: EmailConfig, name: EmailRpc, body: Record<string, unknown>): Promise<T> {
  const headers: Record<string, string> = { apikey: config.secret, "Content-Type": "application/json" };
  // New Supabase secret keys are not JWTs; only legacy service-role keys use Bearer.
  if (!config.secret.startsWith("sb_secret_")) headers.Authorization = `Bearer ${config.secret}`;
  const response = await fetch(new URL(`/rest/v1/rpc/${name}`, config.supabaseUrl), {
    method: "POST", headers, body: JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(10_000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new RegistrationStorageError(response.status, data?.code);
  return data as T;
}

export async function createRegistrationWithConfirmation(eventId: string, name: string, email: string) {
  const config = emailConfig();
  if (!config) throw new RegistrationStorageError(503);
  // Only this private RPC returns the new ID. Public requests never receive it.
  return emailRpc<string | null>(config, "register_for_church_event_with_confirmation", {
    p_event_id: eventId, p_name: name, p_email: email,
  });
}

export type ConfirmationResult = "sent" | "failed" | "unavailable" | "unchanged" | "unknown";

export async function sendRegistrationConfirmation(registrationId: string): Promise<ConfirmationResult> {
  const config = emailConfig();
  if (!config) return "unavailable";
  let job: { job_id: string; claim_token: string; snapshot: ConfirmationSnapshot; payload: ConfirmationPayload | null } | null = null;
  try {
    job = await emailRpc(config, "claim_registration_confirmation", { p_registration_id: registrationId });
    if (!job) return "unchanged";
    // Save the exact provider payload before sending. Retries reuse it even if event details or settings change.
    const payload = await emailRpc<ConfirmationPayload | null>(config, "prepare_registration_confirmation", {
      p_job_id: job.job_id, p_claim_token: job.claim_token,
      p_payload: job.payload ?? buildConfirmation(job.snapshot, config),
    });
    if (!payload) return "unchanged";
    let providerId: string | null = null;
    let failure = "delivery_unknown";
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json", "Idempotency-Key": `registration-confirmation/${job.job_id}` },
        body: JSON.stringify(payload), signal: AbortSignal.timeout(10_000),
      });
      const result = await response.json().catch(() => null);
      if (response.ok && typeof result?.id === "string" && result.id) providerId = result.id;
      else if (response.ok || response.status === 408 || response.status === 409) failure = "delivery_unknown";
      else failure = response.status >= 500 || response.status === 429 ? "provider_unavailable" : "provider_rejected";
    } catch { /* The saved payload and idempotency key make a bounded retry safe. */ }

    try {
      await emailRpc(config, "finish_registration_confirmation", {
        p_job_id: job.job_id, p_claim_token: job.claim_token,
        p_provider_message_id: providerId, p_error: providerId ? null : failure,
      });
    } catch {
      // The provider may already have accepted the email. Never tell the visitor registration failed.
      console.error("Registration confirmation status could not be saved.");
      return "unknown";
    }
    return providerId ? "sent" : "failed";
  } catch {
    // Do not log recipient details, payloads, keys, or provider response bodies.
    if (job) {
      await emailRpc(config, "finish_registration_confirmation", {
        p_job_id: job.job_id, p_claim_token: job.claim_token,
        p_provider_message_id: null, p_error: "storage_unavailable",
      }).catch(() => {});
    }
    console.error("Registration confirmation is unavailable.");
    return "failed";
  }
}

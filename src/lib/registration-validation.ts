export const REGISTRATION_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function registrationDetails(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const item = input as Record<string, unknown>;
  const name = typeof item.name === "string" ? item.name.trim() : "";
  const email = typeof item.email === "string" ? item.email.trim().toLowerCase() : "";
  if (name.length < 2 || name.length > 120 || email.length < 5 || email.length > 254
    || !/^[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}$/i.test(email)) return null;
  return { name, email };
}

/**
 * Mobile numbers (round 18): asked, saved, shown and exported as plain 10-digit Indian numbers, without +91.
 * Older records may still hold "+91 90000 01101" or "09000001101"; every reader passes them through mobile10(),
 * so they show and match as 10 digits too. +91 is added only inside a call / WhatsApp link, never shown.
 * Same rules in the Android app: app/src/main/java/com/nmconnect/data/Mobile.kt.
 */

/** Any way of writing an Indian mobile → its 10 digits. Less than 10 digits are kept as typed (digits only). */
export function mobile10(raw: string | null | undefined): string {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (d.length > 10 && d.startsWith("0")) d = d.replace(/^0+/, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length > 10) d = d.slice(-10);
  return d;
}

/**
 * For a text box while typing: digits only, at most 10. A pasted "+91 98450 12345" or "098450 12345" becomes
 * "9845012345". A leading 0 is dropped (Indian mobiles start with 6 to 9).
 */
export function typedMobile(raw: string): string {
  // "+91" (or "+ 91-") in front is the country code, even before all 10 digits are in.
  let d = raw.trim().replace(/^\+\s*91[\s-]*/, "").replace(/\D/g, "").replace(/^0+/, "");
  if (d.length > 10 && d.startsWith("91")) d = d.slice(2);
  return d.slice(0, 10);
}

/** True for 10 digits starting with 6, 7, 8 or 9. */
export const isMobile = (m: string) => /^[6-9]\d{9}$/.test(mobile10(m));

/** "" when the number is fine (or empty and not required), else a gentle message for the form. */
export function mobileProblem(m: string, required = true): string {
  const d = mobile10(m);
  if (!d) return required ? "Please enter a 10-digit mobile number." : "";
  if (d.length < 10) return `Please enter all 10 digits (${d.length} so far).`;
  if (!/^[6-9]/.test(d)) return "A mobile number starts with 6, 7, 8 or 9. Please check it.";
  return "";
}

/** Same number? Compares the 10 digits, so "+91 90000 01101" and "9000001101" match. "" never matches. */
export const sameMobile = (a: string, b: string) => {
  const x = mobile10(a), y = mobile10(b);
  return x.length === 10 && x === y;
};

/** tel: link. The phone app needs the country code, so +91 is added here only. */
export const telLink = (m: string) => `tel:+91${mobile10(m)}`;
/** wa.me link (country code needed, without +). */
export const whatsAppLink = (m: string) => `https://wa.me/91${mobile10(m)}`;

/** Typed but not a usable mobile yet (an empty box is fine where the mobile is optional). */
export const badMobile = (m: string) => !!mobile10(m) && !!mobileProblem(m);

/** Department or other contact: a mobile shows as 10 digits; anything else (a landline) as written. */
export const showPhone = (raw: string) => (isMobile(raw) ? mobile10(raw) : raw.trim());
/** Call link for showPhone() numbers. */
export const callLink = (raw: string) => (isMobile(raw) ? telLink(raw) : `tel:${raw.replace(/[^\d+]/g, "")}`);

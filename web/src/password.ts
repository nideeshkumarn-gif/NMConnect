/**
 * Password rule for new accounts, the same on Android (ui/common/Security.kt) and here:
 * at least 8 characters, with a letter and a number, not a well-known password and not the email name.
 * Returns a gentle hint, or "" when the password is fine.
 */
const COMMON = new Set([
  "password", "password1", "password123", "12345678", "123456789", "1234567890", "qwerty123", "abc12345", "abcd1234",
  "iloveyou1", "welcome1", "welcome123", "admin123", "india123", "india@123", "passw0rd", "11111111", "00000000",
]);

export function passwordHint(password: string, email = ""): string {
  if (password.length < 8) return "Please use at least 8 characters.";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "Please mix letters and at least one number.";
  const p = password.toLowerCase();
  if (COMMON.has(p)) return "That password is very common. Please choose another.";
  const name = email.trim().toLowerCase().split("@")[0];
  if (name.length >= 4 && p.includes(name)) return "Please don't use your email name in the password.";
  return "";
}

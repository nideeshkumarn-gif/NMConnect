/**
 * Password rule for new accounts, the same on Android (ui/common/Security.kt) and here:
 * at least 8 characters, with a letter and a number, not a well-known password and not the email name.
 * Returns a gentle hint, or "" when the password is fine.
 */
const COMMON = new Set([
  "password", "password1", "password123", "12345678", "123456789", "1234567890", "qwerty123", "abc12345", "abcd1234",
  "iloveyou1", "welcome1", "welcome123", "admin123", "india123", "india@123", "passw0rd", "11111111", "00000000",
]);

/**
 * A starting password the Admin can read out or write down for a new colleague: e.g. "Lotus-7342-mint".
 * Easy to type, passes passwordHint, and the colleague must change it at first sign-in.
 */
const WORDS = ["river", "mango", "lotus", "cedar", "amber", "pearl", "tiger", "maple", "coral", "mint", "olive", "plum", "sage", "jade", "ruby", "lime"];
export function startingPassword(rand: (n: number) => number = cryptoRandom): string {
  const w1 = WORDS[rand(WORDS.length)], w2 = WORDS[rand(WORDS.length)];
  const digits = String(1000 + rand(9000));
  return `${w1[0].toUpperCase()}${w1.slice(1)}-${digits}-${w2}`;
}
function cryptoRandom(n: number): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] % n;
}

export function passwordHint(password: string, email = ""): string {
  if (password.length < 8) return "Please use at least 8 characters.";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "Please mix letters and at least one number.";
  const p = password.toLowerCase();
  if (COMMON.has(p)) return "That password is very common. Please choose another.";
  const name = email.trim().toLowerCase().split("@")[0];
  if (name.length >= 4 && p.includes(name)) return "Please don't use your email name in the password.";
  return "";
}

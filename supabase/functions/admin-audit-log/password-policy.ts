// Shared browser/server policy for NEW or RESET passwords only. Do not apply at login.
export const MIN_PASSWORD_LENGTH = 15;
export const MAX_PASSWORD_LENGTH = 72; // Supabase bcrypt limit is bytes.
export function newPasswordProblem(password: string, confirm?: string): string {
  if (!password) return "Şifre girin.";
  if (Array.from(password).length < MIN_PASSWORD_LENGTH) return "Şifre en az 15 karakter olmalı.";
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_LENGTH) return "Şifre en fazla 72 UTF-8 baytı olabilir.";
  if (password !== password.trim() || /[\u0000-\u001f\u007f]/.test(password)) return "Şifrenin başında veya sonunda boşluk ve kontrol karakterleri bulunmamalı.";
  if (/^(.+)\1+$/u.test(password) || /^(?:1234567890|0123456789|qwertyuiopasdfgh|password|sifre|şifre)(?:\d|[!?.])*$/iu.test(password)) return "Tahmin edilebilir şifre kullanmayın; benzersiz, rastgele bir şifre üretin.";
  if (confirm !== undefined && password !== confirm) return "Şifreler eşleşmiyor.";
  return "";
}

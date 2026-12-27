// Üye çalışma alanı teması. Kayıtlı seçim yoksa açık tema kullanılır; kullanıcı Ayarlar’dan koyuya geçebilir.

export type MemberTheme = "light" | "dark";

export const DEFAULT_MEMBER_THEME: MemberTheme = "light";

/** Yalnızca açık "dark" koyu temadır. Eksik veya geçersiz değer açık temaya düşer. */
export function normalizeMemberTheme(value: unknown): MemberTheme {
  return value === "dark" ? "dark" : DEFAULT_MEMBER_THEME;
}

/** Shared fixed opaque appearance. Legacy values cannot re-enable glass or wallpaper. */
export function applyOpaqueAppearance(root: HTMLElement | null = typeof document !== "undefined" ? document.documentElement : null) {
  if (!root) return;
  root.setAttribute("data-lg-transparency", "reduced");
  for (const attr of ["data-lg-density", "data-lg-reduce-source", "data-lg-wallpaper"]) root.removeAttribute(attr);
  root.style.removeProperty("--lg-wallpaper-scrim");
  root.style.removeProperty("--lg-wallpaper-veil");
}

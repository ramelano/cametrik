import { describe, expect, it } from "vitest";
import { DEFAULT_MEMBER_THEME, normalizeMemberTheme, applyOpaqueAppearance } from "../member-theme";

describe("member theme defaults", () => {
  it("defaults first-time users to light", () => {
    expect(DEFAULT_MEMBER_THEME).toBe("light");
    expect(normalizeMemberTheme(undefined)).toBe("light");
    expect(normalizeMemberTheme(null)).toBe("light");
    expect(normalizeMemberTheme("")).toBe("light");
    expect(normalizeMemberTheme("auto")).toBe("light");
    expect(normalizeMemberTheme("light")).toBe("light");
  });

  it("keeps an explicit dark override", () => {
    expect(normalizeMemberTheme("dark")).toBe("dark");
  });
});

describe("fixed opaque appearance", () => {
  it("disables legacy transparency and wallpaper without touching stored preferences", () => {
    const attrs = new Map([
      ["data-lg-transparency", "full"],
      ["data-lg-density", "yogun"],
      ["data-lg-reduce-source", "user"],
      ["data-lg-wallpaper", "custom"],
      ["lang", "tr"],
    ]);
    const properties = new Map([["--lg-wallpaper-scrim", "25"], ["--lg-wallpaper-veil", "10"], ["--brand", "#905af5"]]);
    const root = {
      setAttribute: (key: string, value: string) => attrs.set(key, value),
      removeAttribute: (key: string) => attrs.delete(key),
      style: { removeProperty: (key: string) => properties.delete(key) },
    } as unknown as HTMLElement;
    applyOpaqueAppearance(root);
    expect(Object.fromEntries(attrs)).toEqual({ "data-lg-transparency": "reduced", lang: "tr" });
    expect(Object.fromEntries(properties)).toEqual({ "--brand": "#905af5" });
    applyOpaqueAppearance(root);
    expect(attrs.get("data-lg-transparency")).toBe("reduced");
  });
});

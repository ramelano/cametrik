import { describe, expect, it } from "vitest";
import { desktopNavigationKey, readDesktopNavigationExpanded } from "../use-desktop-navigation";

describe("desktop icon rail preference", () => {
  it("defaults to compact, treats only an explicit new expanded preference as full-width", () => {
    expect(readDesktopNavigationExpanded("admin", null)).toBe(false);
    expect(readDesktopNavigationExpanded("member", { getItem: () => "hidden" })).toBe(false);
    expect(readDesktopNavigationExpanded("member", { getItem: () => "open" })).toBe(false);
    expect(readDesktopNavigationExpanded("member", { getItem: () => "expanded" })).toBe(true);
  });
  it("keeps admin and member preferences separate", () => {
    const settings = { getItem: (key: string) => key === desktopNavigationKey("admin") ? "expanded" : "compact" };
    expect(readDesktopNavigationExpanded("admin", settings)).toBe(true);
    expect(readDesktopNavigationExpanded("member", settings)).toBe(false);
    expect(readDesktopNavigationExpanded("admin", { getItem: () => { throw Error("disabled"); } })).toBe(false);
  });
});

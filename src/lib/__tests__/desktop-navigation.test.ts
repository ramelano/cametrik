import { describe, expect, it } from "vitest";
import { desktopNavigationKey, readDesktopNavigationHidden } from "../use-desktop-navigation";

describe("desktop navigation preference", () => {
  it("defaults to open, treats only an explicit hidden preference as closed", () => {
    expect(readDesktopNavigationHidden("admin", null)).toBe(false);
    expect(readDesktopNavigationHidden("member", { getItem: () => "other" })).toBe(false);
    expect(readDesktopNavigationHidden("member", { getItem: () => "hidden" })).toBe(true);
  });
  it("keeps admin and member preferences separate", () => {
    const settings = { getItem: (key: string) => key === desktopNavigationKey("admin") ? "hidden" : "open" };
    expect(readDesktopNavigationHidden("admin", settings)).toBe(true);
    expect(readDesktopNavigationHidden("member", settings)).toBe(false);
    expect(readDesktopNavigationHidden("admin", { getItem: () => { throw Error("disabled"); } })).toBe(false);
  });
});

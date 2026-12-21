import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, within } from "@testing-library/react";
import React from "react";
import PwaInstallPrompt, {
  checkIsStandalone,
  checkIsDismissed,
  checkIsIos,
  checkIsIosSafari,
  DISMISSED_STORAGE_KEY,
  DISMISS_DURATION_MS,
} from "../components/pwa/PwaInstallPrompt";

describe("PwaInstallPrompt Component and PWA Utilities", () => {
  const originalUserAgent = navigator.userAgent;
  const originalPlatform = navigator.platform;
  const originalMaxTouchPoints = navigator.maxTouchPoints;
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    window.matchMedia = originalMatchMedia;
  });

  afterEach(() => {
    localStorage.clear();
    window.matchMedia = originalMatchMedia;
    Object.defineProperty(navigator, "userAgent", {
      value: originalUserAgent,
      configurable: true,
    });
    Object.defineProperty(navigator, "platform", {
      value: originalPlatform,
      configurable: true,
    });
    Object.defineProperty(navigator, "maxTouchPoints", {
      value: originalMaxTouchPoints,
      configurable: true,
    });
    Object.defineProperty(navigator, "standalone", {
      value: undefined,
      configurable: true,
    });
  });

  describe("checkIsStandalone", () => {
    it("returns false by default in standard browser tab", () => {
      expect(checkIsStandalone()).toBe(false);
    });

    it("returns true when display-mode: standalone media query matches", () => {
      window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: query === "(display-mode: standalone)",
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }));
      expect(checkIsStandalone()).toBe(true);
    });

    it("returns true when navigator.standalone is true (iOS standalone)", () => {
      Object.defineProperty(navigator, "standalone", {
        value: true,
        configurable: true,
      });
      expect(checkIsStandalone()).toBe(true);
    });
  });

  describe("checkIsDismissed", () => {
    it("returns false when localStorage has no record", () => {
      expect(checkIsDismissed()).toBe(false);
    });

    it("returns true when dismiss timestamp is in the future", () => {
      localStorage.setItem(DISMISSED_STORAGE_KEY, (Date.now() + 60000).toString());
      expect(checkIsDismissed()).toBe(true);
    });

    it("returns false when dismiss timestamp is expired", () => {
      localStorage.setItem(DISMISSED_STORAGE_KEY, (Date.now() - 60000).toString());
      expect(checkIsDismissed()).toBe(false);
    });
  });

  describe("checkIsIosSafari", () => {
    it("returns true for iOS Safari user agent", () => {
      Object.defineProperty(navigator, "userAgent", {
        value: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
        configurable: true,
      });
      expect(checkIsIosSafari()).toBe(true);
    });

    it("returns true for iPadOS Safari reporting MacIntel with touch support", () => {
      Object.defineProperty(navigator, "userAgent", {
        value: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15",
        configurable: true,
      });
      Object.defineProperty(navigator, "platform", {
        value: "MacIntel",
        configurable: true,
      });
      Object.defineProperty(navigator, "maxTouchPoints", {
        value: 5,
        configurable: true,
      });
      expect(checkIsIosSafari()).toBe(true);
    });

    it("returns true for Chrome on iOS (CriOS)", () => {
      Object.defineProperty(navigator, "userAgent", {
        value: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/122.0.0.0 Mobile/15E148 Safari/604.1",
        configurable: true,
      });
      expect(checkIsIos()).toBe(true);
      expect(checkIsIosSafari()).toBe(true);
    });

    it("returns false for desktop Chrome", () => {
      Object.defineProperty(navigator, "userAgent", {
        value: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        configurable: true,
      });
      expect(checkIsIosSafari()).toBe(false);
    });
  });

  describe("PwaInstallPrompt UI and User Interactions", () => {
    const IOS_SAFARI_UA =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
    const DESKTOP_CHROME_UA =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

    const setUserAgent = (value: string) => {
      Object.defineProperty(navigator, "userAgent", { value, configurable: true });
    };

    it("leaves beforeinstallprompt alone so Chromium shows its native install UI", () => {
      setUserAgent(DESKTOP_CHROME_UA);
      render(<PwaInstallPrompt />);

      const fakeEvent = new Event("beforeinstallprompt", { cancelable: true });
      act(() => {
        window.dispatchEvent(fakeEvent);
      });

      expect(fakeEvent.defaultPrevented).toBe(false);
      expect(screen.queryByTestId("pwa-install-banner")).toBeNull();
    });

    it("does not render a custom banner on non-iOS browsers", () => {
      setUserAgent(DESKTOP_CHROME_UA);
      render(<PwaInstallPrompt />);
      expect(screen.queryByTestId("pwa-install-banner")).toBeNull();
    });

    it("renders the Add to Home Screen hint on iOS without an install button", () => {
      setUserAgent(IOS_SAFARI_UA);
      render(<PwaInstallPrompt />);

      expect(screen.getByTestId("pwa-install-banner")).toBeDefined();
      expect(screen.getByText("安裝 CIM-Life")).toBeDefined();
      expect(screen.getByText(/點擊分享/)).toBeDefined();
      const buttons = within(screen.getByTestId("pwa-install-banner")).getAllByRole("button");
      expect(buttons).toHaveLength(1);
      expect(buttons[0].getAttribute("aria-label")).toBe("稍後再說");
    });

    it("does not render on iOS when already in standalone mode", () => {
      setUserAgent(IOS_SAFARI_UA);
      Object.defineProperty(navigator, "standalone", {
        value: true,
        configurable: true,
      });
      render(<PwaInstallPrompt />);
      expect(screen.queryByTestId("pwa-install-banner")).toBeNull();
    });

    it("does not render on iOS when dismissal cooldown is active", () => {
      setUserAgent(IOS_SAFARI_UA);
      localStorage.setItem(DISMISSED_STORAGE_KEY, (Date.now() + 100000).toString());
      render(<PwaInstallPrompt />);
      expect(screen.queryByTestId("pwa-install-banner")).toBeNull();
    });

    it("hides the iOS hint and sets a 7-day cooldown when dismissed", () => {
      setUserAgent(IOS_SAFARI_UA);
      render(<PwaInstallPrompt />);

      const before = Date.now();
      act(() => {
        fireEvent.click(screen.getByTitle("稍後再說"));
      });

      expect(screen.queryByTestId("pwa-install-banner")).toBeNull();
      const stored = localStorage.getItem(DISMISSED_STORAGE_KEY);
      expect(stored).not.toBeNull();
      const storedTimestamp = Number.parseInt(stored!, 10);
      expect(Math.abs(storedTimestamp - (before + DISMISS_DURATION_MS))).toBeLessThan(2000);
    });

    it("hides the iOS hint when another tab records a dismissal", () => {
      setUserAgent(IOS_SAFARI_UA);
      render(<PwaInstallPrompt />);
      expect(screen.getByTestId("pwa-install-banner")).toBeDefined();

      const until = (Date.now() + DISMISS_DURATION_MS).toString();
      localStorage.setItem(DISMISSED_STORAGE_KEY, until);
      act(() => {
        window.dispatchEvent(
          new StorageEvent("storage", { key: DISMISSED_STORAGE_KEY, newValue: until })
        );
      });

      expect(screen.queryByTestId("pwa-install-banner")).toBeNull();
    });
  });
});

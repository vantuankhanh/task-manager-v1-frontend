import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type NavigationEntryType = "navigate" | "reload" | "back_forward" | "prerender";

let installedListeners: EventListener[] = [];

/**
 * Every test needs its own copy of the module, because the reload flag lives
 * in module state, and its own listener, because the listener is registered on
 * the shared window object.
 */
const loadChunkLoadRecovery = async (options: {
  navigationEntryType: NavigationEntryType | null;
  isOnline?: boolean;
}) => {
  vi.resetModules();

  const navigationEntries =
    options.navigationEntryType === null
      ? []
      : [{ type: options.navigationEntryType }];
  // jsdom may not implement the Performance Timeline, so the whole object is replaced.
  vi.stubGlobal("performance", {
    getEntriesByType: vi.fn((entryType: string) =>
      entryType === "navigation" ? navigationEntries : []
    ),
  });
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(
    options.isOnline ?? true
  );

  // The listener is captured so that afterEach can remove it from the window.
  const originalAddEventListener = window.addEventListener.bind(window);
  vi.spyOn(window, "addEventListener").mockImplementation(
    (
      eventName: string,
      listener: EventListenerOrEventListenerObject,
      listenerOptions?: boolean | AddEventListenerOptions
    ) => {
      if (eventName === "vite:preloadError") {
        installedListeners.push(listener as EventListener);
      }
      originalAddEventListener(eventName, listener, listenerOptions);
    }
  );

  // The spy must sit on the instance that the re-imported module uses.
  const { browserNavigation } = await import("./auth/browserNavigation");
  const reloadPage = vi
    .spyOn(browserNavigation, "reloadPage")
    .mockImplementation(() => {});
  const { installChunkLoadRecovery, isRecoveringFromChunkLoadError } =
    await import("./chunkLoadRecovery");
  installChunkLoadRecovery();

  const dispatchPreloadError = () => {
    const preloadErrorEvent = new Event("vite:preloadError", {
      cancelable: true,
    });
    window.dispatchEvent(preloadErrorEvent);
    return preloadErrorEvent;
  };

  return { reloadPage, isRecoveringFromChunkLoadError, dispatchPreloadError };
};

beforeEach(() => {
  installedListeners = [];
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  installedListeners.forEach((listener) =>
    window.removeEventListener("vite:preloadError", listener)
  );
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("automatic reload after a failed chunk load", () => {
  it("reloads the page once when the page was opened by navigation and the browser is online", async () => {
    const { reloadPage, isRecoveringFromChunkLoadError, dispatchPreloadError } =
      await loadChunkLoadRecovery({ navigationEntryType: "navigate" });
    expect(isRecoveringFromChunkLoadError()).toBe(false);

    dispatchPreloadError();

    expect(reloadPage).toHaveBeenCalledTimes(1);
    expect(isRecoveringFromChunkLoadError()).toBe(true);
  });

  it("does not reload again when a second preload error arrives", async () => {
    const { reloadPage, dispatchPreloadError } = await loadChunkLoadRecovery({
      navigationEntryType: "navigate",
    });

    dispatchPreloadError();
    dispatchPreloadError();
    dispatchPreloadError();

    expect(reloadPage).toHaveBeenCalledTimes(1);
  });

  it("does not reload a page that is already a reload, so a missing file cannot cause a loop", async () => {
    const { reloadPage, isRecoveringFromChunkLoadError, dispatchPreloadError } =
      await loadChunkLoadRecovery({ navigationEntryType: "reload" });

    dispatchPreloadError();

    expect(reloadPage).not.toHaveBeenCalled();
    expect(isRecoveringFromChunkLoadError()).toBe(false);
  });

  it("does not reload when the browser has no navigation entry", async () => {
    const { reloadPage, isRecoveringFromChunkLoadError, dispatchPreloadError } =
      await loadChunkLoadRecovery({ navigationEntryType: null });

    dispatchPreloadError();

    expect(reloadPage).not.toHaveBeenCalled();
    expect(isRecoveringFromChunkLoadError()).toBe(false);
  });

  it("does not reload while the browser is offline, so the page already shown is kept", async () => {
    const { reloadPage, isRecoveringFromChunkLoadError, dispatchPreloadError } =
      await loadChunkLoadRecovery({
        navigationEntryType: "navigate",
        isOnline: false,
      });

    dispatchPreloadError();

    expect(reloadPage).not.toHaveBeenCalled();
    expect(isRecoveringFromChunkLoadError()).toBe(false);
  });

  it("may reload later when the first preload error came while it was not allowed", async () => {
    let isOnline = false;
    const { reloadPage, dispatchPreloadError } = await loadChunkLoadRecovery({
      navigationEntryType: "navigate",
    });
    vi.spyOn(navigator, "onLine", "get").mockImplementation(() => isOnline);

    dispatchPreloadError();
    expect(reloadPage).not.toHaveBeenCalled();

    isOnline = true;
    dispatchPreloadError();
    expect(reloadPage).toHaveBeenCalledTimes(1);
  });

  it("writes nothing to localStorage, sessionStorage or cookies, as the personal data notice promises", async () => {
    const storageWrite = vi.spyOn(Storage.prototype, "setItem");
    const { dispatchPreloadError } = await loadChunkLoadRecovery({
      navigationEntryType: "navigate",
    });
    const cookieBefore = document.cookie;

    dispatchPreloadError();
    dispatchPreloadError();

    expect(storageWrite).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(document.cookie).toBe(cookieBefore);
    expect(document.cookie).toBe("");
  });

  it("leaves the event alone, so Vite and the error boundary still see the error", async () => {
    const { dispatchPreloadError } = await loadChunkLoadRecovery({
      navigationEntryType: "navigate",
    });

    const preloadErrorEvent = dispatchPreloadError();

    expect(preloadErrorEvent.defaultPrevented).toBe(false);
  });
});

import { browserNavigation } from "./auth/browserNavigation";

let isRecoveryReloadInProgress = false;

/**
 * Whether one automatic reload may be tried. The type of the current page load
 * is the only memory of an earlier reload: the personal data notice says that
 * this site writes nothing to localStorage, sessionStorage or cookies. A page
 * that is already a reload is never reloaded again, so a file that stays
 * missing cannot cause a reload loop, and an offline browser keeps its page.
 */
const isAutomaticReloadAllowed = () => {
  const navigationEntry = performance.getEntriesByType("navigation")[0] as
    | PerformanceNavigationTiming
    | undefined;
  return (
    navigationEntry !== undefined &&
    navigationEntry.type !== "reload" &&
    navigator.onLine
  );
};

/** True from the moment an automatic reload started until the page is gone. */
export const isRecoveringFromChunkLoadError = () => isRecoveryReloadInProgress;

/**
 * A page that was open during a deployment asks for hashed files that no
 * longer exist (D57 of the VTK IAM follow-up plan). One reload brings the new
 * index.html. When that is not allowed, the error reaches
 * ApplicationErrorBoundary, which offers the reload as a button.
 */
export const installChunkLoadRecovery = () => {
  window.addEventListener("vite:preloadError", () => {
    if (isRecoveryReloadInProgress || !isAutomaticReloadAllowed()) {
      return;
    }
    isRecoveryReloadInProgress = true;
    browserNavigation.reloadPage();
  });
};

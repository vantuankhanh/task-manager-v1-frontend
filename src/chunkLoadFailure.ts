/**
 * A page that was open during a deployment asks for hashed files that no
 * longer exist (D57 of the VTK IAM follow-up plan). The failure is only
 * remembered here: UpdateNotices then offers the reload, so nothing the person
 * was typing is lost without being asked (ADR-021 section 4 of VTK IAM). The
 * listener is installed before the first render, because a lazy page can fail
 * before any component has mounted.
 */
let hasFailed = false;
const listeners = new Set<() => void>();

export const installChunkLoadFailureWatch = () => {
  window.addEventListener("vite:preloadError", () => {
    hasFailed = true;
    listeners.forEach((listener) => listener());
  });
};

export const subscribeToChunkLoadFailure = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const hasChunkLoadFailed = () => hasFailed;

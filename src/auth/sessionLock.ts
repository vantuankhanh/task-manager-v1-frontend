// The IAM rotates the refresh token on every use, so the calls that can rotate
// it must not overlap: POST /auth/refresh and the two notices routes, where the
// backend refreshes by itself (ADR-021 of VTK IAM). A Web Lock also covers the
// other tabs of the browser; without Web Locks the calls of one tab queue here.

const sessionLockName = "task-manager-v1-session-refresh";

let lastQueuedTask: Promise<unknown> = Promise.resolve();

export const runWithSessionLock = <TResult>(
  task: () => Promise<TResult>
): Promise<TResult> => {
  if (typeof navigator !== "undefined" && "locks" in navigator) {
    return navigator.locks.request(sessionLockName, task) as Promise<TResult>;
  }
  const result = lastQueuedTask.then(task, task);
  lastQueuedTask = result.catch(() => undefined);
  return result;
};

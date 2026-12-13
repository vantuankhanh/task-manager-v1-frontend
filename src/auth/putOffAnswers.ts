/**
 * What "Cancel" put off in this tab (ADR-021 of VTK IAM): the notice version
 * the person did not answer, per notice, and the build. Kept in
 * sessionStorage, as the personal data notice says. A browser that blocks
 * storage only loses the memory across reloads.
 */
export const putOffAnswerKeys = {
  applicationNotice: "tm-cancelled-notice-application",
  iamNotice: "tm-cancelled-notice-iam",
  build: "tm-dismissed-build",
} as const;

export const readPutOffAnswer = (storageKey: string) => {
  try {
    return window.sessionStorage.getItem(storageKey);
  } catch {
    return null;
  }
};

export const rememberPutOffAnswer = (storageKey: string, value: string) => {
  try {
    window.sessionStorage.setItem(storageKey, value);
  } catch {
    // Blocked storage: the component still remembers until the page is left.
  }
};

/** At the end of a session, so the next person in this tab is asked. */
export const forgetPutOffAnswers = () => {
  try {
    Object.values(putOffAnswerKeys).forEach((storageKey) =>
      window.sessionStorage.removeItem(storageKey)
    );
  } catch {
    // Blocked storage holds nothing to forget.
  }
};

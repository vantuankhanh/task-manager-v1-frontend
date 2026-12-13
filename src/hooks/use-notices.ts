import axios from "axios";
import { forgetPutOffAnswers } from "../auth/putOffAnswers";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchNotices,
  INotices,
  NoticeKind,
} from "../services/noticeService";

/**
 * Asked when the application opens and each time its tab comes back into view.
 * A failure shows no dialog: the next return to the tab asks again.
 */
export const useNotices = (isSignedIn: boolean) => {
  const [notices, setNotices] = useState<INotices | null>(null);
  const [isFetching, setIsFetching] = useState(false);
  const [hasAnswered, setHasAnswered] = useState(false);
  // One read at a time: quick tab switches must not queue several behind the
  // session lock, which the refresh needs too.
  const readInFlight = useRef<Promise<void> | null>(null);
  // A read that outlives its session must not write.
  const sessionNumber = useRef(0);

  const reload = useCallback(() => {
    const readSessionNumber = sessionNumber.current;
    readInFlight.current ??= (async () => {
      setIsFetching(true);
      try {
        const answer = await fetchNotices();
        if (readSessionNumber === sessionNumber.current) setNotices(answer);
      } catch (error) {
        // 401: the session is over, so there is nobody left to ask, and what
        // this person put off must not silence the next one.
        const isSessionOver =
          axios.isAxiosError(error) && error.response?.status === 401;
        if (isSessionOver && readSessionNumber === sessionNumber.current) {
          forgetPutOffAnswers();
          setNotices(null);
        }
      } finally {
        if (readSessionNumber === sessionNumber.current) {
          readInFlight.current = null;
          setIsFetching(false);
          setHasAnswered(true);
        }
      }
    })();
    return readInFlight.current;
  }, []);

  useEffect(() => {
    if (!isSignedIn) return undefined;
    const reloadWhenVisible = () => {
      if (document.visibilityState === "visible") void reload();
    };
    void reload();
    document.addEventListener("visibilitychange", reloadWhenVisible);
    return () => {
      document.removeEventListener("visibilitychange", reloadWhenVisible);
      sessionNumber.current += 1;
      readInFlight.current = null;
      setNotices(null);
      setIsFetching(false);
      setHasAnswered(false);
    };
  }, [isSignedIn, reload]);

  // The answer is written first, so the dialog closes even when reading again
  // fails.
  const markAccepted = useCallback(
    (kind: NoticeKind, version: string) => {
      setNotices((current) =>
        current
          ? {
              ...current,
              [kind]: { ...current[kind], status: "current", version },
            }
          : current
      );
      void reload();
    },
    [reload]
  );

  return {
    notices,
    isReading: isSignedIn && (isFetching || !hasAnswered),
    markAccepted,
    reload,
  };
};

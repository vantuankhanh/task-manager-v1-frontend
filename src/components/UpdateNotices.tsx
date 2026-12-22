import axios from "axios";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import { authentication } from "../auth/authentication";
import { browserNavigation } from "../auth/browserNavigation";
import {
  forgetPutOffAnswers,
  putOffAnswerKeys,
  readPutOffAnswer,
  rememberPutOffAnswer,
} from "../auth/putOffAnswers";
import {
  hasChunkLoadFailed,
  subscribeToChunkLoadFailure,
} from "../chunkLoadFailure";
import { useAuthentication } from "../hooks/use-authentication";
import { useDeployedBuild } from "../hooks/use-deployed-build";
import { useNotices } from "../hooks/use-notices";
import { privacyNoticePath } from "../pages/privacy/privacyNoticeLocation";
import { runningBuild } from "../services/appVersionService";
import {
  acceptNotice,
  IPendingNotice,
  NoticeKind,
  pendingNoticesOf,
} from "../services/noticeService";

const applicationName = "Task Manager";

const noticeOwners: Record<NoticeKind, string> = {
  application: applicationName,
  iam: "VTK IAM",
};

const cancelledNoticeKeys: Record<NoticeKind, string> = {
  application: putOffAnswerKeys.applicationNotice,
  iam: putOffAnswerKeys.iamNotice,
};

// "Got it" cannot be pressed at once: a dialog that appears or changes under a
// pointer must not record a consent with a click meant for something else.
const armingDelayInMilliseconds = 700;

/**
 * Stands for the offered build when the code of a page failed to load. It names
 * the running build, so "Cancel" does not also silence a failure after a later
 * deployment.
 */
const failedChunkBuild = `chunk-load-failed-${runningBuild}`;

interface IAcceptanceFailure {
  kind: NoticeKind;
  version: string;
  code: string;
}

const describeAcceptanceFailure = (
  failure: IAcceptanceFailure | null,
  notice: IPendingNotice
) => {
  if (!failure || failure.kind !== notice.kind) return null;
  if (failure.code === "version_changed") {
    return "The notice just got a newer version, please read it again.";
  }
  if (failure.version !== notice.version) return null;
  return failure.code === "withdrawal_pending"
    ? "Not recorded, because you have asked to withdraw your consent."
    : "Your answer could not be recorded. Please try again.";
};

const dialogWidth = { width: "min(30rem, calc(100vw - 2rem))" };

/**
 * The two dialogs of ADR-021 of VTK IAM, never at the same time: the personal
 * data notices first, then the new build. "Cancel" records nothing on the
 * server; this tab remembers it and asks again only for a later version or in
 * a new tab (D91).
 */
const UpdateNotices = () => {
  const { pathname } = useLocation();
  const { isSignedIn } = useAuthentication();
  const { notices, isReading, markAccepted, reload } = useNotices(isSignedIn);
  const deployedBuild = useDeployedBuild();
  const hasChunkFailed = useSyncExternalStore(
    subscribeToChunkLoadFailure,
    hasChunkLoadFailed
  );

  const [cancelledVersions, setCancelledVersions] = useState<
    Record<NoticeKind, string | null>
  >(() => ({
    application: readPutOffAnswer(cancelledNoticeKeys.application),
    iam: readPutOffAnswer(cancelledNoticeKeys.iam),
  }));
  const [dismissedBuild, setDismissedBuild] = useState(() =>
    readPutOffAnswer(putOffAnswerKeys.build)
  );
  const [isAccepting, setIsAccepting] = useState(false);
  const [failure, setFailure] = useState<IAcceptanceFailure | null>(null);

  // The notice page opens in a new tab from the dialog, and must stay readable.
  const noticeToShow =
    isSignedIn && pathname !== privacyNoticePath
      ? (pendingNoticesOf(notices).find(
          (notice) => notice.version !== cancelledVersions[notice.kind]
        ) ?? null)
      : null;
  const newerBuild =
    deployedBuild && deployedBuild !== runningBuild ? deployedBuild : null;
  const candidateBuild = hasChunkFailed
    ? (newerBuild ?? failedChunkBuild)
    : newerBuild;
  const offeredBuild =
    candidateBuild === dismissedBuild ? null : candidateBuild;

  // A dialog that is open is never turned into the other one: a click meant to
  // reload must not record an acceptance of a notice nobody has read. So the
  // build dialog stays until it is answered, and it does not open while the
  // notices are still being read, because the notice goes first.
  const [shownDialog, setShownDialog] = useState<NoticeKind | "build" | null>(
    null
  );
  let nextDialog: NoticeKind | "build" | null = null;
  if (shownDialog === "build" && offeredBuild) nextDialog = "build";
  else if (noticeToShow) nextDialog = noticeToShow.kind;
  else if (offeredBuild && !isReading) nextDialog = "build";
  if (nextDialog !== shownDialog) setShownDialog(nextDialog);

  const shownNoticeKey =
    noticeToShow && nextDialog === noticeToShow.kind
      ? `${noticeToShow.kind}-${noticeToShow.version}`
      : null;
  const [armedNoticeKey, setArmedNoticeKey] = useState<string | null>(null);
  useEffect(() => {
    if (!shownNoticeKey) return undefined;
    const timer = window.setTimeout(
      () => setArmedNoticeKey(shownNoticeKey),
      armingDelayInMilliseconds
    );
    return () => {
      window.clearTimeout(timer);
      setArmedNoticeKey(null);
    };
  }, [shownNoticeKey]);

  const cancelNotice = ({ kind, version }: IPendingNotice) => {
    rememberPutOffAnswer(cancelledNoticeKeys[kind], version);
    setCancelledVersions((versions) => ({ ...versions, [kind]: version }));
  };

  const dismissBuild = (build: string) => {
    rememberPutOffAnswer(putOffAnswerKeys.build, build);
    setDismissedBuild(build);
  };

  const accept = async ({ kind, version }: IPendingNotice) => {
    setIsAccepting(true);
    setFailure(null);
    try {
      await acceptNotice(kind, version);
      markAccepted(kind, version);
    } catch (error) {
      const response = axios.isAxiosError(error) ? error.response : undefined;
      // The session is over: the sign-in page with its button, never the
      // IAM sign-in by itself (D105 (b) of VTK IAM).
      if (response?.status === 401) {
        forgetPutOffAnswers();
        authentication.showSignInPage();
        return;
      }
      setFailure({
        kind,
        version,
        code: String(response?.data?.error ?? ""),
      });
      // 409: read again, so the dialog shows the new version or closes.
      // "Got it" stays busy meanwhile, so the old version is not sent twice.
      if (response?.status === 409) await reload();
    } finally {
      setIsAccepting(false);
    }
  };

  if (noticeToShow && nextDialog === noticeToShow.kind) {
    const owner = noticeOwners[noticeToShow.kind];
    const failureMessage = describeAcceptanceFailure(failure, noticeToShow);
    return (
      <Dialog
        // A new version is a new dialog, never new text in an open one.
        key={shownNoticeKey}
        visible
        modal
        blockScroll
        draggable={false}
        resizable={false}
        style={dialogWidth}
        header={`New version of the ${owner} personal data notice`}
        onHide={() => cancelNotice(noticeToShow)}
        footer={
          <div>
            <Button
              autoFocus
              outlined
              label="Cancel"
              onClick={() => cancelNotice(noticeToShow)}
            />
            <Button
              label="Got it"
              loading={isAccepting}
              disabled={armedNoticeKey !== shownNoticeKey}
              onClick={() => void accept(noticeToShow)}
            />
          </div>
        }
      >
        <div className="flex flex-column gap-3 line-height-3">
          <p className="m-0">
            {owner} has updated its notice since the version you agreed to.
            Please read the new one.
          </p>
          <a
            href={noticeToShow.url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-primary"
          >
            Read the notice (version {noticeToShow.version}, opens in a new tab)
          </a>
          {noticeToShow.hasSensitiveData ? (
            <p className="m-0">
              This application keeps some data that the law treats as sensitive
              personal data. The notice says which.
            </p>
          ) : null}
          <p className="m-0">
            Pressing "Got it" means you agree to version {noticeToShow.version}{" "}
            of the notice.
          </p>
          <p className="m-0 text-600">
            "Cancel" stops asking in this tab; you are asked again the next
            time you open the application.
          </p>
          {failureMessage ? (
            <p role="alert" className="m-0 text-red-600">
              {failureMessage}
            </p>
          ) : null}
        </div>
      </Dialog>
    );
  }

  if (nextDialog !== "build" || !offeredBuild) return null;

  return (
    <Dialog
      key="build"
      visible
      modal
      blockScroll
      draggable={false}
      resizable={false}
      style={dialogWidth}
      header="A new version is available"
      onHide={() => dismissBuild(offeredBuild)}
      footer={
        <div>
          <Button
            autoFocus
            outlined
            label="Cancel"
            onClick={() => dismissBuild(offeredBuild)}
          />
          <Button label="Got it" onClick={() => browserNavigation.reloadPage()} />
        </div>
      }
    >
      <p className="m-0 line-height-3">
        {hasChunkFailed
          ? `This page could not be loaded, probably because ${applicationName} was just updated. "Got it" reloads it, and you do not need to sign in again.`
          : `${applicationName} has just been updated. "Got it" reloads the page, and you do not need to sign in again. Unsaved changes are lost; press "Cancel" if you want to copy them first.`}
      </p>
    </Dialog>
  );
};

export default UpdateNotices;

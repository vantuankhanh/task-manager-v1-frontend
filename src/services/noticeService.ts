import axios from "axios";
import { authenticationEndpoints } from "../auth/authenticationEndpoints";
import { runWithSessionLock } from "../auth/sessionLock";

/**
 * The two notices routes of the backend: VTK IAM's GET /api/v1/notices and
 * POST /api/v1/notices/acceptances, passed on (ADR-021 of VTK IAM). They use
 * plain axios on purpose: the interceptors of apiClient refresh the session
 * and leave for the sign-in page, which a question asked in the background
 * must never do.
 */
export type NoticeKind = "iam" | "application";

export interface INoticeState {
  status: "current" | "update_pending" | "consent_required" | "none";
  version: string | null;
  url: string | null;
  has_sensitive_data?: boolean;
}

export type INotices = Record<NoticeKind, INoticeState>;

export interface IPendingNotice {
  kind: NoticeKind;
  version: string;
  url: string;
  hasSensitiveData: boolean;
}

// The backend may have to refresh the session and then ask the IAM.
const requestOptions = { withCredentials: true, timeout: 20000 };

/** Null when there is nothing to ask (an older IAM answers 204). */
export const fetchNotices = () =>
  runWithSessionLock(async () => {
    const response = await axios.get(
      authenticationEndpoints.iamNotices(),
      requestOptions
    );
    return response.status === 204 ? null : (response.data as INotices);
  });

export const acceptNotice = (notice: NoticeKind, version: string) =>
  runWithSessionLock(async () => {
    await axios.post(
      authenticationEndpoints.iamNoticeAcceptances(),
      { notice, version },
      requestOptions
    );
  });

/** The notices to ask about, this application's own before the IAM's. */
export const pendingNoticesOf = (notices: INotices | null): IPendingNotice[] =>
  (["application", "iam"] as const).flatMap((kind) => {
    const notice = notices?.[kind];
    if (notice?.status !== "update_pending" || !notice.version || !notice.url) {
      return [];
    }
    return [
      {
        kind,
        version: notice.version,
        url: notice.url,
        hasSensitiveData: notice.has_sensitive_data === true,
      },
    ];
  });

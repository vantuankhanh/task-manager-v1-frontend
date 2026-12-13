import axios from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runWithSessionLock } from "../auth/sessionLock";
import { acceptNotice, fetchNotices, pendingNoticesOf } from "./noticeService";

const waitForQueue = () => new Promise((resolve) => setTimeout(resolve, 5));

/** Holds the session lock, as a running POST /auth/refresh does. */
const holdSessionLock = () => {
  let release = () => {};
  const held = runWithSessionLock(
    () =>
      new Promise<void>((resolve) => {
        release = resolve;
      })
  );
  return { held, release: () => release() };
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the notices calls", () => {
  it("wait for a running refresh, one after the other", async () => {
    const get = vi
      .spyOn(axios, "get")
      .mockResolvedValue({ status: 200, data: {} });
    const post = vi.spyOn(axios, "post").mockResolvedValue({ status: 204 });
    const { held, release } = holdSessionLock();

    const reading = fetchNotices();
    const accepting = acceptNotice("iam", "2027-01-01");
    await waitForQueue();
    expect(get).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();

    release();
    await Promise.all([held, reading, accepting]);
    expect(get).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("go on after a call that failed", async () => {
    vi.spyOn(axios, "get").mockRejectedValueOnce(new Error("offline"));
    vi.spyOn(axios, "post").mockResolvedValue({ status: 204 });

    const reading = fetchNotices();
    const accepting = acceptNotice("application", "2027-01-01");

    await expect(reading).rejects.toThrow("offline");
    await expect(accepting).resolves.toBeUndefined();
  });

  it("answer null for 204, the answer of an older IAM", async () => {
    vi.spyOn(axios, "get").mockResolvedValue({ status: 204, data: "" });

    await expect(fetchNotices()).resolves.toBeNull();
  });
});

describe("pendingNoticesOf", () => {
  const pending = {
    status: "update_pending" as const,
    version: "2027-01-01",
    url: "https://notices.test/privacy",
  };

  it("lists the application notice before the IAM notice", () => {
    expect(
      pendingNoticesOf({ iam: pending, application: pending }).map(
        (notice) => notice.kind
      )
    ).toEqual(["application", "iam"]);
  });

  it("leaves out what cannot or must not be asked", () => {
    expect(pendingNoticesOf(null)).toEqual([]);
    expect(
      pendingNoticesOf({
        application: { ...pending, url: null },
        iam: { ...pending, version: null },
      })
    ).toEqual([]);
  });
});

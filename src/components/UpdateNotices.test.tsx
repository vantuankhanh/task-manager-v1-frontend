import type { InternalAxiosRequestConfig } from "axios";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { putOffAnswerKeys } from "../auth/putOffAnswers";

const apiBaseUrl = "https://api.task-manager.test/api";

interface IFakeAnswer {
  status: number;
  data?: unknown;
}

const noticeState = (status: string, version = "2027-01-01") => ({
  status,
  version,
  url: `https://notices.test/privacy?version=${version}`,
});

/** What the fake server holds; a test changes it while the page is open. */
const createServer = () => ({
  isSignedIn: true,
  application: noticeState("current"),
  iam: noticeState("current"),
  noticesStatus: 200,
  /** When set, the notices answer waits for this promise. */
  noticesMayAnswer: null as Promise<void> | null,
  acceptanceAnswer: { status: 204 } as IFakeAnswer,
  deployedBuild: null as string | null,
  isVersionFileFailing: false,
});

let server: ReturnType<typeof createServer>;
let receivedRequests: { method: string; path: string; body: unknown }[];
let container: HTMLDivElement;
let root: Root;

const advance = (milliseconds = 0) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });

const returnToTab = async () => {
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await advance();
};

const failToLoadChunk = async () => {
  await act(async () => {
    window.dispatchEvent(new Event("vite:preloadError"));
  });
};

/** Mounts a fresh copy of the modules, as one page load does. */
const openPage = async (pathname = "/tasks") => {
  vi.resetModules();
  const axios = (await import("axios")).default;

  const answer = async (path: string): Promise<IFakeAnswer> => {
    if (path === "/me") {
      return server.isSignedIn
        ? {
            status: 200,
            data: { name: "Person", email: "person@example.test", role: 0 },
          }
        : { status: 401 };
    }
    if (path === "/auth/refresh") return { status: 401 };
    if (path === "/auth/notices") {
      // Taken before waiting, as a real answer is written when it is sent.
      const data = { application: server.application, iam: server.iam };
      const status = server.noticesStatus;
      await server.noticesMayAnswer;
      return { status, data: status === 200 ? data : null };
    }
    if (path === "/auth/notices/acceptances") return server.acceptanceAnswer;
    return { status: 404 };
  };

  axios.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const path = (config.url ?? "").replace(apiBaseUrl, "");
    receivedRequests.push({
      method: (config.method ?? "get").toUpperCase(),
      path,
      body: config.data ? JSON.parse(config.data as string) : undefined,
    });
    const { status, data } = await answer(path);
    const response = {
      data: data ?? null,
      status,
      statusText: "",
      headers: {},
      config,
    };
    if (status >= 200 && status < 300) return response;
    throw new axios.AxiosError(
      `Request failed with status code ${status}`,
      "ERR_BAD_RESPONSE",
      config,
      undefined,
      response
    );
  };

  const { browserNavigation } = await import("../auth/browserNavigation");
  const goToExternalUrl = vi
    .spyOn(browserNavigation, "goToExternalUrl")
    .mockImplementation(() => {});
  const reloadPage = vi
    .spyOn(browserNavigation, "reloadPage")
    .mockImplementation(() => {});
  const goToFrontendPath = vi
    .spyOn(browserNavigation, "goToFrontendPath")
    .mockImplementation(() => {});
  vi.spyOn(browserNavigation, "currentFrontendPath").mockReturnValue(pathname);

  const { installChunkLoadFailureWatch } = await import("../chunkLoadFailure");
  installChunkLoadFailureWatch();
  const { authentication } = await import("../auth/authentication");
  const { runningBuild } = await import("../services/appVersionService");
  const UpdateNotices = (await import("./UpdateNotices")).default;

  server.deployedBuild ??= runningBuild;

  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    void authentication.initialize();
    root.render(
      <MemoryRouter initialEntries={[pathname]}>
        <UpdateNotices />
      </MemoryRouter>
    );
  });
  await advance();

  return {
    authentication,
    goToExternalUrl,
    goToFrontendPath,
    reloadPage,
    runningBuild,
  };
};

const closePage = () => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
};

const dialogs = () =>
  Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]'));
const dialogText = () => {
  expect(dialogs().length).toBeLessThanOrEqual(1);
  return dialogs()[0]?.textContent ?? "";
};
const button = (label: string) => {
  const found = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')
  ).find((candidate) => candidate.textContent === label);
  if (!found) throw new Error(`There is no "${label}" button`);
  return found;
};
const press = async (label: string) => {
  await act(async () => {
    button(label).click();
  });
  await advance();
};

const requestsTo = (path: string) =>
  receivedRequests.filter((request) => request.path === path);

const applicationTitle = "New version of the Task Manager personal data notice";
const iamTitle = "New version of the VTK IAM personal data notice";
const buildTitle = "A new version is available";

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"],
  });
  vi.stubEnv("VITE_BASE_URL", apiBaseUrl);
  // The build is only checked outside the development server.
  vi.stubEnv("DEV", false);
  sessionStorage.clear();
  server = createServer();
  receivedRequests = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      if (server.isVersionFileFailing) throw new TypeError("offline");
      return new Response(JSON.stringify({ build: server.deployedBuild }));
    })
  );
});

afterEach(() => {
  closePage();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("when a notice dialog is shown", () => {
  it("shows nothing when both notices are current and the build is the same", async () => {
    await openPage();

    expect(requestsTo("/auth/notices")).toHaveLength(1);
    expect(dialogs()).toHaveLength(0);
  });

  it.each(["consent_required", "none"])(
    "shows nothing for the status %s",
    async (status) => {
      server.application = noticeState(status);
      server.iam = noticeState(status);

      await openPage();

      expect(dialogs()).toHaveLength(0);
    }
  );

  it("shows the notice with its link and the meaning of Got it", async () => {
    server.application = {
      ...noticeState("update_pending"),
      has_sensitive_data: true,
    } as ReturnType<typeof noticeState>;

    await openPage();

    expect(dialogText()).toContain(applicationTitle);
    expect(dialogText()).toContain(
      'Pressing "Got it" means you agree to version 2027-01-01 of the notice.'
    );
    expect(dialogText()).toContain("sensitive personal data");
    const link = dialogs()[0].querySelector("a");
    expect(link?.getAttribute("href")).toBe(server.application.url);
    expect(link?.getAttribute("target")).toBe("_blank");
  });

  it("asks nothing when nobody is signed in", async () => {
    server.isSignedIn = false;
    server.application = noticeState("update_pending");

    await openPage();

    expect(requestsTo("/auth/notices")).toHaveLength(0);
    expect(dialogs()).toHaveLength(0);
  });

  it("stays away from the notice page", async () => {
    server.application = noticeState("update_pending");

    await openPage("/privacy");

    expect(dialogs()).toHaveLength(0);
  });

  it("asks the application notice, then the IAM notice, then the build", async () => {
    server.application = noticeState("update_pending");
    server.iam = noticeState("update_pending");
    server.deployedBuild = "newer-build";

    await openPage();
    expect(dialogText()).toContain(applicationTitle);
    await press("Cancel");
    expect(dialogText()).toContain(iamTitle);
    await press("Cancel");
    expect(dialogText()).toContain(buildTitle);
    await press("Cancel");

    expect(dialogs()).toHaveLength(0);
  });

  it("does not open the build dialog while the notices are still being read", async () => {
    let answerNotices = () => {};
    server.noticesMayAnswer = new Promise<void>((resolve) => {
      answerNotices = resolve;
    });
    server.application = noticeState("update_pending");
    server.deployedBuild = "newer-build";

    await openPage();
    expect(dialogs()).toHaveLength(0);

    await act(async () => answerNotices());
    await advance();
    expect(dialogText()).toContain(applicationTitle);
  });

  it("keeps the dialog away when the notices cannot be read, and asks again on the next return", async () => {
    server.application = noticeState("update_pending");
    server.noticesStatus = 502;
    await openPage();
    expect(dialogs()).toHaveLength(0);

    server.noticesStatus = 200;
    await returnToTab();

    expect(dialogText()).toContain(applicationTitle);
  });

  it("closes the dialog when a later read answers 401", async () => {
    server.application = noticeState("update_pending");
    const { goToExternalUrl } = await openPage();

    server.noticesStatus = 401;
    await returnToTab();

    expect(dialogs()).toHaveLength(0);
    // A question asked in the background never leaves for the sign-in.
    expect(goToExternalUrl).not.toHaveBeenCalled();
  });
});

describe("Got it on a notice", () => {
  beforeEach(() => {
    server.application = noticeState("update_pending");
  });

  it("cannot be pressed for 700 ms, then records that version and closes", async () => {
    await openPage();
    expect(button("Got it").disabled).toBe(true);
    await advance(699);
    expect(button("Got it").disabled).toBe(true);
    await press("Got it");
    expect(requestsTo("/auth/notices/acceptances")).toHaveLength(0);

    await advance(1);
    expect(button("Got it").disabled).toBe(false);
    server.application = noticeState("current");
    await press("Got it");

    expect(requestsTo("/auth/notices/acceptances")).toEqual([
      {
        method: "POST",
        path: "/auth/notices/acceptances",
        body: { notice: "application", version: "2027-01-01" },
      },
    ]);
    expect(dialogs()).toHaveLength(0);
  });

  it("closes even when reading the notices again fails", async () => {
    await openPage();
    await advance(700);
    server.noticesStatus = 502;

    await press("Got it");

    expect(dialogs()).toHaveLength(0);
  });

  it("waits 700 ms again for the IAM dialog that follows", async () => {
    server.iam = noticeState("update_pending", "2027-02-02");
    await openPage();
    await advance(700);
    server.application = noticeState("current");
    await press("Got it");

    expect(dialogText()).toContain(iamTitle);
    expect(button("Got it").disabled).toBe(true);
    await advance(700);
    await press("Got it");

    expect(requestsTo("/auth/notices/acceptances")[1].body).toEqual({
      notice: "iam",
      version: "2027-02-02",
    });
  });

  it("after 409 version_changed reads again and shows the new version with a message", async () => {
    await openPage();
    await advance(700);
    server.acceptanceAnswer = {
      status: 409,
      data: { error: "version_changed" },
    };
    server.application = noticeState("update_pending", "2027-03-03");

    await press("Got it");

    expect(requestsTo("/auth/notices")).toHaveLength(2);
    expect(dialogText()).toContain("version 2027-03-03");
    expect(dialogText()).toContain(
      "The notice just got a newer version, please read it again."
    );
    expect(button("Got it").disabled).toBe(true);
  });

  it("says why when the answer is 409 withdrawal_pending", async () => {
    await openPage();
    await advance(700);
    server.acceptanceAnswer = {
      status: 409,
      data: { error: "withdrawal_pending" },
    };

    await press("Got it");

    expect(dialogs()[0].querySelector('[role="alert"]')?.textContent).toBe(
      "Not recorded, because you have asked to withdraw your consent."
    );
  });

  it("asks to try again after another failure", async () => {
    await openPage();
    await advance(700);
    server.acceptanceAnswer = { status: 502 };

    await press("Got it");

    expect(dialogText()).toContain(
      "Your answer could not be recorded. Please try again."
    );
    expect(button("Got it").disabled).toBe(false);
  });

  it("shows the sign-in page, not the IAM sign-in, when the answer is 401", async () => {
    const { authentication, goToExternalUrl, goToFrontendPath } =
      await openPage();
    await advance(700);
    server.acceptanceAnswer = { status: 401 };

    await press("Got it");

    expect(goToExternalUrl).not.toHaveBeenCalled();
    expect(goToFrontendPath).toHaveBeenCalledTimes(1);
    expect(goToFrontendPath).toHaveBeenCalledWith(
      `/auth/login?${new URLSearchParams({ returnTo: "/tasks" }).toString()}`
    );
    expect(authentication.getCurrentUser()).toBeNull();
  });
});

describe("Cancel on a notice", () => {
  it("records nothing on the server and does not ask again for that version, also after a reload", async () => {
    server.application = noticeState("update_pending");
    await openPage();

    await press("Cancel");

    expect(receivedRequests.filter((request) => request.method !== "GET")).toEqual(
      []
    );
    expect(sessionStorage.getItem(putOffAnswerKeys.applicationNotice)).toBe(
      "2027-01-01"
    );
    await returnToTab();
    expect(dialogs()).toHaveLength(0);

    closePage();
    await openPage();
    expect(dialogs()).toHaveLength(0);
  });

  it("asks again for a later version", async () => {
    server.application = noticeState("update_pending");
    await openPage();
    await press("Cancel");

    server.application = noticeState("update_pending", "2027-03-03");
    await returnToTab();

    expect(dialogText()).toContain("version 2027-03-03");
  });
});

describe("the build dialog", () => {
  const offerNewBuild = async () => {
    const page = await openPage();
    server.deployedBuild = "newer-build";
    await returnToTab();
    expect(dialogText()).toContain(buildTitle);
    return page;
  };

  it("is found by the check every 5 minutes, also for a signed-out person", async () => {
    server.isSignedIn = false;
    await openPage();
    server.deployedBuild = "newer-build";

    await advance(5 * 60_000 - 1);
    expect(dialogs()).toHaveLength(0);
    await advance(1);

    expect(dialogText()).toContain(buildTitle);
  });

  it("is never offered by the development server", async () => {
    vi.stubEnv("DEV", true);
    server.deployedBuild = "newer-build";

    await openPage();
    await advance(5 * 60_000);

    expect(dialogs()).toHaveLength(0);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reloads the page on Got it", async () => {
    const { reloadPage } = await offerNewBuild();

    await press("Got it");

    expect(reloadPage).toHaveBeenCalledTimes(1);
  });

  it("is not asked again for the cancelled build, but is for a newer one", async () => {
    const { reloadPage } = await offerNewBuild();
    await press("Cancel");
    expect(sessionStorage.getItem(putOffAnswerKeys.build)).toBe("newer-build");
    await returnToTab();
    expect(dialogs()).toHaveLength(0);

    server.deployedBuild = "even-newer-build";
    await returnToTab();

    expect(dialogText()).toContain(buildTitle);
    expect(reloadPage).not.toHaveBeenCalled();
  });

  it("never turns into a notice dialog while it is open", async () => {
    await offerNewBuild();

    server.application = noticeState("update_pending");
    await returnToTab();
    expect(dialogText()).toContain(buildTitle);
    expect(dialogText()).not.toContain(applicationTitle);

    await press("Cancel");
    expect(dialogText()).toContain(applicationTitle);
    expect(button("Got it").disabled).toBe(true);
  });

  it("stays open when version.json then fails, and no notice replaces it", async () => {
    await offerNewBuild();

    server.isVersionFileFailing = true;
    await returnToTab();

    expect(dialogText()).toContain(buildTitle);
  });

  it("is offered when the code of a page fails to load, without reloading", async () => {
    const { reloadPage } = await openPage();
    expect(dialogs()).toHaveLength(0);

    await failToLoadChunk();

    expect(dialogText()).toContain(buildTitle);
    expect(reloadPage).not.toHaveBeenCalled();
    await press("Cancel");
    await failToLoadChunk();
    expect(dialogs()).toHaveLength(0);
  });

  it("waits for the notice when a chunk fails while a notice dialog is open", async () => {
    server.application = noticeState("update_pending");
    await openPage();

    await failToLoadChunk();
    expect(dialogText()).toContain(applicationTitle);
    await press("Cancel");

    expect(dialogText()).toContain(buildTitle);
  });
});

describe("the end of a session", () => {
  it.each(["signOut", "signInWithAnotherAccount"] as const)(
    "%s forgets what was put off, so the next person in this tab is asked",
    async (method) => {
      server.application = noticeState("update_pending");
      const { authentication } = await openPage();
      await press("Cancel");
      sessionStorage.setItem(putOffAnswerKeys.iamNotice, "2027-01-01");
      sessionStorage.setItem(putOffAnswerKeys.build, "newer-build");
      sessionStorage.setItem("unrelated-key", "kept");

      await act(async () => {
        // The fake backend has no sign-out route, so only the forgetting matters.
        await authentication[method]().catch(() => undefined);
      });

      Object.values(putOffAnswerKeys).forEach((storageKey) =>
        expect(sessionStorage.getItem(storageKey)).toBeNull()
      );
      expect(sessionStorage.getItem("unrelated-key")).toBe("kept");

      closePage();
      await openPage();
      expect(dialogText()).toContain(applicationTitle);
    }
  );

  it("forgets what was put off when the refresh says the session is over", async () => {
    sessionStorage.setItem(putOffAnswerKeys.build, "newer-build");
    server.isSignedIn = false;

    await openPage();

    expect(requestsTo("/auth/refresh")).toHaveLength(1);
    expect(sessionStorage.getItem(putOffAnswerKeys.build)).toBeNull();
  });
});

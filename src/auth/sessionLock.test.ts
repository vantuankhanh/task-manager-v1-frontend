import axios from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchNotices } from "../services/noticeService";
import { createIamAuthenticationProvider } from "./iamAuthenticationProvider";

afterEach(() => {
  delete (navigator as { locks?: unknown }).locks;
  vi.restoreAllMocks();
});

describe("the Web Lock of the session", () => {
  it("is the same lock for the refresh and for the notices calls", async () => {
    const requestedLockNames: string[] = [];
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: (lockName: string, task: () => Promise<unknown>) => {
          requestedLockNames.push(lockName);
          return task();
        },
      },
    });
    vi.spyOn(axios, "get").mockResolvedValue({ status: 204 });
    vi.spyOn(axios, "post").mockResolvedValue({ status: 204 });
    const apiClient = axios.create();
    let isFirstAttempt = true;
    apiClient.defaults.adapter = async (config) => {
      const response = {
        data: null,
        status: isFirstAttempt ? 401 : 200,
        statusText: "",
        headers: {},
        config,
      };
      if (!isFirstAttempt) return response;
      isFirstAttempt = false;
      throw new axios.AxiosError("401", "ERR", config, undefined, response);
    };
    createIamAuthenticationProvider({
      apiClient,
      getCurrentUser: () => null,
      setCurrentUser: () => {},
    });

    await apiClient.get("/task");
    await fetchNotices();

    expect(requestedLockNames).toEqual([
      "task-manager-v1-session-refresh",
      "task-manager-v1-session-refresh",
    ]);
  });
});

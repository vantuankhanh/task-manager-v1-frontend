import { describe, expect, it } from "vitest";
import { readReturnToPath, signInPagePathFor } from "./signInAttemptMarker";

describe("signInPagePathFor", () => {
  it("needs no parameter for the start page", () => {
    expect(signInPagePathFor("/")).toBe("/auth/login");
  });

  it("keeps a path with a query in one encoded returnTo parameter", () => {
    expect(signInPagePathFor("/tasks?view=board&page=2")).toBe(
      "/auth/login?returnTo=%2Ftasks%3Fview%3Dboard%26page%3D2"
    );
  });

  it("is read back unchanged by readReturnToPath", () => {
    const returnToPath = "/tasks?view=board&search=a+b%20c#first";
    const signInPage = new URL(
      signInPagePathFor(returnToPath),
      "https://task-manager.test"
    );

    expect(signInPage.pathname).toBe("/auth/login");
    expect(readReturnToPath(signInPage.search)).toBe(returnToPath);
  });
});

describe("readReturnToPath", () => {
  it("gives the start page when the parameter is missing", () => {
    expect(readReturnToPath("")).toBe("/");
    expect(readReturnToPath("?signInAttempt=1")).toBe("/");
  });
});

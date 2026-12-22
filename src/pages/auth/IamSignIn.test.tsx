import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { signIn } = vi.hoisted(() => ({ signIn: vi.fn() }));

vi.mock("../../hooks/use-authentication", () => ({
  useAuthentication: () => ({ isSignedIn: false, signIn }),
}));

import IamSignIn from "./IamSignIn";

let container: HTMLDivElement;
let root: Root;

const renderAt = async (frontendPath: string) => {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[frontendPath]}>
        <IamSignIn />
      </MemoryRouter>
    );
  });
};

const pressSignIn = async () => {
  const button = container.querySelector("button");
  if (!button) {
    throw new Error("There is no sign-in button");
  }
  await act(async () => {
    button.click();
  });
};

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  signIn.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("the sign-in button (D105 (b) of VTK IAM)", () => {
  it("brings the person back to the page named in returnTo", async () => {
    await renderAt("/auth/login?returnTo=%2Fprojects");

    await pressSignIn();

    expect(signIn.mock.calls).toEqual([["/projects"]]);
  });

  it("goes back to the start page without returnTo", async () => {
    await renderAt("/auth/login");

    await pressSignIn();

    expect(signIn.mock.calls).toEqual([["/"]]);
  });

  it("warns about cookies after a sign-in that did not complete and keeps the return path", async () => {
    await renderAt("/auth/login?returnTo=%2Fprojects&signInAttempt=1");

    expect(container.textContent).toContain(
      "Please allow cookies for this site"
    );
    await pressSignIn();
    expect(signIn.mock.calls).toEqual([["/projects"]]);
  });
});

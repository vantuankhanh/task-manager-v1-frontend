import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { signIn, session } = vi.hoisted(() => ({
  signIn: vi.fn(),
  session: { isPresent: false },
}));

vi.mock("../hooks/use-authentication", () => ({
  useAuthentication: () => ({ isSignedIn: session.isPresent, signIn }),
}));
vi.mock("../auth/authentication", () => ({
  authentication: { isSessionPresent: () => session.isPresent, signIn },
}));

import LoginPrivateRoute from "./LoginPrivateRoute";

let container: HTMLDivElement;
let root: Root;

// Shows where the router is, so a test can see a redirect.
const LocationProbe = () => {
  const location = useLocation();
  return (
    <output data-testid="location">
      {location.pathname + location.search}
    </output>
  );
};

const renderAt = async (frontendPath: string) => {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[frontendPath]}>
        <Routes>
          <Route path="/auth/login" element={<p>Sign-in page</p>} />
          <Route
            path="*"
            element={
              <LoginPrivateRoute>
                <p>Private page</p>
              </LoginPrivateRoute>
            }
          />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    );
  });
};

const currentPath = () =>
  container.querySelector('[data-testid="location"]')?.textContent;

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  signIn.mockReset();
  session.isPresent = false;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("a private page without a session", () => {
  it("shows the sign-in page, keeping the requested path, and starts no sign-in (D105 (b) of VTK IAM)", async () => {
    await renderAt("/tasks?view=board");

    expect(currentPath()).toBe("/auth/login?returnTo=%2Ftasks%3Fview%3Dboard");
    expect(container.textContent).toContain("Sign-in page");
    expect(container.textContent).not.toContain("Private page");
    expect(signIn).not.toHaveBeenCalled();
  });

  it("shows the sign-in page with the path and the marker when a sign-in did not complete", async () => {
    await renderAt("/tasks?view=board&signInAttempt=1");

    expect(currentPath()).toBe(
      "/auth/login?returnTo=%2Ftasks%3Fview%3Dboard&signInAttempt=1"
    );
    expect(signIn).not.toHaveBeenCalled();
  });
});

describe("a private page with a session", () => {
  beforeEach(() => {
    session.isPresent = true;
  });

  it("shows the page at the requested path", async () => {
    await renderAt("/tasks?view=board");

    expect(container.textContent).toContain("Private page");
    expect(currentPath()).toBe("/tasks?view=board");
  });

  it("removes the marker of the sign-in from the address", async () => {
    await renderAt("/tasks?view=board&signInAttempt=1");

    expect(container.textContent).toContain("Private page");
    expect(currentPath()).toBe("/tasks?view=board");
    expect(signIn).not.toHaveBeenCalled();
  });
});

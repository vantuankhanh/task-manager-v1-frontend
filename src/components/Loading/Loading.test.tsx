import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { session } = vi.hoisted(() => ({ session: { isSignedIn: true } }));

vi.mock("../../hooks/use-authentication", () => ({
  useAuthentication: () => ({ isSignedIn: session.isSignedIn }),
}));
vi.mock("../../store/store", () => ({
  useAppSelector: () => ({ isLoading: true }),
}));

import Loading from "./Loading";

let container: HTMLDivElement;
let root: Root;

const renderOverlay = async () => {
  await act(async () => {
    root.render(<Loading />);
  });
  return container.firstElementChild as HTMLDivElement;
};

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("the loading overlay", () => {
  it("covers the page while a signed-in person waits", async () => {
    session.isSignedIn = true;

    const overlay = await renderOverlay();

    expect(overlay.classList.contains("fixed")).toBe(true);
  });

  it("leaves the sign-in page usable after the session ended during a request (D105 (b) of VTK IAM)", async () => {
    session.isSignedIn = false;

    const overlay = await renderOverlay();

    expect(overlay.classList.contains("hidden")).toBe(true);
  });
});

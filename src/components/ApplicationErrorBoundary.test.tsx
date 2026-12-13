import { act, lazy, ReactNode, Suspense } from "react";
import { createRoot, Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { browserNavigation } from "../auth/browserNavigation";
import ApplicationErrorBoundary from "./ApplicationErrorBoundary";

let container: HTMLDivElement;
let root: Root;

const secretErrorMessage = "internal detail that must stay hidden";

const BrokenPage = () => {
  throw new Error(secretErrorMessage);
};

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  // React logs every error that reaches a boundary, which would only add noise.
  vi.spyOn(console, "error").mockImplementation(() => {});
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

const renderInBoundary = async (children: ReactNode) => {
  await act(async () => {
    root.render(<ApplicationErrorBoundary>{children}</ApplicationErrorBoundary>);
  });
};

describe("ApplicationErrorBoundary", () => {
  it("renders its children when nothing fails", async () => {
    await renderInBoundary(<p>Healthy page</p>);

    expect(container.textContent).toContain("Healthy page");
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it("shows a fixed message without the error detail when a child throws", async () => {
    await renderInBoundary(<BrokenPage />);

    const alert = container.querySelector('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(alert?.textContent).toContain("Something went wrong");
    expect(container.textContent).not.toContain(secretErrorMessage);
  });

  it("reloads the page exactly once when the button is pressed", async () => {
    const reloadPage = vi
      .spyOn(browserNavigation, "reloadPage")
      .mockImplementation(() => {});
    await renderInBoundary(<BrokenPage />);
    expect(reloadPage).not.toHaveBeenCalled();

    const reloadButton = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.includes("Reload the page")
    );
    expect(reloadButton).toBeDefined();
    await act(async () => {
      reloadButton?.click();
    });

    expect(reloadPage).toHaveBeenCalledTimes(1);
  });

  it("catches a lazy page whose file cannot be loaded", async () => {
    const MissingPage = lazy(() =>
      Promise.reject(new Error("Failed to fetch dynamically imported module"))
    );

    await renderInBoundary(
      <Suspense fallback={<p>Waiting for the page</p>}>
        <MissingPage />
      </Suspense>
    );

    expect(container.querySelector('[role="alert"]')).not.toBeNull();
    expect(container.textContent).toContain("Something went wrong");
    expect(container.textContent).not.toContain(
      "Failed to fetch dynamically imported module"
    );
  });
});

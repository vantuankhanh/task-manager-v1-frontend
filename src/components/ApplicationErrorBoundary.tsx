import { Button } from "primereact/button";
import { Component, ReactNode } from "react";
import { browserNavigation } from "../auth/browserNavigation";
import { isRecoveringFromChunkLoadError } from "../chunkLoadRecovery";
import LoadingLazy from "./Loading/LoadingLazy";

interface IApplicationErrorBoundaryProps {
  children: ReactNode;
}

interface IApplicationErrorBoundaryState {
  hasError: boolean;
}

/**
 * Without a boundary, React removes the whole page when a render fails or a
 * lazy page cannot be loaded, which leaves it white (D57 of the VTK IAM
 * follow-up plan). The text is fixed: no error detail is shown.
 */
class ApplicationErrorBoundary extends Component<
  IApplicationErrorBoundaryProps,
  IApplicationErrorBoundaryState
> {
  state: IApplicationErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): IApplicationErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    if (isRecoveringFromChunkLoadError()) {
      return <LoadingLazy />;
    }

    return (
      <div
        role="alert"
        className="surface-ground flex align-items-center justify-content-center min-h-screen min-w-screen overflow-hidden"
      >
        <div className="surface-card py-6 px-5 sm:px-8 flex flex-column align-items-center border-round-3xl">
          <div
            className="flex justify-content-center align-items-center bg-pink-500 border-circle"
            style={{ height: "3.2rem", width: "3.2rem" }}
          >
            <i className="pi pi-fw pi-exclamation-circle text-2xl text-white"></i>
          </div>
          <h1 className="text-900 font-bold text-3xl mb-2">
            Something went wrong
          </h1>
          <div className="text-600 mb-5 text-center">
            The page could not be shown. Please reload it.
          </div>
          <Button
            icon="pi pi-refresh"
            label="Reload the page"
            onClick={() => browserNavigation.reloadPage()}
          />
        </div>
      </div>
    );
  }
}

export default ApplicationErrorBoundary;

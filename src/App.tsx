import { Suspense } from "react";
import { ToastContainer } from "react-toastify";
import ApplicationErrorBoundary from "./components/ApplicationErrorBoundary";
import Loading from "./components/Loading/Loading";
import LoadingLazy from "./components/Loading/LoadingLazy";
import UpdateNotices from "./components/UpdateNotices";
import useScrollToTop from "./hooks/use-scroll-to-top";
import Router from "./routes/routes";

const App = () => {
  useScrollToTop();

  return (
    <>
      {/* The authentication gate sits inside Router, so /privacy renders without it (ADR-020 of VTK IAM). */}
      {/* Their own boundary and fallback keep the dialogs mounted when a page
          fails to load or is still loading (ADR-021 of VTK IAM). */}
      <ApplicationErrorBoundary>
        <Suspense fallback={<LoadingLazy />}>
          <Router />
        </Suspense>
      </ApplicationErrorBoundary>
      <UpdateNotices />
      <ToastContainer
        position="top-right"
        autoClose={2000}
        limit={3}
        hideProgressBar
        newestOnTop={false}
        closeOnClick
        rtl={false}
        pauseOnFocusLoss={false}
        pauseOnHover={false}
      />
      <Loading />
    </>
  );
};

export default App;

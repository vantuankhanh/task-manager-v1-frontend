import "primeflex/primeflex.css";
import "primeicons/primeicons.css";
import { PrimeReactProvider } from "primereact/api";
import "primereact/resources/primereact.css";
import "primereact/resources/themes/lara-light-cyan/theme.css";
import { Suspense } from "react";
import ReactDOM from "react-dom/client";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import "react-toastify/dist/ReactToastify.css";
import App from "./App.tsx";
import { installChunkLoadFailureWatch } from "./chunkLoadFailure.ts";
import ApplicationErrorBoundary from "./components/ApplicationErrorBoundary.tsx";
import LoadingLazy from "./components/Loading/LoadingLazy.tsx";
import "./index.css";
import { LayoutProvider } from "./layout/context/layoutcontext.tsx";
import { store } from "./store/store.ts";
import "./style/layout/layout.scss";

installChunkLoadFailureWatch();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <ApplicationErrorBoundary>
    <Provider store={store}>
      <PrimeReactProvider>
        <LayoutProvider>
          {/* React Router 7 navigates inside a React transition by default, which
              keeps the old page on screen, without the loading text, while the code
              of the next page downloads. */}
          <BrowserRouter useTransitions={false}>
            <Suspense fallback={<LoadingLazy />}>
              <App />
            </Suspense>
          </BrowserRouter>
        </LayoutProvider>
      </PrimeReactProvider>
    </Provider>
  </ApplicationErrorBoundary>
);

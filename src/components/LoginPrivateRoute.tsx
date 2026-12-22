import { Navigate, useLocation } from "react-router-dom";
import { authentication } from "../auth/authentication";
import {
  addSignInAttemptMarker,
  hasSignInAttemptMarker,
  removeSignInAttemptMarker,
  signInPagePathFor,
} from "../auth/signInAttemptMarker";
import { useAuthentication } from "../hooks/use-authentication";

interface ILoginPrivateRouteProps {
  children: JSX.Element;
}

const LoginPrivateRoute = ({ children }: ILoginPrivateRouteProps) => {
  const { isSignedIn } = useAuthentication();
  const location = useLocation();

  const requestedPath = location.pathname + location.search;
  const isSessionPresent = isSignedIn && authentication.isSessionPresent();
  // The browser is just back from a sign-in that started here
  const isBackFromSignIn = hasSignInAttemptMarker(location.search);

  if (!isSessionPresent) {
    const signInPageForRequestedPath = signInPagePathFor(
      removeSignInAttemptMarker(requestedPath)
    );
    if (isBackFromSignIn) {
      // Signed in at the IAM but still no session here: stop, do not go round again.
      return (
        <Navigate
          to={addSignInAttemptMarker(signInPageForRequestedPath)}
          replace
        />
      );
    }
    // The sign-in page with its button, never a sign-in started by itself:
    // the IAM session may still be alive after "only this application" was
    // chosen at the sign-out, and would sign the person in again without a
    // question (D105 (b) of VTK IAM).
    return <Navigate to={signInPageForRequestedPath} replace />;
  }

  if (isBackFromSignIn) {
    return <Navigate to={removeSignInAttemptMarker(requestedPath)} replace />;
  }

  return <div>{children}</div>;
};

export default LoginPrivateRoute;

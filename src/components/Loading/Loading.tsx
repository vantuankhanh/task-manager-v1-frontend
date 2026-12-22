import { memo } from "react";
import { useAuthentication } from "../../hooks/use-authentication";
import { useAppSelector } from "../../store/store";

const Loading = memo(() => {
  const { isLoading } = useAppSelector((s) => s.loadingStore);
  const { isSignedIn } = useAuthentication();
  // Only private pages ask for this overlay. A request that found the session
  // over never settles, so its page never takes the overlay away, and it must
  // not cover the button of the sign-in page (D105 (b) of VTK IAM).
  const isShown = isLoading && isSignedIn;

  return (
    <div
      className={`h-screen w-screen ${
        isShown ? "fixed top-0 left-0 bg-bluegray-300 opacity-50" : "hidden"
      }`}
      style={{ zIndex: 9999 }}
    >
      <div className="h-full w-full gap-3 flex justify-content-center align-items-center">
        <div className="pi pi-spin pi-spinner"></div>
        <p className="text-lg font-bold">Loading...</p>
      </div>
    </div>
  );
});

export default Loading;

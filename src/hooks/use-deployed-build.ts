import { useEffect, useState } from "react";
import { fetchDeployedBuild } from "../services/appVersionService";

const checkIntervalInMilliseconds = 5 * 60_000;

/**
 * Reads version.json every 5 minutes while the tab is visible and each time it
 * comes back into view (ADR-021 section 4 of VTK IAM). The development server
 * has no version.json, so nothing is checked there.
 */
export const useDeployedBuild = () => {
  const [deployedBuild, setDeployedBuild] = useState<string | null>(null);

  useEffect(() => {
    if (import.meta.env.DEV) return undefined;
    let isMounted = true;
    const checkWhenVisible = () => {
      if (document.visibilityState !== "visible") return;
      fetchDeployedBuild().then(
        (build) => {
          if (isMounted) setDeployedBuild(build);
        },
        () => undefined
      );
    };
    checkWhenVisible();
    const interval = window.setInterval(
      checkWhenVisible,
      checkIntervalInMilliseconds
    );
    document.addEventListener("visibilitychange", checkWhenVisible);
    return () => {
      isMounted = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", checkWhenVisible);
    };
  }, []);

  return deployedBuild;
};

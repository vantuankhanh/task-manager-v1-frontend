/** The build identifier this tab is running (written by vite.config.ts). */
export const runningBuild: string = __APP_BUILD__;

/**
 * The build the server serves now. It rejects when that cannot be told
 * (offline, no file, index.html answered instead), so the last answer is kept
 * and an open "new version" dialog does not turn into another one.
 */
export const fetchDeployedBuild = async (): Promise<string> => {
  const response = await fetch("/version.json", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`version.json answered ${response.status}`);
  }
  const body = (await response.json()) as { build?: unknown };
  if (typeof body.build !== "string" || !body.build) {
    throw new Error("version.json names no build");
  }
  return body.build;
};

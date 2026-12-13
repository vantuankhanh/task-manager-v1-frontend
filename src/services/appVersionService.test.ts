import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchDeployedBuild } from "./appVersionService";

const answerWith = (body: string, status = 200) => {
  const fakeFetch = vi.fn(async () => new Response(body, { status }));
  vi.stubGlobal("fetch", fakeFetch);
  return fakeFetch;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchDeployedBuild", () => {
  it("reads version.json past the cache", async () => {
    const fakeFetch = answerWith('{"build":"abc-2027"}');

    await expect(fetchDeployedBuild()).resolves.toBe("abc-2027");
    expect(fakeFetch).toHaveBeenCalledWith("/version.json", {
      cache: "no-store",
    });
  });

  it.each([
    ["the file is missing", "{}", 404],
    ["index.html answers instead", "<!doctype html>", 200],
    ["it names no build", "{}", 200],
    ["the build is empty", '{"build":""}', 200],
    ["the build is not text", '{"build":7}', 200],
  ])("rejects when %s, so the last answer is kept", async (_, body, status) => {
    answerWith(body, status);

    await expect(fetchDeployedBuild()).rejects.toThrow();
  });
});

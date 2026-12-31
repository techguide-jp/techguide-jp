import { isRedirect } from "@sveltejs/kit";
import { describe, expect, it, vi } from "vitest";
import { GET } from "../src/routes/auth/github/+server";

vi.mock("$lib/server/env", () => ({
  env: {
    appOrigin: "https://app.example.com",
    githubClientId: "test-client",
  },
  requireEnv: (value: string) => value,
}));

describe("GitHubログインの開始", () => {
  it("GitHub認証へ転送し、通知先の同期に必要な権限と復帰先を維持する", async () => {
    const cookies = { set: vi.fn() };
    const target = "/work/preferences/2027-01";
    const url = new URL("https://app.example.com/auth/github");
    url.searchParams.set("returnTo", target);
    const result = await GET({
      cookies,
      url,
    } as unknown as Parameters<typeof GET>[0]).catch((error: unknown) => error);
    if (!isRedirect(result)) throw result;
    expect(result.status).toBe(303);
    const destination = new URL(result.location);
    expect(destination.origin).toBe("https://github.com");
    expect(destination.pathname).toBe("/login/oauth/authorize");
    const params = destination.searchParams;
    expect(params.get("scope")).toBe("read:user user:email");
    expect(params.get("redirect_uri")).toBe(
      "https://app.example.com/auth/github/callback",
    );
    expect(params.get("state")).toBeTruthy();
    expect(cookies.set).toHaveBeenCalledWith(
      "tg_github_oauth_state",
      params.get("state"),
      expect.objectContaining({ httpOnly: true, secure: true }),
    );
    expect(cookies.set).toHaveBeenCalledWith(
      "tg_login_return",
      target,
      expect.objectContaining({ httpOnly: true, secure: true }),
    );
  });

  it("別のホストからは設定済みのアプリへ戻し、外部の復帰先は引き継がない", async () => {
    const url = new URL(
      "https://alias.example.com/auth/github?returnTo=https://other.example.com/",
    );
    const cookies = { set: vi.fn() };
    await expect(
      GET({ cookies, url } as unknown as Parameters<typeof GET>[0]),
    ).rejects.toMatchObject({
      status: 303,
      location: "https://app.example.com/auth/github?returnTo=%2Fwork",
    });
    expect(cookies.set).not.toHaveBeenCalled();
  });
});

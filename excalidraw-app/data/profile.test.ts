import { safeGithubAvatarUrl, singleLineLabel } from "./profile";

describe("profile display data", () => {
  it("keeps a GitHub avatar and drops any other url", () => {
    expect(
      safeGithubAvatarUrl("https://avatars.githubusercontent.com/u/1?v=4"),
    ).toBe("https://avatars.githubusercontent.com/u/1?v=4");
    expect(safeGithubAvatarUrl("https://evil.example/a.png")).toBeNull();
    const scriptScheme = String.fromCharCode(
      106,
      97,
      118,
      97,
      115,
      99,
      114,
      105,
      112,
      116,
    );
    expect(safeGithubAvatarUrl(`${scriptScheme}:alert(1)`)).toBeNull();
    expect(
      safeGithubAvatarUrl(
        "https://user:pass@avatars.githubusercontent.com/u/1",
      ),
    ).toBeNull();
  });

  it("collapses a title onto one line", () => {
    expect(singleLineLabel("Hola\n\nBorrar la cuenta", "Untitled")).toBe(
      "Hola Borrar la cuenta",
    );
  });
});

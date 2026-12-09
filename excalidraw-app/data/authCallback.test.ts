import { readAuthCallbackError, stripAuthCallbackError } from "./authCallback";

describe("auth callback errors", () => {
  it("reads a rejected signup from the query string", () => {
    const href =
      "https://draw.roger.biz/?error=server_error&error_code=unexpected_failure&error_description=Hook+rejected";
    expect(readAuthCallbackError(href)).toEqual({
      error: "server_error",
      errorCode: "unexpected_failure",
      description: "Hook rejected",
    });
    expect(stripAuthCallbackError(href)).toBe("https://draw.roger.biz/");
  });

  it("reads the same error from the hash and keeps other hash keys", () => {
    const href =
      "https://draw.roger.biz/#error=access_denied&error_description=No&room=abc";
    expect(readAuthCallbackError(href)?.error).toBe("access_denied");
    expect(stripAuthCallbackError(href)).toBe(
      "https://draw.roger.biz/#room=abc",
    );
  });

  it("ignores a normal editor url", () => {
    expect(readAuthCallbackError("https://draw.roger.biz/#room=abc")).toBe(
      null,
    );
  });
});

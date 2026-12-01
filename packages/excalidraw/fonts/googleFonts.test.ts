import {
  getFontFamilyString,
  getRegisteredGoogleFontFamily,
} from "@excalidraw/common";

import {
  describeGoogleFont,
  googleFontStylesheetUrl,
  searchGoogleFonts,
} from "./googleFonts";

describe("google fonts", () => {
  it("ranks an exact family name ahead of longer matches", () => {
    expect(searchGoogleFonts("roboto")[0]).toBe("Roboto");
    expect(searchGoogleFonts("inter")[0]).toBe("Inter");
    expect(searchGoogleFonts("")).toEqual([]);
  });

  it("registers only catalog names and points the stylesheet at Google", () => {
    expect(describeGoogleFont("Not A Real Font")).toBeNull();
    expect(googleFontStylesheetUrl("Not A Real Font")).toBeNull();

    const id = describeGoogleFont("Roboto");
    expect(id).toEqual(expect.any(Number));
    expect(getRegisteredGoogleFontFamily(id!)).toBe("Roboto");
    expect(getFontFamilyString({ fontFamily: id! })).toBe(
      `"Roboto", sans-serif, Segoe UI Emoji`,
    );
    expect(googleFontStylesheetUrl("Roboto")).toBe(
      "https://fonts.googleapis.com/css2?family=Roboto&display=swap",
    );
    expect(googleFontStylesheetUrl("Open Sans")).toBe(
      "https://fonts.googleapis.com/css2?family=Open+Sans&display=swap",
    );
  });
});

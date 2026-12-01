import { Popover } from "radix-ui";
import clsx from "clsx";
import React, { useCallback, useEffect, useRef, useState } from "react";

import {
  FONT_FAMILY,
  FONT_TOP_PICKS_SLOTS,
  getFontFamilyString,
  getRegisteredGoogleFontFamily,
} from "@excalidraw/common";

import type { FontFamilyValues } from "@excalidraw/element/types";

import { Fonts } from "../../fonts";
import {
  ensureGoogleFont,
  JETBRAINS_MONO_FONT_FAMILY,
} from "../../fonts/googleFonts";
import { t } from "../../i18n";
import { ButtonSeparator } from "../ButtonSeparator";
import { TopPicksContextMenu } from "../TopPicksDnD/TopPicksContextMenu";
import {
  getTopPickReorderOffset,
  TopPicksDnDOutline,
} from "../TopPicksDnD/topPicksDnD";

import { FontPickerList, getFontFamilyLabel } from "./FontPickerList";
import { FontPickerTrigger } from "./FontPickerTrigger";
import {
  FontPickerDnDContext,
  useFontPickerDnD,
  useFontTopPicksDnD,
} from "./fontTopPicksDnD";

import "./FontPicker.scss";

// length must equal FONT_TOP_PICKS_SLOTS (enforced by fontTopPicks.test.ts)
export const DEFAULT_FONTS = [
  {
    value: FONT_FAMILY.Nunito,
    text: t("labels.normal"),
    testId: "font-family-normal",
  },
  {
    value: FONT_FAMILY.Excalifont,
    text: t("labels.handDrawn"),
    testId: "font-family-hand-drawn",
  },
  {
    value: JETBRAINS_MONO_FONT_FAMILY,
    text: "JetBrains Mono",
    testId: "font-family-jetbrains-mono",
  },
];

const DEFAULT_FONT_TOP_PICKS = DEFAULT_FONTS.map((font) => font.value);

const defaultFontFamilies = new Set(DEFAULT_FONT_TOP_PICKS);

const getFontTopPicks = (
  topPicks: readonly FontFamilyValues[],
): readonly FontFamilyValues[] => {
  const picks = [...new Set(topPicks)].slice(0, FONT_TOP_PICKS_SLOTS);
  for (const fontFamily of DEFAULT_FONT_TOP_PICKS) {
    if (picks.length >= FONT_TOP_PICKS_SLOTS) {
      break;
    }
    if (!picks.includes(fontFamily)) {
      picks.push(fontFamily);
    }
  }
  return picks;
};

export const isDefaultFont = (fontFamily: number | null) => {
  if (!fontFamily) {
    return false;
  }

  return defaultFontFamilies.has(fontFamily);
};

const getTopPickFont = (fontFamily: FontFamilyValues) =>
  DEFAULT_FONTS.find((font) => font.value === fontFamily) ?? {
    value: fontFamily,
    text: getFontFamilyLabel(
      fontFamily,
      Fonts.registered.get(fontFamily)?.fontFaces ?? [],
    ),
    testId: `font-family-${fontFamily}`,
  };

const GLYPH_BOX = 24;
const GLYPH_FONT_SIZE = 26;

// Lowercase "a" in the pick's own face. Hidden until that face has loaded so
// the button never flashes a fallback. The baseline is placed from the ink
// bounds, because each face has a different ascender and x-height.
const FontFamilyGlyph = ({ fontFamily }: { fontFamily: FontFamilyValues }) => {
  const ref = useRef<SVGSVGElement>(null);
  const [state, setState] = useState({
    ready: false,
    x: GLYPH_BOX / 2,
    y: GLYPH_BOX / 2 + GLYPH_FONT_SIZE * 0.33,
    anchor: "middle" as "middle" | "start",
  });

  useEffect(() => {
    const node = ref.current;
    const ownerDocument = node?.ownerDocument;
    if (!node || !ownerDocument) {
      return;
    }

    const googleFont = getRegisteredGoogleFontFamily(fontFamily);
    const family = getFontFamilyString({ fontFamily });
    const faceReady = googleFont
      ? ensureGoogleFont(googleFont, ownerDocument)
      : Promise.resolve();
    let cancelled = false;
    const reveal = (next?: { x: number; y: number }) => {
      if (cancelled) {
        return;
      }
      setState(
        next
          ? { ready: true, x: next.x, y: next.y, anchor: "start" }
          : {
              ready: true,
              x: GLYPH_BOX / 2,
              y: GLYPH_BOX / 2 + GLYPH_FONT_SIZE * 0.33,
              anchor: "middle",
            },
      );
    };

    const align = () => {
      const context = ownerDocument.createElement("canvas").getContext("2d");
      if (!context) {
        reveal();
        return;
      }
      context.font = `${GLYPH_FONT_SIZE}px ${family}`;
      const metrics = context.measureText("a");
      const ascent = metrics.actualBoundingBoxAscent || 0;
      const descent = metrics.actualBoundingBoxDescent || 0;
      const left = metrics.actualBoundingBoxLeft || 0;
      const right = metrics.actualBoundingBoxRight || 0;
      if (!ascent && !descent) {
        reveal();
        return;
      }
      // ink center sits on the icon center; `y` is the alphabetic baseline
      reveal({
        x: GLYPH_BOX / 2 - (right - left) / 2,
        y: GLYPH_BOX / 2 + (ascent - descent) / 2,
      });
    };

    const probe = ownerDocument.createElement("canvas").getContext("2d");
    probe && (probe.font = "16px sans-serif");
    // environments without ink metrics (jsdom) have nothing to align
    const canMeasureInk =
      (probe?.measureText("a").actualBoundingBoxAscent || 0) > 0;

    if (!canMeasureInk) {
      align();
      return;
    }

    const loadFamily = googleFont
      ? `${GLYPH_FONT_SIZE}px "${googleFont}"`
      : `${GLYPH_FONT_SIZE}px ${family}`;

    void faceReady.then(() => {
      if (cancelled) {
        return;
      }
      const pending = ownerDocument.fonts?.load?.(loadFamily, "a");
      if (!pending || typeof pending.then !== "function") {
        align();
        return;
      }
      pending.then(() => align()).catch(() => reveal());
    });

    return () => {
      cancelled = true;
    };
  }, [fontFamily]);

  return (
    <svg
      ref={ref}
      aria-hidden="true"
      viewBox={`0 0 ${GLYPH_BOX} ${GLYPH_BOX}`}
      className="FontPicker__top-pick-sample"
      style={{ visibility: state.ready ? "visible" : "hidden" }}
    >
      <text
        x={state.x}
        y={state.y}
        textAnchor={state.anchor}
        fill="currentColor"
        fontFamily={getFontFamilyString({ fontFamily })}
        fontSize={GLYPH_FONT_SIZE}
      >
        a
      </text>
    </svg>
  );
};

const FontTopPicks = ({
  picks,
  selectedFontFamily,
  onSelect,
  onReset,
  isCustomized,
}: {
  picks: readonly FontFamilyValues[];
  selectedFontFamily: FontFamilyValues | null;
  onSelect: (fontFamily: FontFamilyValues) => void;
  /** present when the strip is user-customizable */
  onReset?: () => void;
  isCustomized: boolean;
}) => {
  const dnd = useFontPickerDnD();
  const dragState = dnd?.dragState ?? null;

  return (
    <TopPicksContextMenu
      onReset={onReset}
      isCustomized={isCustomized}
      resetLabel={t("fontList.resetTopPicks")}
    >
      <div className="buttonList FontPicker__top-picks">
        {/* the drop target (outline & hit area) — hugs the picks, unlike the
            wrapper, which spans its grid column and carries padding */}
        <div
          className={clsx("FontPicker__top-picks-slots top-picks-dnd", {
            "is-dnd-active": !!dragState,
          })}
          ref={dnd?.setStripEl}
        >
          {dragState && <TopPicksDnDOutline />}
          {picks.map((fontFamily, index) => {
            const font = getTopPickFont(fontFamily);
            const reorderOffset = getTopPickReorderOffset(dragState, index);
            return (
              <button
                key={fontFamily}
                type="button"
                title={font.text}
                data-testid={font.testId}
                className={clsx("top-picks-dnd__pick", {
                  active: fontFamily === selectedFontFamily,
                  "is-dnd-source":
                    dragState?.origin.kind === "pick" &&
                    dragState.origin.index === index,
                  "is-dnd-target":
                    dragState?.origin.kind === "source" &&
                    dragState.overIndex === index,
                  "is-dnd-duplicate": dragState?.duplicateIndex === index,
                })}
                style={
                  reorderOffset
                    ? { transform: `translateX(${reorderOffset}px)` }
                    : undefined
                }
                onClick={() => onSelect(fontFamily)}
                onPointerDown={
                  dnd
                    ? (event) => dnd.startPickDrag(event, index, fontFamily)
                    : undefined
                }
                data-top-pick-index={index}
              >
                <FontFamilyGlyph fontFamily={fontFamily} />
              </button>
            );
          })}
        </div>
      </div>
    </TopPicksContextMenu>
  );
};

interface FontPickerProps {
  isOpened: boolean;
  selectedFontFamily: FontFamilyValues | null;
  hoveredFontFamily: FontFamilyValues | null;
  /** user-customized top picks (`appState.fontTopPicks`) */
  topPicks: readonly FontFamilyValues[] | null;
  onSelect: (fontFamily: FontFamilyValues) => void;
  onTopPicksChange: (fontTopPicks: FontFamilyValues[] | null) => void;
  onHover: (fontFamily: FontFamilyValues) => void;
  onLeave: () => void;
  onPopupChange: (open: boolean) => void;
  compactMode?: boolean;
}

export const FontPicker = React.memo(
  ({
    isOpened,
    selectedFontFamily,
    hoveredFontFamily,
    topPicks,
    onSelect,
    onTopPicksChange,
    onHover,
    onLeave,
    onPopupChange,
    compactMode = false,
  }: FontPickerProps) => {
    const onSelectCallback = useCallback(
      (value: number | false) => {
        if (value) {
          onSelect(value);
        }
      },
      [onSelect],
    );

    // the strip (and thus its customization) is hidden in compact mode
    const isTopPicksCustomizable = !compactMode;
    const isCustomized = !!topPicks?.length;
    const picks = topPicks?.length
      ? getFontTopPicks(topPicks)
      : DEFAULT_FONT_TOP_PICKS;

    const resetTopPicks = () => onTopPicksChange(null);

    const dnd = useFontTopPicksDnD({
      enabled: isTopPicksCustomizable,
      picks,
      onPicksChange: onTopPicksChange,
    });

    return (
      <FontPickerDnDContext.Provider
        value={isTopPicksCustomizable ? dnd : null}
      >
        <div
          role="dialog"
          aria-modal="true"
          className={clsx("FontPicker__container", {
            "FontPicker__container--compact": compactMode,
          })}
        >
          {!compactMode && (
            <FontTopPicks
              picks={picks}
              selectedFontFamily={selectedFontFamily}
              onSelect={onSelectCallback}
              isCustomized={isCustomized}
              onReset={isTopPicksCustomizable ? resetTopPicks : undefined}
            />
          )}
          {!compactMode && <ButtonSeparator />}
          <Popover.Root open={isOpened} onOpenChange={onPopupChange}>
            <FontPickerTrigger
              selectedFontFamily={selectedFontFamily}
              isOpened={isOpened}
              compactMode={compactMode}
            />
            {isOpened && (
              <FontPickerList
                selectedFontFamily={selectedFontFamily}
                hoveredFontFamily={hoveredFontFamily}
                onSelect={onSelectCallback}
                onHover={onHover}
                onLeave={onLeave}
                onOpen={() => onPopupChange(true)}
                onClose={() => onPopupChange(false)}
                onResetTopPicks={
                  isTopPicksCustomizable && isCustomized
                    ? resetTopPicks
                    : undefined
                }
              />
            )}
          </Popover.Root>
        </div>
      </FontPickerDnDContext.Provider>
    );
  },
  (prev, next) =>
    prev.isOpened === next.isOpened &&
    prev.selectedFontFamily === next.selectedFontFamily &&
    prev.hoveredFontFamily === next.hoveredFontFamily &&
    prev.topPicks === next.topPicks &&
    prev.compactMode === next.compactMode,
);

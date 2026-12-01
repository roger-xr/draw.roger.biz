import React, {
  useMemo,
  useState,
  useRef,
  useEffect,
  useCallback,
  type KeyboardEventHandler,
} from "react";

import { type FontFamilyValues } from "@excalidraw/element/types";

import {
  arrayToList,
  debounce,
  FONT_FAMILY,
  getFontFamilyString,
  getRegisteredGoogleFontFamily,
} from "@excalidraw/common";

import type { ValueOf } from "@excalidraw/common/utility-types";

import { Fonts } from "../../fonts";
import {
  describeGoogleFont,
  ensureGoogleFont,
  GOOGLE_FONT_FAMILIES,
  JETBRAINS_MONO_FONT_FAMILY,
  persistGoogleFont,
  searchGoogleFonts,
} from "../../fonts/googleFonts";
import { t } from "../../i18n";
import { useApp, useAppProps, useExcalidrawContainer } from "../App";
import { PropertiesPopover } from "../PropertiesPopover";
import { QuickSearch } from "../QuickSearch";
import { ScrollableList } from "../ScrollableList";
import { TopPicksTip } from "../TopPicksDnD/TopPicksTip";
import DropdownMenuGroup from "../dropdownMenu/DropdownMenuGroup";
import {
  DropDownMenuItemBadgeType,
  DropDownMenuItemBadge,
} from "../dropdownMenu/DropdownMenuItem";
import MenuItemContent from "../dropdownMenu/DropdownMenuItemContent";
import { getDropdownMenuItemClassName } from "../dropdownMenu/common";

import { useFontPickerDnD } from "./fontTopPicksDnD";
import { fontPickerKeyHandler } from "./keyboardNavHandlers";

import type { ExcalidrawFontFace } from "../../fonts/ExcalidrawFontFace";

export interface FontDescriptor {
  value: number;
  text: string;
  deprecated?: true;
  badge?: {
    type: ValueOf<typeof DropDownMenuItemBadgeType>;
    placeholder: string;
  };
}

interface FontPickerListProps {
  selectedFontFamily: FontFamilyValues | null;
  hoveredFontFamily: FontFamilyValues | null;
  onSelect: (value: number) => void;
  onHover: (value: number) => void;
  onLeave: () => void;
  onOpen: () => void;
  onClose: () => void;
  /** present only while the top picks are customized */
  onResetTopPicks?: () => void;
}

export const getFontFamilyLabel = (
  fontFamily: FontFamilyValues,
  fontFaces: ExcalidrawFontFace[],
) =>
  // prefer our config as the browser resolved names may be wrapped in quotes and such
  getRegisteredGoogleFontFamily(fontFamily) ??
  Object.entries(FONT_FAMILY).find(([, id]) => id === fontFamily)?.[0] ??
  fontFaces[0]?.fontFace?.family ??
  "Unknown";

const googleFontDescriptors = (
  query: string,
  taken: Set<number>,
  builtinNames: Set<string>,
): FontDescriptor[] => {
  if (!query) {
    return [];
  }
  const matches: FontDescriptor[] = [];
  for (const name of searchGoogleFonts(query)) {
    if (builtinNames.has(name.toLowerCase())) {
      continue;
    }
    const value = describeGoogleFont(name);
    if (value == null || taken.has(value)) {
      continue;
    }
    matches.push({
      value,
      text: name,
    });
  }
  return matches;
};

export const FontPickerList = React.memo(
  ({
    selectedFontFamily,
    hoveredFontFamily,
    onSelect,
    onHover,
    onLeave,
    onOpen,
    onClose,
    onResetTopPicks,
  }: FontPickerListProps) => {
    const { container } = useExcalidrawContainer();
    const app = useApp();
    const { fonts } = app;
    const { showDeprecatedFonts } = useAppProps();
    // present only when the top picks are customizable
    const dnd = useFontPickerDnD();

    const [searchTerm, setSearchTerm] = useState("");
    const inputRef = useRef<HTMLInputElement>(null);
    const allFonts = useMemo(
      () =>
        Array.from(Fonts.registered.entries())
          .filter(
            ([_, { metadata }]) => !metadata.private && !metadata.fallback,
          )
          .map(([familyId, { metadata, fontFaces }]) => {
            const fontDescriptor = {
              value: familyId,
              text: getFontFamilyLabel(familyId, fontFaces),
            };

            if (metadata.deprecated) {
              Object.assign(fontDescriptor, {
                deprecated: metadata.deprecated,
                badge: {
                  type: DropDownMenuItemBadgeType.RED,
                  placeholder: t("fontList.badge.old"),
                },
              });
            }

            return fontDescriptor as FontDescriptor;
          })
          .sort((a, b) =>
            a.text.toLowerCase() > b.text.toLowerCase() ? 1 : -1,
          ),
      [],
    );

    const sceneFamilies = useMemo(
      () => new Set(fonts.getSceneFamilies()),
      // cache per selected font family, so hover re-render won't mess it up
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [selectedFontFamily],
    );

    const sceneFonts = useMemo(() => {
      const listed = allFonts.filter((font) => sceneFamilies.has(font.value)); // always show all the fonts in the scene, even those that were deprecated
      const listedIds = new Set(listed.map((font) => font.value));
      for (const fontFamily of sceneFamilies) {
        if (listedIds.has(fontFamily)) {
          continue;
        }
        const name = getRegisteredGoogleFontFamily(fontFamily);
        if (!name) {
          continue;
        }
        listed.push({
          value: fontFamily,
          text: name,
        });
      }
      return listed;
    }, [allFonts, sceneFamilies]);

    const availableFonts = useMemo(
      () =>
        allFonts.filter(
          (font) =>
            !sceneFamilies.has(font.value) &&
            (showDeprecatedFonts || !font.deprecated), // skip deprecated fonts
        ),
      [allFonts, sceneFamilies, showDeprecatedFonts],
    );

    const defaultFonts = useMemo<FontDescriptor[]>(
      () => [
        { value: FONT_FAMILY.Nunito, text: "Nunito" },
        { value: FONT_FAMILY.Excalifont, text: "Excalifont" },
        { value: JETBRAINS_MONO_FONT_FAMILY, text: "JetBrains Mono" },
      ],
      [],
    );

    // Full catalog, A to Z, used when the search box is empty.
    const browseFonts = useMemo(() => {
      const byName = new Map<string, FontDescriptor>();
      for (const font of allFonts) {
        if (!showDeprecatedFonts && font.deprecated) {
          continue;
        }
        byName.set(font.text.toLowerCase(), font);
      }
      const merged: FontDescriptor[] = [];
      const seen = new Set<string>();
      const push = (font: FontDescriptor) => {
        const key = font.text.toLowerCase();
        if (seen.has(key)) {
          return;
        }
        seen.add(key);
        merged.push(font);
      };
      for (const font of byName.values()) {
        push(font);
      }
      for (const name of GOOGLE_FONT_FAMILIES) {
        const existing = byName.get(name.toLowerCase());
        if (existing) {
          push(existing);
          continue;
        }
        const value = describeGoogleFont(name);
        if (value == null) {
          continue;
        }
        push({ value, text: name });
      }
      merged.sort((a, b) =>
        a.text.localeCompare(b.text, undefined, { sensitivity: "base" }),
      );
      return merged;
    }, [allFonts, showDeprecatedFonts]);

    const filteredFonts = useMemo(() => {
      if (!searchTerm) {
        const seen = new Set<number>();
        const ordered: FontDescriptor[] = [];
        for (const font of [...defaultFonts, ...sceneFonts, ...browseFonts]) {
          if (seen.has(font.value)) {
            continue;
          }
          seen.add(font.value);
          ordered.push(font);
        }
        return arrayToList(ordered);
      }
      const builtin = [...sceneFonts, ...availableFonts].filter((font) =>
        font.text?.toLowerCase().includes(searchTerm),
      );
      const taken = new Set(builtin.map((font) => font.value));
      const builtinNames = new Set(
        allFonts.map((font) => font.text.toLowerCase()),
      );
      return arrayToList([
        ...builtin,
        ...googleFontDescriptors(searchTerm, taken, builtinNames),
      ]);
    }, [
      searchTerm,
      defaultFonts,
      sceneFonts,
      browseFonts,
      availableFonts,
      allFonts,
    ]);

    const hoveredFont = useMemo(() => {
      let font;

      if (hoveredFontFamily) {
        font = filteredFonts.find((font) => font.value === hoveredFontFamily);
      } else if (selectedFontFamily) {
        font = filteredFonts.find((font) => font.value === selectedFontFamily);
      }

      if (!font && searchTerm) {
        if (filteredFonts[0]?.value) {
          // hover first element on search
          onHover(filteredFonts[0].value);
        } else {
          // re-render cache on no results
          onLeave();
        }
      }

      return font;
    }, [
      hoveredFontFamily,
      selectedFontFamily,
      searchTerm,
      filteredFonts,
      onHover,
      onLeave,
    ]);

    // Create a wrapped onSelect function that preserves caret position
    const wrappedOnSelect = useCallback(
      (fontFamily: FontFamilyValues) => {
        // Save caret position before font selection if editing text
        let savedSelection: { start: number; end: number } | null = null;
        if (app.state.editingTextElement) {
          const textEditor = document.querySelector(
            ".excalidraw-wysiwyg",
          ) as HTMLTextAreaElement;
          if (textEditor) {
            savedSelection = {
              start: textEditor.selectionStart,
              end: textEditor.selectionEnd,
            };
          }
        }

        const googleFont = getRegisteredGoogleFontFamily(fontFamily);
        if (googleFont) {
          persistGoogleFont(googleFont);
          const ownerDocument = container?.ownerDocument;
          if (ownerDocument) {
            ensureGoogleFont(googleFont, ownerDocument);
          }
        }

        onSelect(fontFamily);

        // Restore caret position after font selection if editing text
        if (app.state.editingTextElement && savedSelection) {
          setTimeout(() => {
            const textEditor = document.querySelector(
              ".excalidraw-wysiwyg",
            ) as HTMLTextAreaElement;
            if (textEditor && savedSelection) {
              textEditor.focus();
              textEditor.selectionStart = savedSelection.start;
              textEditor.selectionEnd = savedSelection.end;
            }
          }, 0);
        }
      },
      [onSelect, app.state.editingTextElement, container],
    );

    const onKeyDown = useCallback<KeyboardEventHandler<HTMLDivElement>>(
      (event) => {
        // Enter commits the typed query immediately, ahead of the debounced list
        if (event.key === "Enter") {
          const query = (inputRef.current?.value ?? "").trim().toLowerCase();
          if (query && query !== searchTerm) {
            const builtin = [...sceneFonts, ...availableFonts].filter((font) =>
              font.text?.toLowerCase().includes(query),
            );
            const taken = new Set(builtin.map((font) => font.value));
            const builtinNames = new Set(
              allFonts.map((font) => font.text.toLowerCase()),
            );
            const match =
              builtin[0] ??
              googleFontDescriptors(query, taken, builtinNames)[0];
            if (match) {
              event.preventDefault();
              event.stopPropagation();
              wrappedOnSelect(match.value);
              return;
            }
          }
        }

        const handled = fontPickerKeyHandler({
          event,
          inputRef,
          hoveredFont,
          filteredFonts,
          onSelect: wrappedOnSelect,
          onHover,
          onClose,
        });

        if (handled) {
          event.preventDefault();
          event.stopPropagation();
        }
      },
      [
        hoveredFont,
        filteredFonts,
        wrappedOnSelect,
        onHover,
        onClose,
        searchTerm,
        sceneFonts,
        availableFonts,
        allFonts,
      ],
    );

    useEffect(() => {
      const ownerDocument = container?.ownerDocument;
      if (!ownerDocument) {
        return;
      }
      const names = new Set<string>();
      const hoveredName = hoveredFont
        ? getRegisteredGoogleFontFamily(hoveredFont.value)
        : undefined;
      if (hoveredName) {
        names.add(hoveredName);
      }
      for (const font of filteredFonts) {
        if (names.size >= 8) {
          break;
        }
        const name = getRegisteredGoogleFontFamily(font.value);
        if (name) {
          names.add(name);
        }
      }
      for (const name of names) {
        ensureGoogleFont(name, ownerDocument);
      }
    }, [container, hoveredFont, filteredFonts]);

    useEffect(() => {
      onOpen();

      return () => {
        onClose();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const sceneFilteredFonts = useMemo(
      () => filteredFonts.filter((font) => sceneFamilies.has(font.value)),
      [filteredFonts, sceneFamilies],
    );

    const availableFilteredFonts = useMemo(
      () => filteredFonts.filter((font) => !sceneFamilies.has(font.value)),
      [filteredFonts, sceneFamilies],
    );

    const FontPickerListItem = ({
      font,
      order,
      isHovered,
    }: {
      font: FontDescriptor;
      order: number;
      isHovered: boolean;
    }) => {
      const ref = useRef<HTMLButtonElement>(null);
      const isSelected = font.value === selectedFontFamily;

      useEffect(() => {
        if (!isHovered) {
          return;
        }
        if (order === 0) {
          // scroll into the first item differently, so it's visible what is above (i.e. group title)
          ref.current?.scrollIntoView?.({ block: "end" });
        } else {
          ref.current?.scrollIntoView?.({ block: "nearest" });
        }
      }, [isHovered, order]);

      return (
        <button
          ref={ref}
          type="button"
          value={font.value}
          className={getDropdownMenuItemClassName("", isSelected, isHovered)}
          title={font.text}
          // allow to tab between search and selected font
          tabIndex={isSelected ? 0 : -1}
          onClick={(e) => {
            wrappedOnSelect(Number(e.currentTarget.value));
          }}
          onMouseMove={() => {
            // don't live-preview fonts the dragged one merely passes over
            if (!dnd?.dragState && hoveredFont?.value !== font.value) {
              onHover(font.value);
            }
          }}
          onPointerDown={
            dnd
              ? (event) => {
                  const googleFont = getRegisteredGoogleFontFamily(font.value);
                  if (googleFont) {
                    persistGoogleFont(googleFont);
                  }
                  dnd.startSourceDrag(event, font.value);
                }
              : undefined
          }
        >
          <MenuItemContent
            badge={
              font.badge && (
                <DropDownMenuItemBadge type={font.badge.type}>
                  {font.badge.placeholder}
                </DropDownMenuItemBadge>
              )
            }
            textStyle={{
              fontFamily: getFontFamilyString({ fontFamily: font.value }),
            }}
          >
            {font.text}
          </MenuItemContent>
        </button>
      );
    };

    const groups = [];
    let hoveredAssigned = false;
    let order = 0;
    const renderFonts = (fontsToRender: readonly FontDescriptor[]) =>
      fontsToRender.map((font) => {
        const isHovered = !hoveredAssigned && font.value === hoveredFont?.value;
        if (isHovered) {
          hoveredAssigned = true;
        }
        const itemOrder = order;
        order += 1;
        return (
          <FontPickerListItem
            key={font.value}
            font={font}
            order={itemOrder}
            isHovered={isHovered}
          />
        );
      });

    if (!searchTerm && defaultFonts.length) {
      groups.push(
        <DropdownMenuGroup
          title={t("fontList.defaultFonts")}
          key="group_defaults"
        >
          {renderFonts(defaultFonts)}
        </DropdownMenuGroup>,
      );
    }

    const sceneGroup = searchTerm ? sceneFilteredFonts : sceneFonts;
    if (sceneGroup.length) {
      groups.push(
        <DropdownMenuGroup title={t("fontList.sceneFonts")} key="group_1">
          {renderFonts(sceneGroup)}
        </DropdownMenuGroup>,
      );
    }

    const availableGroup = searchTerm ? availableFilteredFonts : browseFonts;
    if (availableGroup.length) {
      groups.push(
        <DropdownMenuGroup title={t("fontList.availableFonts")} key="group_2">
          {renderFonts(availableGroup)}
        </DropdownMenuGroup>,
      );
    }

    return (
      <PropertiesPopover
        className="properties-content"
        container={container}
        style={{ width: "15rem" }}
        onClose={() => {
          onClose();

          // Refocus text editor when font picker closes if we were editing text
          if (app.state.editingTextElement) {
            setTimeout(() => {
              const textEditor = document.querySelector(
                ".excalidraw-wysiwyg",
              ) as HTMLTextAreaElement;
              if (textEditor) {
                textEditor.focus();
              }
            }, 0);
          }
        }}
        onPointerLeave={onLeave}
        onKeyDown={onKeyDown}
        preventAutoFocusOnTouch={!!app.state.editingTextElement}
      >
        <QuickSearch
          ref={inputRef}
          placeholder={t("fontList.searchPlaceholder")}
          onChange={debounce(setSearchTerm, 20)}
        />
        <ScrollableList
          className="dropdown-menu fonts manual-hover"
          placeholder={t("fontList.empty")}
        >
          {groups.length ? groups : null}
        </ScrollableList>
        {dnd && (
          <TopPicksTip
            className="FontPicker__tip"
            tip={t("fontList.topPicksTip")}
            onReset={onResetTopPicks}
            resetTitle={t("fontList.resetTopPicks")}
          />
        )}
      </PropertiesPopover>
    );
  },
  (prev, next) =>
    prev.selectedFontFamily === next.selectedFontFamily &&
    prev.hoveredFontFamily === next.hoveredFontFamily &&
    !!prev.onResetTopPicks === !!next.onResetTopPicks,
);

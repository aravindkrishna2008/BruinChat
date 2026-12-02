// STUB: owned by F1
// Minimal RN-shaped primitives so F2's placeholder screens render. F1's
// src/ui replaces this file wholesale.
import { createElement, useMemo, useRef, type ReactNode } from "react";
import {
  ScrollView as NitroScrollView,
  ScrollViewContent,
  TapGestureRecognizer,
  Text as NitroText,
  View as NitroView,
  useColorScheme as useNitroColorScheme,
  useSafeAreaInsets,
} from "nitro-ui-renderer";

export type ViewStyle = Record<string, unknown>;
export type TextStyle = Record<string, unknown>;
export type ImageStyle = Record<string, unknown>;
export type StyleProp<T> = T | null | undefined | false | readonly StyleProp<T>[];

type Layout = Record<string, unknown>;
type Drawing = Record<string, unknown>;

const LAYOUT_KEYS = new Set([
  "position", "top", "right", "bottom", "left", "flex", "flexDirection", "flexWrap", "gap", "rowGap", "columnGap",
  "flexShrink", "flexGrow", "justifyContent", "alignItems", "alignSelf", "width", "height", "minWidth", "maxWidth",
  "minHeight", "maxHeight", "margin", "marginHorizontal", "marginVertical", "marginTop", "marginBottom", "marginLeft",
  "marginRight", "padding", "paddingHorizontal", "paddingVertical", "paddingTop", "paddingBottom", "paddingLeft",
  "paddingRight", "overflow", "borderWidth",
]);
const FONT_WEIGHTS: Record<string, string> = { "400": "regular", normal: "regular", "500": "medium", "600": "semibold", "700": "bold", bold: "bold" };

function flatten(style: StyleProp<ViewStyle>): ViewStyle {
  if (!style) return {};
  if (Array.isArray(style)) return Object.assign({}, ...style.map((s) => flatten(s as StyleProp<ViewStyle>)));
  return style as ViewStyle;
}

function split(style: StyleProp<ViewStyle>) {
  const layout: Layout = {};
  const drawing: Drawing = {};
  const text: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(flatten(style))) {
    if (value === undefined) continue;
    if (LAYOUT_KEYS.has(key)) layout[key] = value;
    else if (key === "backgroundColor") drawing.background = value;
    else if (key === "borderRadius") drawing.cornerRadius = value;
    else if (key === "borderColor" || key === "opacity") drawing[key] = value;
    else if (key === "color" || key === "fontSize" || key === "lineHeight") text[key] = value;
    else if (key === "fontWeight") text.fontWeight = FONT_WEIGHTS[String(value)] ?? "regular";
    else if (key === "textAlign") text.textAlign = value === "left" ? "start" : value === "right" ? "end" : value;
  }
  return { layout, drawing, text };
}

function useTap(onPress?: () => void) {
  const latest = useRef(onPress);
  latest.current = onPress;
  return useMemo(() => {
    const tap = new TapGestureRecognizer();
    tap.onTap = () => latest.current?.();
    return [tap];
  }, []);
}

type ViewProps = { style?: StyleProp<ViewStyle>; children?: ReactNode };

export function View({ style, children }: ViewProps) {
  const { layout, drawing } = split(style);
  return createElement(NitroView, { layout, style: drawing } as never, children);
}

type TextProps = { style?: StyleProp<TextStyle>; children?: ReactNode; numberOfLines?: number; onPress?: () => void };

function textContent(children: ReactNode): string {
  if (children === null || children === undefined || typeof children === "boolean") return "";
  if (Array.isArray(children)) return children.map(textContent).join("");
  return String(children);
}

export function Text({ style, children, numberOfLines, onPress }: TextProps) {
  const { layout, text } = split(style);
  const recognizers = useTap(onPress);
  return createElement(NitroText, {
    layout, ...text, numberOfLines, gestureRecognizers: onPress ? recognizers : undefined,
  } as never, textContent(children));
}

type TouchableProps = ViewProps & { onPress?: () => void; disabled?: boolean };

export function TouchableOpacity({ style, children, onPress, disabled }: TouchableProps) {
  const { layout, drawing } = split(style);
  const recognizers = useTap(disabled ? undefined : onPress);
  return createElement(NitroView, { layout, style: drawing, gestureRecognizers: recognizers } as never, children);
}
export const Pressable = TouchableOpacity;

type ScrollViewProps = ViewProps & { contentContainerStyle?: StyleProp<ViewStyle> };

export function ScrollView({ style, contentContainerStyle, children }: ScrollViewProps) {
  const outer = split(style);
  const inner = split(contentContainerStyle);
  return createElement(
    NitroScrollView,
    { layout: outer.layout, style: outer.drawing } as never,
    createElement(ScrollViewContent, { layout: inner.layout, style: inner.drawing } as never, children)
  );
}

type SafeAreaViewProps = ViewProps & { edges?: ("top" | "right" | "bottom" | "left")[] };

export function SafeAreaView({ style, children, edges = ["top", "right", "bottom", "left"] }: SafeAreaViewProps) {
  const insets = useSafeAreaInsets();
  const { layout, drawing } = split(style);
  const padding = {
    paddingTop: edges.includes("top") ? insets.top : 0,
    paddingRight: edges.includes("right") ? insets.right : 0,
    paddingBottom: edges.includes("bottom") ? insets.bottom : 0,
    paddingLeft: edges.includes("left") ? insets.left : 0,
  };
  return createElement(NitroView, { layout: { ...padding, ...layout }, style: drawing } as never, children);
}

export const StyleSheet = {
  create<T extends Record<string, ViewStyle | TextStyle>>(styles: T): T {
    return styles;
  },
  flatten,
  hairlineWidth: 1 / 3,
  absoluteFillObject: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 } as ViewStyle,
};

export function useColorScheme(): "light" | "dark" | null {
  return useNitroColorScheme() ?? null;
}

export const Platform = {
  OS: "ios" as const,
  select<T>(values: { ios?: T; default?: T; android?: T }): T | undefined {
    return values.ios ?? values.default;
  },
};

export function StatusBar(_props: { style?: "auto" | "light" | "dark" }) {
  return null;
}

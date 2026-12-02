import { AnimationCurve } from "nitro-ui-renderer";
import { View, Text, StyleSheet, Modal, Pressable, useWindowDimensions, useSafeAreaInsets, BlurView, Ionicons, type ViewHandle } from "../../ui";
import { useMemo, useRef, type ReactNode } from "react";
import { useTheme, fonts, type Colors } from "../../context/ThemeContext";
import type { Rect } from "../../lib/mediaLayout";
import { messageActionsLayout } from "../../lib/messageActionsLayout";

export type MessageAction = {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  destructive?: boolean;
  // Opens an alert, another popup or the keyboard, so it has to wait for this
  // one to close.
  presents?: boolean;
  onPress: () => void;
};

type Props = {
  // The pressed message's row on screen, and a copy of it to show there.
  rect: Rect;
  mine: boolean;
  message: ReactNode;
  timeLabel: string;
  reactions: string[];
  // Your current reaction, highlighted; tapping it again removes it.
  selectedReaction?: string;
  onReact: (emoji: string) => void;
  onMoreReactions: () => void;
  actions: MessageAction[];
  onClose: () => void;
};

const BAR_HEIGHT = 52;
const MENU_WIDTH = 230;
const MENU_HEADER = 30;
const MENU_ROW = 46;
const GAP = 8;
const MARGIN = 12;
const OPEN_MS = 180;
// iOS drops an alert or popup that opens while another popup is still
// closing, so those wait this long.
const PRESENT_DELAY_MS = 350;

// Instagram-style long-press: the chat blurs, the message stays put (sliding
// just enough to make room), reactions float above it and the actions sit in
// a card below it. Tap anywhere else to close.
export default function MessageActionsOverlay({
  rect, mine, message, timeLabel, reactions, selectedReaction, onReact, onMoreReactions, actions, onClose,
}: Props) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const backdrop = useRef<ViewHandle>(null);
  const messageCopy = useRef<ViewHandle>(null);
  const bar = useRef<ViewHandle>(null);
  const menu = useRef<ViewHandle>(null);

  const menuHeight = MENU_HEADER + actions.length * MENU_ROW;
  const layout = messageActionsLayout({
    rect,
    screenHeight: window.height,
    topInset: insets.top,
    bottomInset: insets.bottom,
    barHeight: BAR_HEIGHT,
    menuHeight,
    gap: GAP,
    margin: MARGIN,
  });

  // Everything starts hidden (see the styles) and eases in once the menu is
  // on screen: the blur fades in, the message slides into place and the
  // reactions and actions pop from 85%.
  const open = () => {
    const animate = (handle: ViewHandle | null, change: (view: NonNullable<ViewHandle["native"]>) => void) => {
      const view = handle?.native;
      if (view) view.animate(OPEN_MS / 1000, AnimationCurve.EaseOut, () => change(view)).startAnimation();
    };
    animate(backdrop.current, (view) => { view.opacity = 1; });
    animate(messageCopy.current, (view) => view.setTranslation(0, layout.messageY - rect.y, 0));
    for (const card of [bar.current, menu.current]) {
      animate(card, (view) => {
        view.opacity = 1;
        view.setScale(1, 1, 1);
      });
    }
  };

  const side = mine ? { right: MARGIN } : { left: MARGIN };
  const run = (action: () => void, presents = false) => () => {
    onClose();
    if (presents) setTimeout(action, PRESENT_DELAY_MS);
    else action();
  };

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={onClose} onShow={open}>
      <View ref={backdrop} style={[StyleSheet.absoluteFill, styles.hidden]}>
        <BlurView intensity={40} tint={isDark ? "dark" : "light"} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, styles.dim]} />
      </View>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close message menu" />

      {/* The message itself, slid into place. Just for show: taps close the menu. */}
      <View
        ref={messageCopy}
        pointerEvents="none"
        style={{
          position: "absolute",
          left: rect.x,
          top: rect.y,
          width: rect.width,
        }}
      >
        {message}
      </View>

      <View ref={bar} style={[styles.bar, side, { top: layout.barY }, styles.popStart]}>
        {reactions.map((emoji) => {
          const selected = emoji === selectedReaction;
          return (
            <Pressable
              key={emoji}
              onPress={run(() => onReact(emoji))}
              style={({ pressed }) => [styles.emojiButton, selected && styles.emojiSelected, pressed && styles.emojiPressed]}
              accessibilityLabel={selected ? `Remove ${emoji} reaction` : `React with ${emoji}`}
            >
              <Text style={styles.emoji} allowFontScaling={false}>{emoji}</Text>
            </Pressable>
          );
        })}
        <Pressable
          onPress={run(onMoreReactions, true)}
          style={({ pressed }) => [styles.moreButton, pressed && styles.emojiPressed]}
          accessibilityLabel="More reactions"
        >
          <Ionicons name="add" size={22} color={colors.subtext} />
        </Pressable>
      </View>

      <View ref={menu} style={[styles.menu, side, { top: layout.menuY }, styles.popStart]}>
        <Text style={styles.menuTime}>{timeLabel}</Text>
        {actions.map((action) => (
          <Pressable
            key={action.key}
            onPress={run(action.onPress, action.presents)}
            style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}
          >
            <Text style={[styles.menuLabel, action.destructive && styles.destructive]}>{action.label}</Text>
            <Ionicons name={action.icon} size={20} color={action.destructive ? colors.danger : colors.text} />
          </Pressable>
        ))}
      </View>
    </Modal>
  );
}

function makeStyles(colors: Colors) {
  const card = {
    position: "absolute" as const,
    backgroundColor: colors.card,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 8,
  };
  return StyleSheet.create({
    dim: {
      backgroundColor: "rgba(0,0,0,0.15)",
    },
    hidden: {
      opacity: 0,
    },
    popStart: {
      opacity: 0,
      transform: [{ scale: 0.85 }],
    },
    bar: {
      ...card,
      height: BAR_HEIGHT,
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 6,
      borderRadius: BAR_HEIGHT / 2,
    },
    emojiButton: {
      width: 42,
      height: 42,
      borderRadius: 21,
      alignItems: "center",
      justifyContent: "center",
    },
    emojiSelected: {
      backgroundColor: colors.brandSoft,
    },
    emojiPressed: {
      transform: [{ scale: 1.2 }],
    },
    emoji: {
      fontSize: 28,
    },
    moreButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      marginLeft: 2,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.inputBg,
    },
    menu: {
      ...card,
      width: MENU_WIDTH,
      borderRadius: 14,
      overflow: "hidden",
    },
    menuTime: {
      height: MENU_HEADER,
      lineHeight: MENU_HEADER,
      paddingHorizontal: 16,
      fontFamily: fonts.regular,
      fontSize: 12,
      color: colors.mutedText,
    },
    menuRow: {
      height: MENU_ROW,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    menuRowPressed: {
      backgroundColor: colors.inputBg,
    },
    menuLabel: {
      fontFamily: fonts.medium,
      fontSize: 15,
      color: colors.text,
    },
    destructive: {
      color: colors.danger,
    },
  });
}

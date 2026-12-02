import { useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { GestureRecognizerState, PanGestureRecognizer } from "nitro-ui-renderer";
import { StyleSheet, View, Ionicons, constrainPanGestures, type ViewHandle } from "../../ui";
import { useTheme } from "../../context/ThemeContext";
import { isMediaOverlayOpen } from "./mediaOverlay";

// How far a message has to be dragged before letting go replies to it.
const TRIGGER = 56;
const MAX_DRAG = 80;
// Only clearly sideways drags are taken: twice as far across as up or down.
const SIDEWAYS_RATIO = 2;
// A quick spring with no bounce, like Animated.spring({ bounciness: 0, speed: 20 }).
const SETTLE_S = 0.3;

type Props = {
  children: ReactNode;
  onReply: () => void;
  enabled?: boolean;
};

// Swipe a message to the right to reply to it, like Instagram. Only clearly
// sideways drags are taken, so scrolling the chat and long-press still work.
export default function SwipeToReply({ children, onReply, enabled = true }: Props) {
  const { colors } = useTheme();
  const content = useRef<ViewHandle>(null);
  const icon = useRef<ViewHandle>(null);
  const onReplyRef = useRef(onReply);
  onReplyRef.current = onReply;

  const recognizers = useMemo(() => {
    const pan = new PanGestureRecognizer();
    pan.maximumNumberOfTouches = 1;
    pan.onPan = (recognizer, view) => {
      const state = recognizer.state;
      if (state === GestureRecognizerState.Began && isMediaOverlayOpen()) {
        // Toggling isEnabled cancels the gesture in progress.
        recognizer.isEnabled = false;
        recognizer.isEnabled = true;
        return;
      }
      const iconView = icon.current?.native;
      const dx = recognizer.translation(view).x;
      if (state === GestureRecognizerState.Began || state === GestureRecognizerState.Changed) {
        const drag = Math.max(0, Math.min(dx, MAX_DRAG));
        const progress = Math.min(drag / TRIGGER, 1);
        view.setTranslation(drag, 0, 0);
        if (iconView) {
          iconView.opacity = progress;
          iconView.setScale(0.5 + 0.5 * progress, 0.5 + 0.5 * progress, 1);
        }
        return;
      }
      if (state === GestureRecognizerState.Ended && dx >= TRIGGER) onReplyRef.current();
      view.animateSpring(SETTLE_S, 1, () => view.setTranslation(0, 0, 0)).startAnimation();
      if (iconView) {
        iconView.animateSpring(SETTLE_S, 1, () => {
          iconView.opacity = 0;
          iconView.setScale(0.5, 0.5, 1);
        }).startAnimation();
      }
    };
    return [pan];
  }, []);

  useLayoutEffect(() => {
    constrainPanGestures(content.current, "right", SIDEWAYS_RATIO);
  }, []);

  // The wrapper stays mounted when disabled (a sending message), so the
  // message isn't rebuilt when it's confirmed.
  useLayoutEffect(() => {
    recognizers[0]!.isEnabled = enabled;
  }, [enabled, recognizers]);

  return (
    <View>
      <View ref={icon} pointerEvents="none" style={styles.icon}>
        <Ionicons name="arrow-undo" size={18} color={colors.mutedText} />
      </View>
      <View ref={content} gestureRecognizers={recognizers}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  icon: {
    position: "absolute",
    left: 12,
    top: 0,
    bottom: 0,
    justifyContent: "center",
    opacity: 0,
    transform: [{ scale: 0.5 }],
  },
});

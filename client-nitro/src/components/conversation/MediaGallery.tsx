import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  AnimatedValue,
  Easing,
  GestureRecognizerState,
  PanGestureRecognizer,
  constrainPanToSwipeDown,
  interpolate,
  react,
  useWindowDimensions,
  useSafeAreaInsets,
} from "../../ui";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTheme, fonts, type Colors } from "../../context/ThemeContext";
import { type Rect, zoomFrom } from "../../lib/mediaLayout";
import MediaPreview, { type MediaItem, measureInWindow } from "./MediaPreview";
import MediaViewer from "./MediaViewer";
import { isViewerOpen, useMediaOverlayOpen } from "./mediaOverlay";

const GAP = 4;
const PADDING = 8;
const HEADER_HEIGHT = 60;
const OPEN_MS = 320;
const CLOSE_MS = 280;
// Drag down this far (or flick) to close.
const DISMISS_DISTANCE = 120;
const DISMISS_VELOCITY = 1;
// Without a measured chat tile, rise in slightly from below instead.
const FALLBACK_ZOOM = { translateX: 0, translateY: 40, scale: 0.9 };
// React Native's Animated.spring with bounciness 4 (and its default speed).
const SPRING_BACK = { stiffness: 342, damping: 30.5 };

type Props = {
  items: MediaItem[];
  // Where each item's tile is in the chat (null if it isn't shown there), so
  // the photos fly out of the message into the grid and back.
  origins: (Rect | null)[];
  onClose: () => void;
};

// Every photo and video in a message, as a grid. It grows out of the message
// and shrinks back into it (✕, back, or swipe down from the top). Tapping one opens the swipeable viewer on top;
// closing that comes back here.
export default function MediaGallery({ items, origins, onClose }: Props) {
  useMediaOverlayOpen("gallery");
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [progress] = useState(() => new AnimatedValue(0));
  // How far the grid is being dragged down to close it.
  const [drag] = useState(() => new AnimatedValue(0));
  const cellRefs = useRef<(View | null)[]>([]);
  const screenRef = useRef<View | null>(null);
  const backdropRef = useRef<View | null>(null);
  const headerRef = useRef<View | null>(null);
  const dragRef = useRef<View | null>(null);
  const scrollYRef = useRef(0);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Set when closing starts: how far the grid was scrolled, so each photo
  // flies back from where it actually is.
  const [closingScroll, setClosingScroll] = useState<number | null>(null);
  const [viewer, setViewer] = useState<{ index: number; origins: (Rect | null)[] } | null>(null);

  // 6 items fit on screen at once (more scroll): 2 across × 3 down on a tall
  // screen like a phone, 3 across × 2 down on a wide one like a browser window.
  const wideScreen = window.width > window.height;
  const COLUMNS = wideScreen ? 3 : 2;
  const FIT_ROWS = wideScreen ? 2 : 3;
  // Cells are as big as possible while 6 still fit, so on a wide screen they
  // don't grow past the screen's height.
  const availableWidth = window.width - PADDING * 2;
  const availableHeight = window.height - insets.top - insets.bottom - HEADER_HEIGHT - PADDING * 2;
  const cell = Math.max(60, Math.floor(Math.min(
    (availableWidth - GAP * (COLUMNS - 1)) / COLUMNS,
    (availableHeight - GAP * (FIT_ROWS - 1)) / FIT_ROWS
  )));
  const gridWidth = cell * COLUMNS + GAP * (COLUMNS - 1);

  // Where each cell lands on screen, matching the centered layout below.
  const rows = Math.ceil(items.length / COLUMNS);
  const gridHeight = rows * cell + (rows - 1) * GAP;
  const scrollTop = insets.top + HEADER_HEIGHT;
  const contentHeight = PADDING + gridHeight + PADDING + insets.bottom;
  // Only scroll when the grid doesn't fit. When it does, nothing can grab a
  // downward swipe as a scroll, so swiping down anywhere closes the grid.
  const scrollable = contentHeight > window.height - scrollTop;

  const cellRects = useMemo(() => {
    const gridTop = scrollTop + PADDING + Math.max(0, (window.height - scrollTop - contentHeight) / 2);
    const gridLeft = (window.width - gridWidth) / 2;
    const scrolled = closingScroll ?? 0;
    return items.map((_, i): Rect => ({
      x: gridLeft + (i % COLUMNS) * (cell + GAP),
      y: gridTop + Math.floor(i / COLUMNS) * (cell + GAP) - scrolled,
      width: cell,
      height: cell,
    }));
  }, [items, cell, gridWidth, COLUMNS, scrollTop, contentHeight, window.width, window.height, closingScroll]);

  useEffect(() => {
    progress.timing(1, { duration: OPEN_MS, easing: Easing.out(Easing.cubic) });
  }, [progress]);

  // Runs after the cells have re-rendered with their scrolled positions.
  useEffect(() => {
    if (closingScroll === null) return;
    const timing = { duration: CLOSE_MS, easing: Easing.inOut(Easing.cubic) };
    drag.timing(0, timing);
    progress.timing(0, timing, (finished) => {
      if (finished) onCloseRef.current();
    });
  }, [closingScroll, progress, drag]);

  const close = () => {
    if (closingScroll === null) setClosingScroll(scrollYRef.current);
  };
  const closeRef = useRef(close);
  closeRef.current = close;
  // A clear downward drag anywhere on the screen. When the grid scrolls, only
  // from the top, so it never fights scrolling back up. The pan only begins
  // for such drags (constrainPanToSwipeDown below), which also makes the
  // grid's scrolling wait until it has declined.
  const pan = useMemo(() => {
    const recognizer = new PanGestureRecognizer();
    let dragging = false;
    const springBack = () => {
      dragging = false;
      drag.spring(0, SPRING_BACK);
    };
    recognizer.onPan = (r, view) => {
      const { y: dy } = r.translation(view);
      if (r.state === GestureRecognizerState.Began) {
        // Not from under the viewer opened on top.
        dragging = !isViewerOpen();
      }
      if (!dragging) return;
      if (r.state === GestureRecognizerState.Began || r.state === GestureRecognizerState.Changed) {
        drag.value = Math.max(0, dy);
      } else if (r.state === GestureRecognizerState.Ended) {
        const vy = r.velocity(view).y / 1000;
        if (dy > DISMISS_DISTANCE || vy > DISMISS_VELOCITY) {
          dragging = false;
          closeRef.current();
        } else {
          springBack();
        }
      } else {
        springBack();
      }
    };
    return recognizer;
  }, [drag]);

  useLayoutEffect(() => {
    constrainPanToSwipeDown(screenRef.current, 1.5);
  }, [pan, scrollable]);

  // Dragging down lets the chat show through.
  useLayoutEffect(() => {
    const apply = () => {
      const opacity = progress.value * interpolate(drag.value, [0, 300], [1, 0.3]);
      const backdrop = backdropRef.current?.native;
      const header = headerRef.current?.native;
      const dragged = dragRef.current?.native;
      if (backdrop) backdrop.opacity = opacity;
      if (header) header.opacity = opacity;
      dragged?.setTranslation(0, drag.value, 0);
    };
    return react([progress, drag], apply);
  }, [progress, drag]);

  // A swipe cancels the photo's tap, so a swipe that ends on a photo doesn't open it.
  const open = (index: number) => {
    Promise.all(items.map((_, i) => measureInWindow(cellRefs.current[i] ?? null))).then((cellOrigins) =>
      setViewer({ index, origins: cellOrigins })
    );
  };

  const allPhotos = items.every((item) => item.type === "image");
  const allVideos = items.every((item) => item.type === "video");
  const title = `${items.length} ${allPhotos ? "photos" : allVideos ? "videos" : "items"}`;
  // Items hidden behind "+N" in the chat come out of that last tile.
  const lastShown = origins.reduce((last, origin, i) => (origin ? i : last), -1);

  const cells = items.map((item, index) => {
    const fromTile = origins[index] ?? (lastShown >= 0 ? origins[lastShown] : null);
    const zoom = fromTile ? zoomFrom(fromTile, cellRects[index]) : FALLBACK_ZOOM;
    return { item, index, zoom, hidden: !origins[index] };
  });
  // Paint order stands in for zIndex: the photos shown in the chat are drawn
  // over the ones fading in from behind the "+N" tile.
  const ordered = [...cells.filter((c) => c.hidden), ...cells.filter((c) => !c.hidden)];

  return (
    <Modal transparent visible statusBarTranslucent animationType="none" onRequestClose={close}>
      <View ref={backdropRef} style={[StyleSheet.absoluteFill, styles.backdrop]} />
      <View
        ref={screenRef}
        gestureRecognizers={[pan]}
        style={[styles.screen, { paddingTop: insets.top }]}
        pointerEvents={closingScroll === null ? "auto" : "none"}
      >
        {/* iOS style: close on the left, title centered. */}
        <View ref={headerRef} style={styles.header}>
          <TouchableOpacity accessibilityLabel="Close" activeOpacity={0.7} style={styles.closeBtn} onPress={close}>
            <Text style={styles.closeText}>✕</Text>
          </TouchableOpacity>
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          <View style={styles.headerSpacer} />
        </View>

        {/* Centered on screen when everything fits; otherwise starts at the top and scrolls. */}
        <View ref={dragRef} style={styles.scroll}>
        <ScrollView
          style={styles.scroll}
          // No bounce at the top on iOS, so pulling down goes to closing instead.
          bounces={false}
          scrollEnabled={scrollable}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: PADDING + insets.bottom }]}
          scrollEventThrottle={32}
          onScroll={(event) => {
            scrollYRef.current = event.nativeEvent.contentOffset.y;
          }}
        >
          <View style={{ width: gridWidth, height: gridHeight }}>
            {ordered.map(({ item, index, zoom, hidden }) => (
              <GalleryCell
                key={`${item.uri}-${index}`}
                item={item}
                index={index}
                count={items.length}
                left={(index % COLUMNS) * (cell + GAP)}
                top={Math.floor(index / COLUMNS) * (cell + GAP)}
                size={cell}
                zoom={zoom}
                hidden={hidden}
                progress={progress}
                styles={styles}
                cellRef={(view) => {
                  cellRefs.current[index] = view;
                }}
                onPress={() => open(index)}
              />
            ))}
          </View>
        </ScrollView>
        </View>
      </View>

      {viewer && (
        <MediaViewer
          items={items}
          initialIndex={viewer.index}
          origins={viewer.origins}
          onClose={() => setViewer(null)}
        />
      )}
    </Modal>
  );
}

function GalleryCell({ item, index, count, left, top, size, zoom, hidden, progress, styles, cellRef, onPress }: {
  item: MediaItem;
  index: number;
  count: number;
  left: number;
  top: number;
  size: number;
  zoom: { translateX: number; translateY: number; scale: number };
  // Not shown in the chat: fades in from behind the "+N" tile.
  hidden: boolean;
  progress: AnimatedValue;
  styles: ReturnType<typeof makeStyles>;
  cellRef: (view: View | null) => void;
  onPress: () => void;
}) {
  const ref = useRef<View | null>(null);
  // Photos shown in the chat start exactly over their tile; the hidden ones
  // fade in from behind the "+N" tile.
  useLayoutEffect(() => {
    const apply = () => {
      const view = ref.current?.native;
      if (!view) return;
      const p = progress.value;
      view.opacity = hidden ? interpolate(p, [0, 0.4, 1], [0, 1, 1]) : 1;
      view.setTranslation(interpolate(p, [0, 1], [zoom.translateX, 0]), interpolate(p, [0, 1], [zoom.translateY, 0]), 0);
      const scale = interpolate(p, [0, 1], [zoom.scale, 1]);
      view.setScale(scale, scale, 1);
    };
    return react([progress], apply);
  }, [progress, hidden, zoom.translateX, zoom.translateY, zoom.scale]);

  return (
    <View ref={ref} style={{ position: "absolute", left, top, width: size, height: size }}>
      <TouchableOpacity
        activeOpacity={0.85}
        accessibilityRole="imagebutton"
        accessibilityLabel={`Open ${item.type === "video" ? "video" : "photo"} ${index + 1} of ${count}`}
        onPress={onPress}
      >
        <View ref={cellRef} collapsable={false} style={[styles.cell, { width: size, height: size }]}>
          <MediaPreview item={item} showDuration />
        </View>
      </TouchableOpacity>
    </View>
  );
}

function makeStyles(colors: Colors) {
  return StyleSheet.create({
    backdrop: {
      backgroundColor: colors.background,
    },
    screen: {
      flex: 1,
    },
    header: {
      height: HEADER_HEIGHT,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
    },
    title: {
      flex: 1,
      textAlign: "center",
      color: colors.text,
      fontSize: 17,
      fontFamily: fonts.bold,
    },
    // Same width as the close button, so the title stays centered.
    headerSpacer: {
      width: 36,
    },
    closeBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.inputBg,
      alignItems: "center",
      justifyContent: "center",
    },
    closeText: {
      color: colors.text,
      fontSize: 16,
      fontFamily: fonts.bold,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      flexGrow: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: PADDING,
    },
    cell: {
      borderRadius: 6,
      overflow: "hidden",
      backgroundColor: colors.border,
    },
  });
}

import {
  View,
  Text,
  StyleSheet,
  Image,
  Modal,
  ActivityIndicator,
  BlurView,
  StatusBar,
  TouchableOpacity,
  VideoView,
  GestureView,
  Icon,
  AnimatedValue,
  Easing,
  GestureRecognizerState,
  PanGestureRecognizer,
  TapGestureRecognizer,
  interpolate,
  react,
  batch,
  useWindowDimensions,
  useSafeAreaInsets,
  type PinchEvent,
  type TouchEvent,
  type StyleProp,
  type ViewStyle,
  type VideoViewHandle,
} from "../../ui";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { fonts } from "../../context/ThemeContext";
import {
  MAX_ZOOM,
  type Rect,
  dragWithin,
  formatDuration,
  panBounds,
  resistDrag,
  rubberBand,
  seekFraction,
  settleZoom,
  swipeTarget,
  viewerRect,
  zoomAround,
  zoomFrom,
} from "../../lib/mediaLayout";
import MediaPreview, { type MediaItem, reportVideoDuration, useMediaRatio, useVideoDuration } from "./MediaPreview";
import { isViewerOpen, useMediaOverlayOpen } from "./mediaOverlay";
import { releaseAudio } from "../../modules/audio-session";

const OPEN_MS = 300;
const CLOSE_MS = 260;
const PAGE_MS = 240;
// Space between pages while swiping.
const PAGE_GAP = 16;
// Drag down this far (or flick faster than this, per second) to close.
const DISMISS_DISTANCE = 120;
const DISMISS_VELOCITY = 1000;
// A touch has to move this far before it pages or closes, so taps stay taps.
// A zoomed photo follows the finger a little sooner.
const DRAG_START = 8;
const ZOOMED_DRAG_START = 4;
// Without a measured thumbnail, rise in slightly from below instead.
const FALLBACK_ZOOM = { translateX: 0, translateY: 40, scale: 0.9 };
// Dragging down shrinks the media a little and lets the chat show through.
const DRAG_RANGE = [0, 400];
const RADIUS = 14;
// Height of everything in the video's bottom bar, so it all lines up.
const CONTROLS_HEIGHT = 24;
// How long before the end a video jumps back to the start (milliseconds).
const LOOP_EARLY_MS = 200;
// A playing video's bar fades away after this long without a touch.
const CONTROLS_HIDE_MS = 2500;
const CONTROLS_FADE_MS = 200;
const SPRING = { damping: 20, stiffness: 220 };
// A zoomed photo going back inside its edges, or back to 1x, snaps there
// quickly instead of springing.
const SNAP = { duration: 160, easing: Easing.out(Easing.cubic) };

// What the current touch is doing. Each touch does one thing.
const NONE = 0;
const PAGE = 1;
const DISMISS = 2;
const ZOOM = 3;

// Music is let back in once the last viewer closes, even if the viewer that
// showed the video closed while another was opening.
let releasePending = false;

type Props = {
  items: MediaItem[];
  initialIndex: number;
  // Where each item's thumbnail is on screen (null if it isn't visible), so
  // the viewer grows out of it and shrinks back into it.
  origins: (Rect | null)[];
  onClose: () => void;
};

type Zoom = { scale: AnimatedValue; x: AnimatedValue; y: AnimatedValue };

// Instagram-style full-screen viewer: the chat blurs out behind the media,
// which grows from its spot and shrinks back on close. Swipe left and right
// through the media (stopping at the first and last), pinch to zoom photos
// and videos, and tap outside, press ✕ or swipe down to close.
//
// The touches are UIKit recognizers on the viewer's root (a pan, and a pinch
// that recognizes with it); the values they move are animated numbers that
// are written straight to the native views every frame.
export default function MediaViewer({ items, initialIndex, origins, onClose }: Props) {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pageWidth = window.width + PAGE_GAP;
  const count = items.length;
  const [index, setIndex] = useState(initialIndex);
  const indexRef = useRef(initialIndex);
  const closingRef = useRef(false);
  useMediaOverlayOpen("viewer");

  const [values] = useState(() => ({
    // 0 closed, 1 open.
    progress: new AnimatedValue(0),
    // Offset of the row of pages: -index * pageWidth when settled.
    rowX: new AnimatedValue(-initialIndex * pageWidth),
    // How far the media is dragged down to close.
    dragY: new AnimatedValue(0),
    // The current photo's zoom: scale, and offset from the center.
    scale: new AnimatedValue(1),
    zoomX: new AnimatedValue(0),
    zoomY: new AnimatedValue(0),
  }));
  const { progress, rowX, dragY, scale, zoomX, zoomY } = values;
  // What the gestures need between callbacks.
  const g = useRef({
    mode: NONE,
    closing: false,
    current: initialIndex,
    page: pageWidth,
    screen: { width: window.width, height: window.height },
    // The current photo's size at 1x.
    size: { width: 0, height: 0 },
    pinching: false,
    pinchIgnored: false,
    pinchFrom: 1,
    pinchLast: 1,
    // This pan has decided what it does (or that it does nothing).
    decided: false,
    active: false,
    last: { x: 0, y: 0 },
  }).current;

  // Once the viewer closes, let music a video paused start again. A moment
  // later, so the video has stopped first.
  const showedVideo = useRef(false);
  if (items[index]?.type === "video") showedVideo.current = true;
  useEffect(() => {
    return () => {
      if (showedVideo.current) releasePending = true;
      if (!releasePending) return;
      setTimeout(() => {
        if (!releasePending || isViewerOpen()) return;
        releasePending = false;
        releaseAudio();
      }, 300);
    };
  }, []);

  useEffect(() => {
    progress.timing(1, { duration: OPEN_MS, easing: Easing.out(Easing.cubic) });
  }, [progress]);

  // Keep the current page centered if the window resizes, and start over
  // unzoomed.
  useEffect(() => {
    g.page = pageWidth;
    g.screen = { width: window.width, height: window.height };
    g.mode = NONE;
    batch(() => {
      rowX.value = -indexRef.current * pageWidth;
      scale.value = 1;
      zoomX.value = 0;
      zoomY.value = 0;
    });
  }, [pageWidth, window.width, window.height, g, rowX, scale, zoomX, zoomY]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    g.closing = true;
    const timing = { duration: CLOSE_MS, easing: Easing.inOut(Easing.cubic) };
    batch(() => {
      dragY.timing(0, timing);
      scale.timing(1, timing);
      zoomX.timing(0, timing);
      zoomY.timing(0, timing);
      progress.timing(0, timing, () => onCloseRef.current());
    });
  }, [g, dragY, scale, zoomX, zoomY, progress]);

  const settlePage = useCallback((next: number) => {
    indexRef.current = next;
    setIndex(next);
  }, []);

  const pan = useMemo(() => {
    const recognizer = new PanGestureRecognizer();
    // Decided from how the touch moves, like a manually activated
    // gesture-handler pan: sideways pages, down closes, and anything else
    // (up, or sideways with nothing to page to) does nothing at all.
    const decide = (dx: number, dy: number, touches: number) => {
      if (g.closing) {
        g.decided = true;
        return;
      }
      if (g.mode === PAGE || g.mode === DISMISS) return;
      const moved = Math.max(Math.abs(dx), Math.abs(dy));
      // Zoomed in: move the photo around.
      if (g.mode === ZOOM || scale.value > 1.01) {
        if (g.pinching || moved >= ZOOMED_DRAG_START) {
          g.mode = ZOOM;
          g.decided = g.active = true;
        }
        return;
      }
      // Two fingers are a pinch, not a swipe.
      if (touches > 1 || moved < DRAG_START) return;
      g.decided = true;
      if (Math.abs(dx) > Math.abs(dy)) {
        if (count > 1) {
          g.mode = PAGE;
          g.active = true;
        }
      } else if (dy > 0) {
        g.mode = DISMISS;
        g.active = true;
      }
    };
    const change = (tx: number, ty: number, changeX: number, changeY: number) => {
      if (g.mode === PAGE) {
        rowX.value = -g.current * g.page + resistDrag(g.current, count, tx);
      } else if (g.mode === DISMISS) {
        // Only straight down, the one way that does something.
        dragY.value = Math.max(ty, 0);
      } else if (g.mode === ZOOM) {
        const bounds = panBounds(g.size, scale.value, g.screen);
        batch(() => {
          zoomX.value = dragWithin(zoomX.value, changeX, bounds.x);
          zoomY.value = dragWithin(zoomY.value, changeY, bounds.y);
        });
      }
    };
    const end = (success: boolean, tx: number, ty: number, vx: number, vy: number) => {
      if (g.mode === PAGE) {
        const next = success ? swipeTarget(g.current, count, { dx: tx, vx: vx / 1000 }, g.page) : g.current;
        rowX.timing(-next * g.page, { duration: PAGE_MS, easing: Easing.out(Easing.cubic) });
        if (next !== g.current) {
          g.current = next;
          settlePage(next);
        }
      } else if (g.mode === DISMISS) {
        if (success && (ty > DISMISS_DISTANCE || vy > DISMISS_VELOCITY)) {
          close();
        } else {
          dragY.spring(0, SPRING);
        }
      } else if (g.mode === ZOOM && !g.pinching) {
        // Glide to a stop with the flick, or spring back in from past an edge.
        const rest = settleZoom({ scale: scale.value, x: zoomX.value, y: zoomY.value }, g.size, g.screen);
        const bounds = panBounds(g.size, rest.scale, g.screen);
        if (Math.abs(zoomX.value) > bounds.x) zoomX.timing(rest.x, SNAP);
        else zoomX.decay({ velocity: vx, clamp: [-bounds.x, bounds.x] });
        if (Math.abs(zoomY.value) > bounds.y) zoomY.timing(rest.y, SNAP);
        else zoomY.decay({ velocity: vy, clamp: [-bounds.y, bounds.y] });
      }
    };
    recognizer.onPan = (r, view) => {
      const state = r.state;
      const t = r.translation(view);
      if (state === GestureRecognizerState.Began) {
        g.decided = false;
        g.active = false;
        g.last = { x: 0, y: 0 };
      }
      if (state === GestureRecognizerState.Began || state === GestureRecognizerState.Changed) {
        if (!g.decided) {
          decide(t.x, t.y, r.numberOfTouches);
          // Movement before the pan took over doesn't move a zoomed photo.
          if (g.active) g.last = { x: t.x, y: t.y };
        }
        if (g.active) change(t.x, t.y, t.x - g.last.x, t.y - g.last.y);
        g.last = { x: t.x, y: t.y };
        return;
      }
      if (g.active) {
        const v = r.velocity(view);
        end(state === GestureRecognizerState.Ended, t.x, t.y, v.x, v.y);
      }
      g.active = false;
      if (g.mode !== ZOOM || (!g.pinching && scale.value <= 1.01)) g.mode = NONE;
    };
    return recognizer;
  }, [g, count, close, settlePage, rowX, dragY, scale, zoomX, zoomY]);

  const onPinch = useCallback((event: PinchEvent) => {
    const { state } = event;
    if (state === GestureRecognizerState.Began) {
      // Not in the middle of paging or closing.
      g.pinchIgnored = g.closing || g.mode === PAGE || g.mode === DISMISS;
      if (g.pinchIgnored) return;
      g.pinching = true;
      g.mode = ZOOM;
      g.pinchFrom = scale.value;
      g.pinchLast = scale.value;
      batch(() => {
        scale.stop();
        zoomX.stop();
        zoomY.stop();
      });
    } else if (state === GestureRecognizerState.Changed) {
      if (g.pinchIgnored || !g.pinching) return;
      const next = rubberBand(g.pinchFrom * event.scale, 1, MAX_ZOOM);
      // The photo's center is the screen's center (viewerRect centers it).
      batch(() => {
        zoomX.value = zoomAround(zoomX.value, g.pinchLast, next, event.focalX, g.screen.width / 2);
        zoomY.value = zoomAround(zoomY.value, g.pinchLast, next, event.focalY, g.screen.height / 2);
        scale.value = next;
      });
      g.pinchLast = next;
    } else if (state >= GestureRecognizerState.Ended) {
      if (!g.pinchIgnored && g.pinching) {
        const rest = settleZoom({ scale: scale.value, x: zoomX.value, y: zoomY.value }, g.size, g.screen);
        batch(() => {
          scale.timing(rest.scale, SNAP);
          zoomX.timing(rest.x, SNAP);
          zoomY.timing(rest.y, SNAP);
        });
        if (rest.scale === 1) g.mode = NONE;
      }
      g.pinching = false;
    }
  }, [g, scale, zoomX, zoomY]);

  // A new page starts unzoomed.
  useEffect(() => {
    if (closingRef.current) return;
    batch(() => {
      scale.value = 1;
      zoomX.value = 0;
      zoomY.value = 0;
    });
  }, [index, scale, zoomX, zoomY]);

  const backdropTap = useMemo(() => {
    const tap = new TapGestureRecognizer();
    tap.onTap = () => closeRef.current();
    return tap;
  }, []);
  const closeRef = useRef(close);
  closeRef.current = close;

  const backdropRef = useRef<View | null>(null);
  const rowRef = useRef<View | null>(null);
  const chromeRef = useRef<View | null>(null);
  useLayoutEffect(() => {
    const apply = () => {
      const backdrop = backdropRef.current?.native;
      const chrome = chromeRef.current?.native;
      if (backdrop) backdrop.opacity = progress.value * interpolate(dragY.value, DRAG_RANGE, [1, 0.35]);
      if (chrome) chrome.opacity = progress.value * interpolate(dragY.value, [0, 150], [1, 0]);
    };
    return react([progress, dragY], apply);
  }, [progress, dragY]);
  useLayoutEffect(() => react([rowX], () => rowRef.current?.native?.setTranslation(rowX.value, 0, 0)), [rowX]);

  // Only the current page and its neighbours are mounted.
  const pages = [index - 1, index, index + 1].filter((k) => k >= 0 && k < count);
  const zoom = { scale, x: zoomX, y: zoomY };

  return (
    <Modal transparent statusBarTranslucent visible animationType="none" onRequestClose={close}>
      {/* The viewer is dark in both themes, so the clock and battery go light. */}
      <StatusBar style="light" />
      <GestureView style={StyleSheet.absoluteFill} gestureRecognizers={[pan]} onPinch={onPinch}>
        <View
          ref={backdropRef}
          accessible
          accessibilityRole="button"
          accessibilityLabel="Close media"
          gestureRecognizers={[backdropTap]}
          style={StyleSheet.absoluteFill}
        >
          <BlurView intensity={60} tint="dark" style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, styles.dim]} />
        </View>

        <GestureView ref={rowRef} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
          {pages.map((k) => (
            <ViewerPage
              key={`${items[k].uri}-${k}`}
              item={items[k]}
              left={k * pageWidth}
              current={k === index}
              origin={origins[k] ?? null}
              window={window}
              progress={progress}
              dragY={dragY}
              zoom={zoom}
              onSize={(size) => {
                g.size = size;
              }}
            />
          ))}
        </GestureView>

        <GestureView ref={chromeRef} pointerEvents="box-none" style={[styles.topBar, { top: insets.top + 8 }]}>
          {count > 1 ? (
            <Text style={styles.counter}>
              {index + 1} / {count}
            </Text>
          ) : (
            <View />
          )}
          <ViewerButton label="Close media" style={styles.closeBtn} onPress={close}>
            <Text style={styles.closeText}>✕</Text>
          </ViewerButton>
        </GestureView>
      </GestureView>
    </Modal>
  );
}

function ViewerPage({ item, left, current, origin, window, progress, dragY, zoom, onSize }: {
  item: MediaItem;
  // Where this page sits in the row of pages.
  left: number;
  current: boolean;
  origin: Rect | null;
  window: { width: number; height: number };
  progress: AnimatedValue;
  dragY: AnimatedValue;
  zoom: Zoom;
  // Told this page's size at 1x while it's the current one.
  onSize: (size: { width: number; height: number }) => void;
}) {
  const ratio = useMediaRatio(item);
  const target = useMemo(() => viewerRect(ratio, window), [ratio, window]);
  const from = useMemo(() => (origin ? zoomFrom(origin, target) : FALLBACK_ZOOM), [origin, target]);
  const ref = useRef<View | null>(null);
  const onSizeRef = useRef(onSize);
  onSizeRef.current = onSize;

  useEffect(() => {
    if (current) onSizeRef.current({ width: target.width, height: target.height });
  }, [current, target.width, target.height]);

  // The current page zooms from its thumbnail, follows the swipe-down drag
  // and pinch zoom; its neighbours just fade with the viewer.
  useLayoutEffect(() => {
    const apply = () => {
      const view = ref.current?.native;
      if (!view) return;
      const p = progress.value;
      if (!current) {
        view.opacity = p;
        view.cornerRadius = RADIUS;
        view.setTranslation(0, 0, 0);
        view.setScale(1, 1, 1);
        return;
      }
      const s = zoom.scale.value;
      view.opacity = interpolate(p, [0, 0.15, 1], [0, 1, 1]);
      // Zoomed in, the corners stay the same size on screen.
      view.cornerRadius = RADIUS / s;
      view.setTranslation(
        interpolate(p, [0, 1], [from.translateX, 0]) + zoom.x.value,
        interpolate(p, [0, 1], [from.translateY, 0]) + dragY.value + zoom.y.value,
        0
      );
      const scale = interpolate(p, [0, 1], [from.scale, 1]) * interpolate(dragY.value, DRAG_RANGE, [1, 0.8]) * s;
      view.setScale(scale, scale, 1);
    };
    return react(current ? [progress, dragY, zoom.scale, zoom.x, zoom.y] : [progress], apply);
  }, [current, from, progress, dragY, zoom.scale, zoom.x, zoom.y]);

  return (
    <View
      ref={ref}
      style={[styles.media, { left: left + target.x, top: target.y, width: target.width, height: target.height }]}
      // Screen readers only reach the page on screen.
      accessibilityElementsHidden={!current}
      importantForAccessibility={current ? "auto" : "no-hide-descendants"}
    >
      {item.type === "video" ? (
        // Neighbours get their player too, paused, so a video has loaded by
        // the time it's swiped to, and swiping back to it doesn't reload it.
        <ViewerVideo item={item} active={current} zoomScale={zoom.scale} />
      ) : (
        <Image source={{ uri: item.uri }} style={StyleSheet.absoluteFill} resizeMode="contain" />
      )}
    </View>
  );
}

// A button that works alongside the viewer's swipes: a swipe that starts on
// it cancels the tap.
function ViewerButton({ label, style, onPress, children }: {
  label: string;
  style: StyleProp<ViewStyle>;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} activeOpacity={0.7} style={style} onPress={onPress}>
      {children}
    </TouchableOpacity>
  );
}

// Plays as soon as it's the current page and loops; swiping away unmounts it,
// which stops it. The bar along the bottom (play/pause on the left, drag
// anywhere on it to jump there, the length on the right) fades away while the
// video plays; tap the video to bring it back, and tap again to pause or play.
// Zoomed in, the bar stays hidden and a tap pauses or plays.
function ViewerVideo({ item, active, zoomScale }: {
  item: MediaItem;
  active: boolean;
  zoomScale: AnimatedValue;
}) {
  const uri = item.uri;
  const player = useRef<VideoViewHandle | null>(null);
  // Whether it should be playing; the player reports whether it is.
  const [wantsPlay, setWantsPlay] = useState(active);
  // This player already knows the length, so don't load it a second time.
  const knownDuration = useVideoDuration(uri, false);
  // Times here are in milliseconds, like the rest of the media code.
  const [playback, setPlayback] = useState({ position: 0, duration: 0, playing: true });
  // While dragging the bar: where it's being dragged to, in milliseconds.
  const [scrubbing, setScrubbing] = useState<number | null>(null);
  // Until the video draws its first frame, its thumbnail covers the black.
  const [frameShown, setFrameShown] = useState(false);
  const playingRef = useRef(true);
  playingRef.current = playback.playing;
  const resumeAfterScrub = useRef(false);
  const lastSeek = useRef(0);
  const [controlsShown, setControlsShown] = useState(true);
  const [zoomed, setZoomed] = useState(false);
  // Bumped by every touch on the video or the bar, to restart the hide timer.
  const [lastTouch, setLastTouch] = useState(0);
  const [controlsOpacity] = useState(() => new AnimatedValue(1));
  const controlsRef = useRef<View | null>(null);

  useLayoutEffect(() => {
    let wasZoomed = false;
    return react([zoomScale], () => {
      const isZoomed = zoomScale.value > 1.01;
      if (isZoomed !== wasZoomed) {
        wasZoomed = isZoomed;
        setZoomed(isZoomed);
      }
    });
  }, [zoomScale]);

  const barVisible = controlsShown && !zoomed;
  useEffect(() => {
    controlsOpacity.timing(barVisible ? 1 : 0, { duration: CONTROLS_FADE_MS });
  }, [barVisible, controlsOpacity]);
  useLayoutEffect(() => react([controlsOpacity], () => {
    const view = controlsRef.current?.native;
    if (view) view.opacity = controlsOpacity.value;
  }), [controlsOpacity]);

  const readDuration = (ms: number) => {
    if (!Number.isFinite(ms) || ms <= 0) return;
    reportVideoDuration(uri, ms);
    setPlayback((current) => ({ ...current, duration: ms }));
  };

  // Plays while it's the page on screen, and pauses where it is when swiped
  // away.
  useEffect(() => {
    setWantsPlay(active);
  }, [active]);

  const duration = playback.duration || knownDuration || 0;
  const position = scrubbing ?? playback.position;

  // Hide the bar a moment after the last touch while playing; paused or
  // dragging the bar, it stays.
  useEffect(() => {
    if (!controlsShown || !playback.playing || scrubbing !== null) return;
    const timer = setTimeout(() => setControlsShown(false), CONTROLS_HIDE_MS);
    return () => clearTimeout(timer);
  }, [controlsShown, playback.playing, scrubbing, lastTouch]);

  const showControls = () => {
    setControlsShown(true);
    setLastTouch(Date.now());
  };

  const toggle = () => {
    showControls();
    setWantsPlay(!playback.playing);
  };
  // A tap on the video brings the bar back first; once it's showing (or while
  // zoomed, when it stays hidden), taps pause and play.
  const tapVideo = () => {
    if (!controlsShown && !zoomed) showControls();
    else toggle();
  };
  const tapRef = useRef(tapVideo);
  tapRef.current = tapVideo;

  const tap = useMemo(() => {
    const recognizer = new TapGestureRecognizer();
    recognizer.onTap = () => tapRef.current();
    return recognizer;
  }, []);

  const seekTo = (ms: number) => {
    player.current?.seek(ms);
  };

  const label = playback.playing ? "Pause video" : "Play video";
  return (
    <>
      <VideoView
        ref={player}
        source={uri}
        paused={!wantsPlay}
        // A backup: the viewer normally jumps back to the start just before
        // the end (below), which loops more smoothly.
        loop
        // Updates the bar 10 times a second.
        timeUpdateEventInterval={0.1}
        style={styles.video}
        contentFit="contain"
        onStatusChange={(status, ms) => {
          if (status === "readyToPlay") readDuration(ms);
        }}
        onPlayingChange={(playing) => setPlayback((current) => ({ ...current, playing }))}
        onTimeUpdate={(ms) => {
          // Jumping back while still playing loops without the stutter of
          // stopping at the end and starting over.
          const end = player.current?.duration ?? 0;
          if (playingRef.current && end > 1000 && ms >= end - LOOP_EARLY_MS) {
            seekTo(0);
            ms = 0;
          }
          setPlayback((current) => ({ ...current, position: ms }));
          // A backup in case the first-frame event was missed.
          if (ms > 0) setFrameShown(true);
        }}
        onFirstFrameRender={() => setFrameShown(true)}
      />

      {!frameShown && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <MediaPreview item={item} resizeMode="contain" badges={false} />
          {active && (
            <View style={[StyleSheet.absoluteFill, styles.centered]}>
              <ActivityIndicator color="white" />
            </View>
          )}
        </View>
      )}

      {/* Tapping the video pauses or plays it. The bar below sits on top, so
          its taps never reach this. */}
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={label}
        gestureRecognizers={[tap]}
        style={StyleSheet.absoluteFill}
      />

      {/* One row, all the same height: play/pause, progress, length. */}
      <View ref={controlsRef} style={styles.controls} pointerEvents={barVisible ? "auto" : "none"}>
        <ViewerButton label={label} style={styles.controlBtn} onPress={toggle}>
          {playback.playing ? (
            <View style={styles.pauseIcon}>
              <View style={styles.pauseBar} />
              <View style={styles.pauseBar} />
            </View>
          ) : (
            <Icon name="play" size={14} color="white" style={styles.playIcon} />
          )}
        </ViewerButton>
        <ProgressBar
          fraction={duration ? position / duration : 0}
          onScrubStart={() => {
            showControls();
            resumeAfterScrub.current = playback.playing;
            setWantsPlay(false);
          }}
          onScrub={(fraction) => {
            const ms = fraction * duration;
            setScrubbing(ms);
            // Seek as the finger moves, but not on every single move event.
            const now = Date.now();
            if (now - lastSeek.current > 80) {
              lastSeek.current = now;
              seekTo(ms);
            }
          }}
          onScrubEnd={(fraction) => {
            const ms = fraction * duration;
            setPlayback((current) => ({ ...current, position: ms }));
            setScrubbing(null);
            seekTo(ms);
            if (resumeAfterScrub.current) setWantsPlay(true);
            setLastTouch(Date.now());
          }}
        />
        <Text style={styles.time}>{formatDuration(duration)}</Text>
      </View>
    </>
  );
}

// A thin bar showing how far the video is. Touch or drag anywhere on it to
// jump there. While a finger is on it, swiping pages or closing the viewer
// can't start: the viewer's pan waits for the bar's touch, which holds for as
// long as the finger is down (blocksExternalGesture in the Expo client).
function ProgressBar({ fraction, onScrubStart, onScrub, onScrubEnd }: {
  fraction: number;
  onScrubStart: () => void;
  onScrub: (fraction: number) => void;
  onScrubEnd: (fraction: number) => void;
}) {
  const trackRef = useRef<View | null>(null);
  const lastRef = useRef(0);
  const [dragFraction, setDragFraction] = useState<number | null>(null);
  const handlers = useRef({ onScrubStart, onScrub, onScrubEnd });
  handlers.current = { onScrubStart, onScrub, onScrubEnd };

  const onTouch = useCallback((event: TouchEvent) => {
    const move = (x: number) => {
      const width = trackRef.current?.native?.getFrame().width ?? 0;
      const f = seekFraction(x, width);
      lastRef.current = f;
      setDragFraction(f);
      handlers.current.onScrub(f);
    };
    if (event.state === GestureRecognizerState.Began) {
      // On touch down, so a tap jumps there too. x is relative to the bar.
      handlers.current.onScrubStart();
      move(event.x);
    } else if (event.state === GestureRecognizerState.Changed) {
      move(event.x);
    } else if (event.state >= GestureRecognizerState.Ended) {
      setDragFraction(null);
      handlers.current.onScrubEnd(lastRef.current);
    }
  }, []);

  const shown = Math.min(1, Math.max(0, dragFraction ?? fraction));
  return (
    <GestureView ref={trackRef} accessibilityRole="adjustable" accessibilityLabel="Video progress" style={styles.track} onTouch={onTouch}>
      <View pointerEvents="none" style={styles.trackLine}>
        <View style={[styles.trackFill, { width: `${shown * 100}%` }]} />
      </View>
      <View
        pointerEvents="none"
        style={[styles.knob, dragFraction !== null && styles.knobActive, { left: `${shown * 100}%` }]}
      />
    </GestureView>
  );
}

const styles = StyleSheet.create({
  // Extra dimming on top of the blur so the media stands out.
  dim: {
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  centered: {
    alignItems: "center",
    justifyContent: "center",
  },
  media: {
    position: "absolute",
    borderRadius: RADIUS,
    overflow: "hidden",
  },
  video: {
    ...StyleSheet.absoluteFillObject,
    width: "100%",
    height: "100%",
  },
  topBar: {
    position: "absolute",
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  // The shadows keep the counter and ✕ readable over a bright zoomed photo.
  counter: {
    color: "white",
    fontSize: 15,
    fontFamily: fonts.bold,
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowRadius: 4,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: {
    color: "white",
    fontSize: 16,
    fontFamily: fonts.bold,
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowRadius: 4,
  },
  controls: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: CONTROLS_HEIGHT + 12,
    paddingHorizontal: 12,
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  // The whole height of the bar and a little wider than the icon, so it's
  // easy to hit; the negative margins keep the icon where it was.
  controlBtn: {
    width: CONTROLS_HEIGHT + 16,
    height: CONTROLS_HEIGHT + 12,
    marginHorizontal: -8,
    alignItems: "center",
    justifyContent: "center",
  },
  // A triangle pointing right, nudged so it looks centered.
  playIcon: {
    marginLeft: 2,
  },
  pauseIcon: {
    flexDirection: "row",
    gap: 3,
  },
  pauseBar: {
    width: 3,
    height: 12,
    borderRadius: 1,
    backgroundColor: "white",
  },
  time: {
    color: "white",
    fontSize: 12,
    lineHeight: CONTROLS_HEIGHT,
    fontFamily: fonts.bold,
    minWidth: 32,
    textAlign: "right",
  },
  // The touch area is taller than the line so it's easy to grab.
  track: {
    flex: 1,
    height: CONTROLS_HEIGHT,
    justifyContent: "center",
  },
  trackLine: {
    height: 3,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.3)",
    overflow: "hidden",
  },
  trackFill: {
    height: "100%",
    backgroundColor: "white",
  },
  knob: {
    position: "absolute",
    width: 12,
    height: 12,
    marginLeft: -6,
    borderRadius: 6,
    backgroundColor: "white",
  },
  knobActive: {
    width: 16,
    height: 16,
    marginLeft: -8,
    borderRadius: 8,
  },
});

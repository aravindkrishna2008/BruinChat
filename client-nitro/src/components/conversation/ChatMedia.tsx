import { View, Text, StyleSheet, TouchableOpacity, Image } from "../../ui";
import * as VideoThumbnails from "../../platform/videoThumbnails";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useTheme, fonts, type Colors } from "../../context/ThemeContext";
import { chatGrid, clampRatio, fitWithin } from "../../lib/mediaLayout";
import { mediaKey } from "../../lib/messageMedia";
import { useChatMediaList } from "./chatMediaList";

// A single photo or video shows at its real shape within this box, like
// iMessage and Instagram DMs. Several are shown as a grid of square tiles.
const SINGLE_MAX_WIDTH = 240;
const SINGLE_MAX_HEIGHT = 300;
const GRID_GAP = 4;
const GRID_TILE = (SINGLE_MAX_WIDTH - GRID_GAP) / 2;
const RADIUS = 18;

type MediaItem = { uri: string; type: "image" | "video" };

type Props = {
  // With it, the viewer swipes through all of the chat's media, not just this
  // message's.
  messageId?: string;
  items: MediaItem[];
  // Called with the tile's "open" action; the bubble decides when to run it
  // (it waits briefly so a double-tap can like the message instead).
  onPress: (open: () => void) => void;
  onLongPress?: () => void;
};

// Shapes (width / height) and video first frames are remembered for the whole
// session, so nothing resizes or regenerates when a list row is reused.
const ratios = new Map<string, number>();
const thumbnails = new Map<string, Promise<string>>();
const thumbnailUris = new Map<string, string>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setRatio(uri: string, ratio: number) {
  if (!Number.isFinite(ratio) || ratio <= 0 || ratios.get(uri) === ratio) return;
  ratios.set(uri, ratio);
  listeners.forEach((listener) => listener());
}

function loadThumbnail(uri: string): Promise<string> {
  let pending = thumbnails.get(uri);
  if (!pending) {
    pending = VideoThumbnails.getThumbnailAsync(uri, { time: 0 }).then(({ uri: thumbnailUri, width, height }) => {
      if (width && height) setRatio(uri, width / height);
      thumbnailUris.set(uri, thumbnailUri);
      return thumbnailUri;
    });
    pending.catch(() => thumbnails.delete(uri));
    thumbnails.set(uri, pending);
  }
  return pending;
}

function useMediaRatio(item: MediaItem): number | null {
  const read = () => ratios.get(item.uri) ?? null;
  const ratio = useSyncExternalStore(subscribe, read, read);
  useEffect(() => {
    if (ratios.has(item.uri)) return;
    if (item.type === "image") {
      Image.getSize(item.uri, (width, height) => width && height && setRatio(item.uri, width / height), () => {});
    } else {
      // The thumbnail is already rotated upright, so its shape is the video's.
      loadThumbnail(item.uri).catch(() => {});
    }
  }, [item.uri, item.type]);
  return ratio;
}

function useVideoThumbnail(uri: string): string | null {
  const [thumbnail, setThumbnail] = useState(() => thumbnailUris.get(uri) ?? null);
  useEffect(() => {
    let live = true;
    setThumbnail(thumbnailUris.get(uri) ?? null);
    loadThumbnail(uri)
      .then((thumbnailUri) => live && setThumbnail(thumbnailUri))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [uri]);
  return thumbnail;
}

// Media in a message. 1–3 items show at their shape; 4 or more show as a 2×2
// grid ("+N" on the last tile when there are more).
export default function ChatMedia({ messageId, items, onPress, onLongPress }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { shown, wideLast, extra } = chatGrid(items.length);
  const single = shown === 1;
  const tileRefs = useRef<(View | null)[]>([]);
  const chat = useChatMediaList();

  // The fullscreen viewer and the grid of all items are not ported yet, so a
  // tap only counts toward double-tap to like.
  const openAt = (_index: number) => {};

  return (
    <View>
      <View style={single ? null : styles.grid}>
        {items.slice(0, shown).map((item, index) => {
          const wide = wideLast && index === shown - 1;
          return (
            <MediaTile
              key={`${item.uri}-${index}`}
              item={item}
              single={single}
              wide={wide}
              extra={index === shown - 1 ? extra : 0}
              styles={styles}
              tileRef={(view) => {
                tileRefs.current[index] = view;
                if (!chat || !messageId) return;
                if (view) chat.tiles.set(mediaKey(messageId, index), view);
                else chat.tiles.delete(mediaKey(messageId, index));
              }}
              onPress={() => onPress(() => openAt(index))}
              onLongPress={onLongPress}
            />
          );
        })}
      </View>
    </View>
  );
}

function MediaTile({ item, single, wide, extra, styles, tileRef, onPress, onLongPress }: {
  item: MediaItem;
  single: boolean;
  wide: boolean;
  // How many more items are hidden behind this tile ("+N"), if any.
  extra: number;
  styles: ReturnType<typeof makeStyles>;
  tileRef: (view: View | null) => void;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const isVideo = item.type === "video";
  const ratio = useMediaRatio(item);
  const size = single
    ? fitWithin(clampRatio(ratio ?? 1), SINGLE_MAX_WIDTH, SINGLE_MAX_HEIGHT)
    : { width: wide ? SINGLE_MAX_WIDTH : GRID_TILE, height: GRID_TILE };
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="imagebutton"
      accessibilityLabel={extra ? `Show all, ${extra} more` : isVideo ? "Open video" : "Open photo"}
    >
      <View ref={tileRef} collapsable={false} style={[styles.tile, size, isVideo && styles.videoTile]}>
        {isVideo ? <VideoFrame uri={item.uri} styles={styles} /> : (
          <Image source={{ uri: item.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        )}
        {extra > 0 && (
          <View style={styles.moreOverlay}>
            <Text style={styles.moreText}>+{extra}</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
}

// The video's first frame with a small ▶ in the top right.
function VideoFrame({ uri, styles }: { uri: string; styles: ReturnType<typeof makeStyles> }) {
  const thumbnail = useVideoThumbnail(uri);
  return (
    <>
      {thumbnail && <Image source={{ uri: thumbnail }} style={StyleSheet.absoluteFill} resizeMode="cover" />}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={styles.playBadge}>
          <Text style={styles.playText}>▶</Text>
        </View>
      </View>
    </>
  );
}

function makeStyles(colors: Colors) {
  return StyleSheet.create({
    grid: {
      width: SINGLE_MAX_WIDTH,
      flexDirection: "row",
      flexWrap: "wrap",
      gap: GRID_GAP,
    },
    // Rounded corners, no border or frame. The background only shows while
    // the photo is loading.
    tile: {
      borderRadius: RADIUS,
      overflow: "hidden",
      backgroundColor: colors.border,
    },
    videoTile: {
      backgroundColor: "#1f1f24",
    },
    moreOverlay: {
      ...StyleSheet.absoluteFillObject,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "rgba(0,0,0,0.5)",
    },
    moreText: {
      color: "white",
      fontSize: 26,
      fontFamily: fonts.bold,
    },
    playBadge: {
      position: "absolute",
      top: 8,
      right: 8,
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: "rgba(0,0,0,0.45)",
      alignItems: "center",
      justifyContent: "center",
    },
    playText: {
      color: "white",
      fontSize: 11,
      marginLeft: 2,
    },
  });
}

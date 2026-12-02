import { bchatMedia } from "../../platform/video";

// Lets music a video paused start again. Call it once no video is playing.
export function releaseAudio() {
  bchatMedia().releaseAudio().catch(() => {});
}

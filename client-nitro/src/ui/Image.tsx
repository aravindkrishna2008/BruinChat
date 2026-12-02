import { useCallback, useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { Image as NImage, type ViewRef } from 'nitro-ui-renderer'
import { ImageFactory, ImageLoader, type Image as NativeImage } from 'nitro-ui-renderer/hybrids'
import { convertStyle, type AnyStyle, type ImageStyle, type StyleProp } from './styles'
import { createViewHandle, useOnLayout, type IgnoredViewProps, type LayoutChangeEvent, type ViewHandle } from './View'
import { useAccessibility } from './accessibility'

export interface ImageURISource {
  uri?: string
  width?: number
  height?: number
  headers?: Record<string, string>
  cache?: string
}

/** `{ uri }`, a bundled image (an asset import), or a native image. */
export type ImageSourcePropType = ImageURISource | ImageLoader | NativeImage | { default: ImageLoader }

export type ImageResizeMode = 'cover' | 'contain' | 'stretch' | 'center' | 'repeat'

export interface ImageProps extends IgnoredViewProps {
  source?: ImageSourcePropType | null
  style?: StyleProp<ImageStyle>
  resizeMode?: ImageResizeMode
  tintColor?: string
  onLayout?: (event: LayoutChangeEvent) => void
  onLoad?: (event: { nativeEvent: { source: { width: number; height: number; uri?: string } } }) => void
  onError?: (event: { nativeEvent: { error: string } }) => void
  onLoadEnd?: () => void
  fadeDuration?: number
  progressiveRenderingEnabled?: boolean
  ref?: Ref<ViewHandle>
}

declare function atob(data: string): string

/** Remote loaders are shared across views and screens so a URL decodes once. */
const MAX_CACHED_LOADERS = 300
const loaders = new Map<string, ImageLoader>()

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes.buffer
}

type LoadState =
  | { status: 'pending' }
  | { status: 'loaded'; width: number; height: number }
  | { status: 'error'; error: string }

interface LoadRecord {
  uri: string
  state: LoadState
  listeners: Set<() => void>
}

/** What each URI loader last did, so Image can report onLoad and onError (RN fires them per view). */
const records = new WeakMap<ImageLoader, LoadRecord>()

/** Pixel size from an encoded PNG, GIF, JPEG or WebP header; 0 x 0 when unknown. */
export function encodedImageSize(buffer: ArrayBuffer): { width: number; height: number } {
  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)
  const none = { width: 0, height: 0 }
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { width: view.getUint32(16), height: view.getUint32(20) }
  }
  if (bytes.length >= 10 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
    return { width: view.getUint16(6, true), height: view.getUint16(8, true) }
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) return none
      const marker = bytes[offset + 1]!
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { width: view.getUint16(offset + 7), height: view.getUint16(offset + 5) }
      }
      offset += 2 + view.getUint16(offset + 2)
    }
    return none
  }
  if (bytes.length >= 30 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') {
    const chunk = String.fromCharCode(...bytes.slice(12, 16))
    if (chunk === 'VP8 ') return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff }
    if (chunk === 'VP8L') {
      const bits = view.getUint32(21, true)
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }
    }
    if (chunk === 'VP8X') {
      return { width: (bytes[24]! | (bytes[25]! << 8) | (bytes[26]! << 16)) + 1, height: (bytes[27]! | (bytes[28]! << 8) | (bytes[29]! << 16)) + 1 }
    }
  }
  return none
}

function settle(record: LoadRecord, state: LoadState) {
  record.state = state
  for (const listener of [...record.listeners]) listener()
}

/** A loader whose callback records the outcome; the native view still decodes the bytes. */
function trackedLoader(uri: string, load: () => Promise<ArrayBuffer | NativeImage>): ImageLoader {
  const record: LoadRecord = { uri, state: { status: 'pending' }, listeners: new Set() }
  const loader = new ImageLoader(async () => {
    record.state = { status: 'pending' }
    try {
      const result = await load()
      const size = result instanceof ArrayBuffer ? encodedImageSize(result) : { width: (result as NativeImage).width, height: (result as NativeImage).height }
      settle(record, { status: 'loaded', ...size })
      return result
    } catch (error) {
      settle(record, { status: 'error', error: error instanceof Error ? error.message : String(error) })
      throw error
    }
  })
  records.set(loader, record)
  return loader
}

function createLoader(uri: string, headers?: Record<string, string>): ImageLoader {
  if (uri.startsWith('file://') || uri.startsWith('/')) {
    const path = decodeURIComponent(uri.replace(/^file:\/\//, ''))
    return trackedLoader(uri, () => ImageFactory.loadFromFileAsync(path))
  }
  if (uri.startsWith('data:')) {
    const comma = uri.indexOf(',')
    const meta = uri.slice(5, comma)
    const payload = uri.slice(comma + 1)
    const buffer = meta.endsWith(';base64') ? base64ToArrayBuffer(payload) : new TextEncoder().encode(decodeURIComponent(payload)).buffer as ArrayBuffer
    return trackedLoader(uri, async () => buffer)
  }
  return trackedLoader(uri, async () => {
    const response = await fetch(uri, headers ? { headers } : undefined)
    if (!response.ok) throw new Error(`Image request failed with status ${response.status}: ${uri}`)
    return response.arrayBuffer()
  })
}

/** The shared loader for a URI, most recently used last. */
export function imageLoaderForUri(uri: string, headers?: Record<string, string>): ImageLoader {
  let loader = loaders.get(uri)
  if (loader) {
    loaders.delete(uri)
  } else {
    loader = createLoader(uri, headers)
    if (loaders.size >= MAX_CACHED_LOADERS) {
      const oldest = loaders.keys().next().value
      if (oldest !== undefined) loaders.delete(oldest)
    }
  }
  loaders.set(uri, loader)
  return loader
}

type Resolved = { image: ImageLoader | NativeImage; uri?: string; width?: number; height?: number }

function resolveSource(source: ImageSourcePropType | null | undefined): Resolved | undefined {
  if (!source) return undefined
  if (Array.isArray(source)) return resolveSource(source[0])
  if ('default' in source && source.default) return { image: source.default }
  if ('uri' in source || 'width' in source || 'headers' in source) {
    const uri = (source as ImageURISource).uri
    if (!uri) return undefined
    const { width, height, headers } = source as ImageURISource
    return { image: imageLoaderForUri(uri, headers), uri, width, height }
  }
  return { image: source as ImageLoader | NativeImage }
}

const resizeModes = { cover: 'cover', contain: 'contain', stretch: 'stretch', center: 'center', repeat: 'cover' } as const

/** React Native's Image on NitroUI: `source={{ uri }}` (http, file and data URIs) or a bundled asset import. */
function ImageComponent(props: ImageProps) {
  const { source, style, resizeMode, tintColor, onLayout, onLoad, onError, onLoadEnd, ref } = props
  const converted = convertStyle(style as StyleProp<AnyStyle>)
  const nativeRef = useRef<ViewRef | null>(null)
  const getNative = useCallback(() => nativeRef.current, [])
  useImperativeHandle(ref, () => createViewHandle(getNative), [getNative])
  useOnLayout(onLayout, getNative)
  useAccessibility(props, getNative)

  const resolved = resolveSource(source)
  useLoadEvents(resolved, { onLoad, onError, onLoadEnd })
  const layout = { overflow: 'hidden' as const, width: resolved?.width, height: resolved?.height, ...converted.layout }
  const imageStyle = tintColor === undefined ? converted.image : { ...converted.image, tintColor }
  return (
    <NImage
      ref={nativeRef as never}
      layout={layout}
      style={imageStyle}
      image={resolved?.image}
      recyclingKey={resolved?.uri}
      resizeMode={resizeModes[resizeMode ?? converted.resizeMode ?? 'cover']}
    />
  )
}

type LoadEvents = Pick<ImageProps, 'onLoad' | 'onError' | 'onLoadEnd'>

/** onLoad / onError / onLoadEnd once per source per view, as React Native fires them. */
function useLoadEvents(resolved: Resolved | undefined, events: LoadEvents) {
  const latest = useRef(events)
  latest.current = events
  const wanted = events.onLoad !== undefined || events.onError !== undefined || events.onLoadEnd !== undefined
  const image = resolved?.image
  useEffect(() => {
    if (!wanted || !image) return
    let reported: LoadState | undefined
    const report = (state: LoadState, uri?: string) => {
      if (state.status === 'pending' || state === reported) return
      reported = state
      const { onLoad, onError, onLoadEnd } = latest.current
      if (state.status === 'loaded') onLoad?.({ nativeEvent: { source: { width: state.width, height: state.height, uri } } })
      else onError?.({ nativeEvent: { error: state.error } })
      onLoadEnd?.()
    }
    const record = records.get(image as ImageLoader)
    if (record) {
      const listener = () => report(record.state, record.uri)
      record.listeners.add(listener)
      listener()
      return () => { record.listeners.delete(listener) }
    }
    // Bundled assets and native images have no fetch to observe; they are ready once resolved.
    let cancelled = false
    const ready = typeof (image as Partial<ImageLoader>).loadImage === 'function' ? (image as ImageLoader).loadImage() : Promise.resolve(image as NativeImage)
    ready.then(
      (loaded) => { if (!cancelled) report({ status: 'loaded', width: loaded.width, height: loaded.height }) },
      (error) => { if (!cancelled) report({ status: 'error', error: String(error) }) },
    )
    return () => { cancelled = true }
  }, [image, wanted])
}

function loaderFor(uri: string): ImageLoader {
  return imageLoaderForUri(uri)
}

/** React Native's Image statics. Sizes are in pixels, as in React Native. */
export const Image = Object.assign(ImageComponent, {
  getSize(uri: string, success: (width: number, height: number) => void, failure?: (error: unknown) => void) {
    loaderFor(uri).loadImage().then((image) => success(image.width, image.height), (error) => failure?.(error))
  },
  getSizeWithHeaders(uri: string, headers: Record<string, string>, success: (width: number, height: number) => void, failure?: (error: unknown) => void) {
    imageLoaderForUri(uri, headers).loadImage().then((image) => success(image.width, image.height), (error) => failure?.(error))
  },
  async prefetch(uri: string): Promise<boolean> {
    await loaderFor(uri).loadImage()
    return true
  },
})

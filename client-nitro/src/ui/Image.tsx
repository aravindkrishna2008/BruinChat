import { useCallback, useImperativeHandle, useRef, type Ref } from 'react'
import { Image as NImage, type ViewRef } from 'nitro-ui-renderer'
import { ImageFactory, ImageLoader, type Image as NativeImage } from 'nitro-ui-renderer/hybrids'
import { convertStyle, type AnyStyle, type ImageStyle, type StyleProp } from './styles'
import { createViewHandle, useOnLayout, type IgnoredViewProps, type LayoutChangeEvent, type ViewHandle } from './View'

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

function createLoader(uri: string, headers?: Record<string, string>): ImageLoader {
  if (uri.startsWith('file://') || uri.startsWith('/')) {
    const path = decodeURIComponent(uri.replace(/^file:\/\//, ''))
    return new ImageLoader(() => ImageFactory.loadFromFileAsync(path))
  }
  if (uri.startsWith('data:')) {
    const comma = uri.indexOf(',')
    const meta = uri.slice(5, comma)
    const payload = uri.slice(comma + 1)
    const buffer = meta.endsWith(';base64') ? base64ToArrayBuffer(payload) : new TextEncoder().encode(decodeURIComponent(payload)).buffer as ArrayBuffer
    return new ImageLoader(async () => buffer)
  }
  return new ImageLoader(async () => {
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
  const { source, style, resizeMode, tintColor, onLayout, ref } = props
  const converted = convertStyle(style as StyleProp<AnyStyle>)
  const nativeRef = useRef<ViewRef | null>(null)
  const getNative = useCallback(() => nativeRef.current, [])
  useImperativeHandle(ref, () => createViewHandle(getNative), [getNative])
  useOnLayout(onLayout, getNative)

  const resolved = resolveSource(source)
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

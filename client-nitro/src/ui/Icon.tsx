import { Image as NImage, View as NView } from 'nitro-ui-renderer'
import { ImageFactory, type Image as NativeImage, type ImageLoader } from 'nitro-ui-renderer/hybrids'
import googleLogo from '../assets/icons/logo-google.svg'
import { convertStyle, type AnyStyle, type StyleProp, type TextStyle } from './styles'

/** Ionicons used by the Expo client, mapped to SF Symbols (or a bundled SVG for brand marks). */
const symbols = {
  'add': 'plus',
  'arrow-back': 'arrow.left',
  'arrow-undo': 'arrowshape.turn.up.left.fill',
  'arrow-undo-outline': 'arrowshape.turn.up.left',
  'ban-outline': 'nosign',
  'bulb-outline': 'lightbulb',
  'car-outline': 'car',
  'chatbubble-outline': 'bubble.left',
  'chatbubbles': 'bubble.left.and.bubble.right.fill',
  'checkmark': 'checkmark',
  'checkmark-circle': 'checkmark.circle.fill',
  'checkmark-circle-outline': 'checkmark.circle',
  'close': 'xmark',
  'fast-food-outline': 'takeoutbag.and.cup.and.straw',
  'flag-outline': 'flag',
  'football-outline': 'soccerball',
  'hand-left-outline': 'hand.raised',
  'happy-outline': 'face.smiling',
  'heart-outline': 'heart',
  'home': 'house.fill',
  'logo-google': null,
  'paw-outline': 'pawprint',
  'pencil': 'pencil',
  'play': 'play.fill',
  'people-outline': 'person.2',
  'person': 'person.fill',
  'person-circle-outline': 'person.crop.circle',
  'school-outline': 'graduationcap',
  'search': 'magnifyingglass',
  'settings': 'gearshape.fill',
  'shield-checkmark': 'checkmark.shield.fill',
  'time-outline': 'clock',
  'trash-outline': 'trash',
} as const satisfies Record<string, string | null>

export type IoniconName = keyof typeof symbols

const assets: Partial<Record<IoniconName, ImageLoader>> = { 'logo-google': googleLogo }
const FALLBACK_SYMBOL = 'questionmark.square.dashed'
const loaded = new Map<string, NativeImage>()

function symbolImage(name: string): NativeImage | undefined {
  const cached = loaded.get(name)
  if (cached) return cached
  try {
    const image = ImageFactory.loadFromSymbol(name)
    loaded.set(name, image)
    return image
  } catch {
    return name === FALLBACK_SYMBOL ? undefined : symbolImage(FALLBACK_SYMBOL)
  }
}

export function iconImage(name: string): NativeImage | ImageLoader | undefined {
  const asset = assets[name as IoniconName]
  if (asset) return asset
  const symbol = (symbols as Record<string, string | null>)[name]
  return symbolImage(symbol ?? FALLBACK_SYMBOL)
}

export interface IconProps {
  name: IoniconName
  size?: number
  color?: string
  style?: StyleProp<TextStyle>
}

/** Ionicons glyphs fill about 86% of their em box; SF Symbol images are cropped to the glyph. */
const GLYPH_SCALE = 0.86

/** An Ionicons-compatible icon drawn with SF Symbols, tinted with `color`. */
export function Icon(props: IconProps) {
  const { name, size = 12, color = 'black', style } = props
  const converted = convertStyle(style as StyleProp<AnyStyle>)
  const glyph = Math.round(size * GLYPH_SCALE)
  return (
    <NView
      isUserInteractionEnabled={false}
      layout={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', ...converted.layout }}
      style={converted.style}
    >
      <NImage
        image={iconImage(name)}
        resizeMode="contain"
        layout={{ width: glyph, height: glyph }}
        style={{ tintColor: converted.text.color ?? color }}
      />
    </NView>
  )
}

const glyphMap = Object.fromEntries(Object.keys(symbols).map((name, index) => [name, 0xf100 + index])) as Record<IoniconName, number>

/** Drop-in for `@expo/vector-icons`' Ionicons, including `Ionicons.glyphMap` for name types. */
export const Ionicons = Object.assign((props: IconProps) => <Icon {...props} />, { glyphMap })

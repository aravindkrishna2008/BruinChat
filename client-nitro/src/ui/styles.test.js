import { describe, expect, mock, test } from 'bun:test'
import { processColor } from '../../node_modules/nitro-ui-renderer/src/ColorValue.ts'

// The renderer entry point needs the native runtime; styles.ts only uses its color parser.
mock.module('nitro-ui-renderer', () => ({ processColor }))
mock.module('./fonts', () => ({
  resolveFont: (name) => (name.startsWith('Quicksand_') ? { name } : undefined),
}))

const { convertStyle, flattenStyle } = await import('./styles.ts')

describe('flattenStyle', () => {
  test('merges nested arrays left to right and skips falsy entries', () => {
    const flat = flattenStyle([{ padding: 4, color: 'red' }, false, null, [{ padding: 8 }, undefined]])
    expect(flat).toEqual({ padding: 8, color: 'red' })
  })

  test('returns the same object for a plain style so conversion is memoized', () => {
    const style = { flex: 1 }
    expect(flattenStyle(style)).toBe(style)
    expect(convertStyle(style)).toBe(convertStyle(style))
  })
})

describe('convertStyle', () => {
  test('splits layout, drawing and text channels', () => {
    const converted = convertStyle({ flex: 1, padding: 8, backgroundColor: 'white', borderRadius: 12, color: '#333', fontSize: 16, fontWeight: '600' })
    expect(converted.layout).toEqual({ flex: 1, padding: 8 })
    expect(converted.style).toMatchObject({ background: 'white', cornerRadius: 12 })
    expect(converted.text).toMatchObject({ color: '#333', fontSize: 16, fontWeight: 'semibold' })
  })

  test('maps iOS shadows to a box shadow with opacity folded into the color', () => {
    const converted = convertStyle({ shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } })
    expect(converted.style.boxShadow).toEqual([{ offsetX: 0, offsetY: 2, blurRadius: 8, color: 0x00000080 }])
    expect(convertStyle({ shadowColor: '#000', shadowRadius: 4 }).style.boxShadow).toBeUndefined()
  })

  test('draws per-side borders as edges and insets the content by their width', () => {
    const converted = convertStyle({ borderBottomWidth: 2, borderBottomColor: 'red', paddingVertical: 10 })
    expect(converted.edges).toEqual({ bottom: { width: 2, color: 'red' } })
    expect(converted.layout.paddingBottom).toBe(12)
    expect(converted.layout.borderWidth).toBeUndefined()
  })

  test('keeps uniform borders native', () => {
    const converted = convertStyle({ borderWidth: 1, borderColor: 'blue' })
    expect(converted.layout.borderWidth).toBe(1)
    expect(converted.style.borderColor).toBe('blue')
    expect(converted.edges).toBeUndefined()
  })

  test('uses masked corners for equal radii and a corner mask for differing radii', () => {
    const top = convertStyle({ borderTopLeftRadius: 10, borderTopRightRadius: 10 })
    expect(top.style).toMatchObject({ cornerRadius: 10, maskedCorners: ['topLeft', 'topRight'] })
    const bubble = convertStyle({ borderRadius: 20, borderBottomRightRadius: 6 })
    expect(bubble.corners).toEqual({ topLeft: 20, topRight: 20, bottomLeft: 20, bottomRight: 6 })
  })

  test('draws dashed and dotted borders as a stroke and insets the content by their width', () => {
    const converted = convertStyle({ borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'orange', borderRadius: 20, padding: 16 })
    expect(converted.dashed).toEqual({ width: 1.5, color: 'orange', radius: 20, dotted: false })
    expect(converted.layout).toMatchObject({ paddingTop: 17.5, paddingRight: 17.5, paddingBottom: 17.5, paddingLeft: 17.5 })
    expect(converted.layout.borderWidth).toBeUndefined()
    expect(converted.style.borderColor).toBeUndefined()
    expect(convertStyle({ borderWidth: 1, borderStyle: 'dotted' }).dashed).toMatchObject({ dotted: true, color: 'black' })
    expect(convertStyle({ borderWidth: 1, borderStyle: 'dashed', borderTopColor: 'red', borderColor: 'blue' }).dashed).toBeUndefined()
  })

  test('maps transforms, logical edges and display none', () => {
    const converted = convertStyle({ transform: [{ rotate: '90deg' }, { scaleY: -1 }], start: 4, marginEnd: 2 })
    expect(converted.style).toMatchObject({ rotate: 90, scaleY: -1 })
    expect(converted.layout).toMatchObject({ left: 4, marginRight: 2 })
    const hidden = convertStyle({ display: 'none', width: 100 })
    expect(hidden.hidden).toBe(true)
    expect(hidden.layout).toMatchObject({ position: 'absolute', width: 0, height: 0 })
  })

  test('resolves bundled Quicksand families', () => {
    expect(convertStyle({ fontFamily: 'Quicksand_700Bold' }).text.font).toEqual({ name: 'Quicksand_700Bold' })
    expect(convertStyle({ fontFamily: 'Helvetica' }).text.font).toBeUndefined()
  })
})

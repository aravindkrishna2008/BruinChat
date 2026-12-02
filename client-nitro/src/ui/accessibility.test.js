import { describe, expect, mock, test } from 'bun:test'

mock.module('./native', () => ({ bchatNative: () => ({}) }))

const { toNativeAccessibility } = await import('./accessibility.ts')

describe('toNativeAccessibility', () => {
  test('leaves views without accessibility props alone', () => {
    expect(toNativeAccessibility({})).toBeUndefined()
  })

  test('pressables are accessibility elements by default, as in React Native', () => {
    expect(toNativeAccessibility({}, true)).toMatchObject({ accessible: true, traits: [] })
    expect(toNativeAccessibility({ accessible: false }, true)).toMatchObject({ accessible: false })
  })

  test('maps roles and states to UIKit traits', () => {
    expect(toNativeAccessibility({ accessibilityRole: 'button', accessibilityLabel: 'Back' })).toMatchObject({ label: 'Back', traits: ['button'] })
    expect(toNativeAccessibility({ accessibilityRole: 'imagebutton' }).traits).toEqual(['image', 'button'])
    expect(toNativeAccessibility({ accessibilityRole: 'header' }).traits).toEqual(['header'])
    expect(toNativeAccessibility({ accessibilityRole: 'radio', accessibilityState: { selected: true } })).toMatchObject({ traits: ['selected'], value: 'radio button' })
    expect(toNativeAccessibility({ accessibilityRole: 'button', accessibilityState: { disabled: true } }).traits).toEqual(['button', 'notEnabled'])
  })

  test('speaks checkbox roles and checked state in the value, like RCTViewComponentView', () => {
    expect(toNativeAccessibility({ accessibilityRole: 'checkbox', accessibilityState: { checked: false } }).value).toBe('checkbox, unchecked')
    expect(toNativeAccessibility({ accessibilityRole: 'checkbox', accessibilityState: { checked: true } }).value).toBe('checkbox, checked')
    expect(toNativeAccessibility({ accessibilityValue: { now: 30, min: 0, max: 60 } }).value).toBe('50%')
  })

  test('passes actions with their labels', () => {
    expect(toNativeAccessibility({ accessibilityActions: [{ name: 'activate' }, { name: 'reply', label: 'Reply' }] })).toMatchObject({
      actions: ['activate', 'reply'],
      actionLabels: ['', 'Reply'],
    })
  })
})

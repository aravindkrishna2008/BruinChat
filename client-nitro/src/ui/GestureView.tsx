import { useCallback, useImperativeHandle, useRef } from 'react'
import { GestureRecognizerState, type ViewRef } from 'nitro-ui-renderer'
import { GestureHost } from 'app-bchatmedia'
import { convertStyle, type AnyStyle, type StyleProp } from './styles'
import { createViewHandle, type ViewProps } from './View'
import { useAccessibility } from './accessibility'

export interface PinchEvent {
  state: GestureRecognizerState
  /** Relative to where the pinch began. */
  scale: number
  /** The point between the fingers, in this view. */
  focalX: number
  focalY: number
}

export interface TouchEvent {
  state: GestureRecognizerState
  /** Where the finger is, in this view. */
  x: number
  y: number
}

export interface GestureViewProps extends Omit<ViewProps, 'onLayout' | 'gradient'> {
  /** A pinch that recognizes together with the pan recognizers in `gestureRecognizers`. */
  onPinch?: (event: PinchEvent) => void
  /**
   * Begins on touch down and follows the finger, like a gesture-handler Pan with minDistance(0).
   * Pans on the views around it wait for it, like blocksExternalGesture.
   */
  onTouch?: (event: TouchEvent) => void
}

/**
 * A View with what NitroUI's View lacks: pinch (with focal point), touch tracking, and
 * `pointerEvents="box-none"`.
 */
export function GestureView(props: GestureViewProps) {
  const { style, children, pointerEvents, ref, gestureRecognizers, onPinch, onTouch } = props
  const converted = convertStyle(style as StyleProp<AnyStyle>)
  const nativeRef = useRef<ViewRef | null>(null)
  const getNative = useCallback(() => nativeRef.current, [])
  useImperativeHandle(ref, () => createViewHandle(getNative), [getNative])
  useAccessibility(props, getNative)
  const handlers = useRef({ onPinch, onTouch })
  handlers.current = { onPinch, onTouch }
  const pinch = useCallback((state: number, scale: number, focalX: number, focalY: number) => {
    handlers.current.onPinch?.({ state, scale, focalX, focalY })
  }, [])
  const touch = useCallback((state: number, x: number, y: number) => {
    handlers.current.onTouch?.({ state, x, y })
  }, [])
  const events = pointerEvents ?? converted.pointerEvents
  return (
    <GestureHost
      ref={nativeRef as never}
      layout={converted.layout}
      style={converted.shared}
      isUserInteractionEnabled={events === 'none' ? false : undefined}
      passesTouchesThrough={events === 'box-none'}
      gestureRecognizers={gestureRecognizers}
      onPinch={onPinch ? pinch : undefined}
      onTouch={onTouch ? touch : undefined}
    >
      {children}
    </GestureHost>
  )
}

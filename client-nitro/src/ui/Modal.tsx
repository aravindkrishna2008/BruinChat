import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { RendererContext, RootLayoutContext, ViewController, ViewControllerContext, viewPropsSetters, type ReactRoot } from 'nitro-ui-renderer'
import { bchatNative } from './native'

export interface ModalProps {
  visible?: boolean
  transparent?: boolean
  animationType?: 'none' | 'slide' | 'fade'
  onRequestClose?: () => void
  onShow?: () => void
  onDismiss?: () => void
  /** Accepted for parity; iOS modals already draw under the status bar. */
  statusBarTranslucent?: boolean
  presentationStyle?: 'fullScreen' | 'pageSheet' | 'formSheet' | 'overFullScreen'
  supportedOrientations?: readonly string[]
  children?: ReactNode
}

type Host = { controller: ViewController; container: ReactRoot }

function sizeRoot(host: Host, width: number, height: number) {
  viewPropsSetters.layout?.(host.controller.view, { width, height, flexDirection: 'column' })
}

/**
 * React Native's Modal on NitroUI: a full-screen view controller presented from the topmost
 * controller, with the children rendered into it through a portal, so React context is shared
 * with the presenting tree. Content stays mounted until the dismissal animation finishes.
 */
export function Modal(props: ModalProps) {
  const { visible = true, transparent = false, animationType = 'none', onShow, onDismiss, children } = props
  const renderer = useContext(RendererContext)
  if (renderer === undefined) throw new Error('Modal must be used inside a NitroUI root.')
  const [host] = useState<Host>(() => {
    const controller = new ViewController()
    const [width, height] = bchatNative().windowSize
    const host = { controller, container: { rootView: controller.view } }
    sizeRoot(host, width ?? 0, height ?? 0)
    return host
  })
  const [presented, setPresented] = useState(false)
  const callbacks = useRef({ onShow, onDismiss })
  callbacks.current = { onShow, onDismiss }
  const requestLayout = useMemo(() => () => renderer.requestPortalLayout(host.container), [renderer, host])

  useLayoutEffect(() => {
    host.controller.view.setBackgroundColor(transparent ? 0x00000000 : 0xffffffff)
  }, [host, transparent])

  useEffect(() => {
    const subscription = host.controller.addOnSizeChangedListener((size) => {
      sizeRoot(host, size.width, size.height)
      requestLayout()
    })
    return () => subscription.remove()
  }, [host, requestLayout])

  useLayoutEffect(() => {
    let cancelled = false
    if (visible) {
      requestLayout()
      bchatNative().presentModal(host.controller, transparent, animationType).then(() => {
        if (cancelled) return
        setPresented(true)
        callbacks.current.onShow?.()
      }, (error) => console.error('Modal presentation failed', error))
    } else if (presented) {
      bchatNative().dismissModal(host.controller, animationType !== 'none').then(() => {
        if (cancelled) return
        setPresented(false)
        callbacks.current.onDismiss?.()
      })
    }
    return () => { cancelled = true }
  }, [visible])

  useEffect(() => () => {
    bchatNative().dismissModal(host.controller, false).catch(() => {})
  }, [host])

  if (!visible && !presented) return null
  return renderer.createPortal(
    <ViewControllerContext.Provider value={host.controller}>
      <RootLayoutContext.Provider value={requestLayout}>
        {children}
      </RootLayoutContext.Provider>
    </ViewControllerContext.Provider>,
    host.container,
    'modal',
  )
}

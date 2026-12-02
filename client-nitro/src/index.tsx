import { registerApp } from 'nitro-ui-renderer'
import { App } from './App'
import { KitchenSink } from './dev/KitchenSink'
import { bchatNative } from './ui/native'

registerApp(bchatNative().launchArguments.includes('-BChatKitchenSink') ? KitchenSink : App)

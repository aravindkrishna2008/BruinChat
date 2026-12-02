import { registerApp } from "nitro-ui-renderer";
// Web globals the Expo code expects; installed before any module that reads them.
import "./lib/shims/installWebSocket";
import "./lib/shims/installFormData";
import { App } from "./App";
import { KitchenSink } from "./dev/KitchenSink";
import { bchatNative } from "./ui/native";

registerApp(bchatNative().launchArguments.includes("-BChatKitchenSink") ? KitchenSink : App);

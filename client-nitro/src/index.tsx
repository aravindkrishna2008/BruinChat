import { createElement } from "react";
import { Appearance, Application, ViewController, Window, processColor, renderRoot } from "nitro-ui-renderer";
// Web globals the Expo code expects; installed before any module that reads them.
import "./lib/shims/installWebSocket";
import "./lib/shims/installFormData";
import { App } from "./App";
import { themeBackground } from "./context/ThemeContext";
import { KitchenSink } from "./dev/KitchenSink";
import { bchatNative } from "./ui/native";

const Root = bchatNative().launchArguments.includes("-BChatKitchenSink") ? KitchenSink : App;

// registerApp, except that the root view takes the theme's background instead
// of white, which showed for a frame between the launch screen and the first
// render. The window already carries the saved theme (ThemeContext).
Application.registerRoot((scene) => {
  const controller = new ViewController();
  const window = new Window(scene, controller);
  controller.view.setBackgroundColor(processColor(themeBackground(Appearance.getColorScheme())));
  renderRoot(createElement(Root), controller);
  return window;
});

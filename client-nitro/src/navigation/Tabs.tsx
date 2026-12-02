// expo-router's <Tabs> on nitro-ui-navigation's native UITabBarController.
// Supported screen options: title, tabBarIcon (an SF Symbol), tabBarBadge,
// tabBarBadgeStyle, and href: null to hide a tab. Navigator screenOptions set
// the tab bar's tint colors, label font, background and top border.
import { Children, isValidElement, useLayoutEffect, type ReactElement, type ReactNode } from "react";
import { createBottomTabNavigator, type TabBarIcon } from "nitro-ui-navigation";
import { processColor } from "nitro-ui-renderer";
import { resolveFont } from "../ui/fonts";
import { bchatNative } from "../ui/native";
import type { TabName } from "./paths";
import { TAB_SCREENS } from "./routes";
import { withContentStyle } from "./Stack";

export type TabsScreenOptions = {
  title?: string;
  href?: null;
  tabBarIcon?: TabBarIcon;
  tabBarBadge?: number | string;
  tabBarBadgeStyle?: { backgroundColor?: string; fontFamily?: string };
};
export type TabsNavigatorOptions = {
  headerShown?: boolean;
  tabBarActiveTintColor?: string;
  tabBarInactiveTintColor?: string;
  tabBarLabelStyle?: { fontFamily?: string; fontSize?: number };
  tabBarStyle?: { backgroundColor?: string; borderTopColor?: string };
};
type TabsScreenProps = {
  name: TabName;
  options?: TabsScreenOptions;
  listeners?: { focus?: () => void; blur?: () => void };
};

const Tab = createBottomTabNavigator();
// Built on first render: routes.ts imports this module's importers.
let screens: typeof TAB_SCREENS | undefined;
function tabScreens() {
  screens ??= Object.fromEntries(
    Object.entries(TAB_SCREENS).map(([name, component]) => [name, withContentStyle(component)])
  ) as typeof TAB_SCREENS;
  return screens;
}

const color = (value: string | undefined) => (value === undefined ? undefined : processColor(value));
const font = (family: string | undefined) => (family === undefined ? undefined : resolveFont(family));

export function Tabs({ screenOptions = {}, children }: { screenOptions?: TabsNavigatorOptions; children?: ReactNode }) {
  const declared = Children.toArray(children).filter(
    (child): child is ReactElement<TabsScreenProps> => isValidElement(child)
  );
  // UIKit styles badges per tab bar, so the first screen's tabBarBadgeStyle applies to every badge.
  const badge = declared.find((screen) => screen.props.options?.tabBarBadgeStyle)?.props.options?.tabBarBadgeStyle;
  const { tabBarActiveTintColor, tabBarInactiveTintColor, tabBarLabelStyle, tabBarStyle } = screenOptions;
  useLayoutEffect(() => {
    bchatNative().setTabBarAppearance({
      activeTintColor: color(tabBarActiveTintColor),
      inactiveTintColor: color(tabBarInactiveTintColor),
      backgroundColor: color(tabBarStyle?.backgroundColor),
      borderColor: color(tabBarStyle?.borderTopColor),
      labelFont: font(tabBarLabelStyle?.fontFamily),
      labelFontSize: tabBarLabelStyle?.fontSize,
      badgeColor: color(badge?.backgroundColor),
      badgeFont: font(badge?.fontFamily),
    });
  }, [
    tabBarActiveTintColor, tabBarInactiveTintColor, tabBarStyle?.backgroundColor, tabBarStyle?.borderTopColor,
    tabBarLabelStyle?.fontFamily, tabBarLabelStyle?.fontSize, badge?.backgroundColor, badge?.fontFamily,
  ]);
  return (
    <Tab.Navigator>
      {declared
        .filter((screen) => screen.props.options?.href !== null)
        .map(({ props: { name, options, listeners } }) => {
          const { href: _href, tabBarBadgeStyle: _badgeStyle, ...tabOptions } = options ?? {};
          return <Tab.Screen key={name} name={name} component={tabScreens()[name]} options={tabOptions} listeners={listeners} />;
        })}
    </Tab.Navigator>
  );
}

Tabs.Screen = function TabsScreen(_props: TabsScreenProps) {
  return null;
};

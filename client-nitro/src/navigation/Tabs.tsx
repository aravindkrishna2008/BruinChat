// expo-router's <Tabs> on nitro-ui-navigation's native UITabBarController.
// Supported options: title, tabBarIcon (an SF Symbol), tabBarBadge, and
// href: null to hide a tab. Tab bar colors and label fonts are not settable
// in NitroUI 0.2.1.
import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { createBottomTabNavigator, type TabBarIcon } from "nitro-ui-navigation";
import type { TabName } from "./paths";
import { TAB_SCREENS } from "./routes";
import { withContentStyle } from "./Stack";

export type TabsScreenOptions = {
  title?: string;
  href?: null;
  tabBarIcon?: TabBarIcon;
  tabBarBadge?: number | string;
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

export function Tabs({ children }: { screenOptions?: object; children?: ReactNode }) {
  const declared = Children.toArray(children).filter(
    (child): child is ReactElement<TabsScreenProps> => isValidElement(child)
  );
  return (
    <Tab.Navigator>
      {declared
        .filter((screen) => screen.props.options?.href !== null)
        .map(({ props: { name, options, listeners } }) => {
          const { href: _href, ...tabOptions } = options ?? {};
          return <Tab.Screen key={name} name={name} component={tabScreens()[name]} options={tabOptions} listeners={listeners} />;
        })}
    </Tab.Navigator>
  );
}

Tabs.Screen = function TabsScreen(_props: TabsScreenProps) {
  return null;
};

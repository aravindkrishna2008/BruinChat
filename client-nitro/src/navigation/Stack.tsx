// The root stack: expo-router's <Stack> from app/_layout.tsx, with every
// route in ./routes registered as a screen.
import { createContext, useContext, type ComponentType, type ReactNode } from "react";
import { createStackNavigator } from "nitro-ui-navigation";
import { View } from "../ui";
import { INITIAL_ROUTE } from "./paths";
import { STACK_ROUTES } from "./routes";

type ContentStyle = { backgroundColor?: string };
const ContentStyleContext = createContext<ContentStyle | undefined>(undefined);

// Applies the layout's contentStyle behind a screen, as expo-router does.
export function withContentStyle(Screen: ComponentType): ComponentType {
  return function ContentScreen() {
    const contentStyle = useContext(ContentStyleContext);
    return (
      <View style={[{ flex: 1 }, contentStyle]}>
        <Screen />
      </View>
    );
  };
}

export function ContentStyleProvider({ value, children }: { value?: ContentStyle; children: ReactNode }) {
  return <ContentStyleContext.Provider value={value}>{children}</ContentStyleContext.Provider>;
}

const Root = createStackNavigator();
// Built on first render: routes.ts imports this module's importers.
let screens: { name: string; component: ComponentType }[] | undefined;
function stackScreens() {
  screens ??= STACK_ROUTES.map((route) => ({ name: route.name, component: withContentStyle(route.component) }));
  return screens;
}

type StackProps = {
  screenOptions?: { headerShown?: boolean; contentStyle?: ContentStyle };
  children?: ReactNode;
};

export function Stack({ screenOptions }: StackProps) {
  return (
    <ContentStyleProvider value={screenOptions?.contentStyle}>
      <Root.Navigator initialRouteName={INITIAL_ROUTE} screenOptions={{ headerShown: screenOptions?.headerShown ?? true }}>
        {stackScreens().map((screen) => (
          <Root.Screen key={screen.name} name={screen.name} component={screen.component} />
        ))}
      </Root.Navigator>
    </ContentStyleProvider>
  );
}

// Expo layouts list their child routes; every route is already registered.
Stack.Screen = function StackScreen(_props: { name: string }) {
  return null;
};

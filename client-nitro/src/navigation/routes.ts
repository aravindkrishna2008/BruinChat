// Route name → screen component for every pattern in ./paths.
import type { ComponentType } from "react";
import Index from "../app/index";
import About from "../app/about";
import AdminTarget from "../app/admin/[targetType]/[targetId]";
import Archived from "../app/archived";
import AuthIndex from "../app/auth/index";
import Login from "../app/auth/login";
import Logo from "../app/auth/logo/logo";
import Step1 from "../app/auth/questionnaire/step1";
import Step2 from "../app/auth/questionnaire/step2";
import Step3 from "../app/auth/questionnaire/step3";
import Signup from "../app/auth/signup";
import Terms from "../app/auth/terms";
import Welcome from "../app/auth/welcome";
import WelcomeWelcome from "../app/auth/welcome/welcome";
import Banned from "../app/banned";
import Blocked from "../app/blocked";
import Chat from "../app/chat/[id]";
import ChatInfo from "../app/chat/[id]/info";
import ChatSearch from "../app/chat/[id]/search";
import ChatThread from "../app/chat/[id]/thread/[threadId]";
import Direct from "../app/direct";
import Legal from "../app/legal/[doc]";
import Reports from "../app/reports";
import TabsLayout from "../app/tabs/_layout";
import TabAdmin from "../app/tabs/admin";
import TabHome from "../app/tabs/home";
import TabProfile from "../app/tabs/profile";
import TabSettings from "../app/tabs/settings";
import { FIXTURE_API_URL } from "../config";
import DevProbe from "./DevProbe";
import { DEV_PROBE_PATTERN, routeName, STACK_PATTERNS, type Group, type TabName } from "./paths";

const SCREENS: Record<string, ComponentType> = {
  "/": Index,
  "/about": About,
  "/admin/[targetType]/[targetId]": AdminTarget,
  "/archived": Archived,
  "/auth": AuthIndex,
  "/auth/login": Login,
  "/auth/logo/logo": Logo,
  "/auth/questionnaire/step1": Step1,
  "/auth/questionnaire/step2": Step2,
  "/auth/questionnaire/step3": Step3,
  "/auth/signup": Signup,
  "/auth/terms": Terms,
  "/auth/welcome": Welcome,
  "/auth/welcome/welcome": WelcomeWelcome,
  "/banned": Banned,
  "/blocked": Blocked,
  "/chat/[id]": Chat,
  "/chat/[id]/info": ChatInfo,
  "/chat/[id]/search": ChatSearch,
  "/chat/[id]/thread/[threadId]": ChatThread,
  "/direct": Direct,
  "/legal/[doc]": Legal,
  "/reports": Reports,
  "/tabs": TabsLayout,
  [DEV_PROBE_PATTERN]: DevProbe,
};

export type StackRoute = { name: string; pattern: string; group: Group; component: ComponentType };

export const STACK_ROUTES: StackRoute[] = STACK_PATTERNS
  .filter(([pattern]) => pattern !== DEV_PROBE_PATTERN || FIXTURE_API_URL)
  .map(([pattern, group]) => ({ name: routeName(pattern), pattern, group, component: SCREENS[pattern]! }));

export const TAB_SCREENS: Record<TabName, ComponentType> = {
  home: TabHome,
  profile: TabProfile,
  admin: TabAdmin,
  settings: TabSettings,
};

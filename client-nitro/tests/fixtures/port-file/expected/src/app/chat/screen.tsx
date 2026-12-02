import { useEffect, useState } from "react";
import { View, Text, type ViewStyle, type StyleProp, SafeAreaView, Icon as Ionicons } from "../../ui";
import { Alert } from "../../platform/alert";
import { Linking } from "../../platform/linking";
import { Animated } from "react-native";
import { useRouter, useLocalSearchParams, type Href, useBottomTabBarHeight } from "../../navigation/router";
import { AsyncStorage, SecureStore } from "../../platform/storage";
import * as ImagePicker from "../../platform/imagePicker";
import * as Constants from "../../platform/constants";
import * as Haptics from "expo-haptics";
import type { Socket } from "socket.io-client";
import { io } from "socket.io-client";
import { apiFetch } from "../../lib/helper";

const icon = require("../../assets/icon.png");
const url = process.env.EXPO_PUBLIC_API_URL;

export default function Screen() {
  const isWeb = Platform.OS === "web";
  return null;
}

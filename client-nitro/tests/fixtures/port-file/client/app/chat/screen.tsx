import { useEffect, useState } from "react";
import {
  View,
  Text,
  Alert,
  Animated,
  Linking,
  type ViewStyle,
} from "react-native";
import type { StyleProp } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams, type Href } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import * as ImagePicker from "expo-image-picker";
import Constants from "expo-constants";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import * as Haptics from "expo-haptics";
import type { Socket } from "socket.io-client";
import { io } from "socket.io-client";
import { apiFetch } from "../../lib/helper";

const icon = require("../../src/assets/icon.png");
const url = process.env.EXPO_PUBLIC_API_URL;

export default function Screen() {
  const isWeb = Platform.OS === "web";
  return null;
}

import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';

export const apiFetch = () => Platform.OS;

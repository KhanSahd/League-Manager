import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import { randomUUID } from 'expo-crypto';
import { getItemAsync, setItemAsync } from 'expo-secure-store';
import { Platform } from 'react-native';
import type { DevicePushToken } from 'expo-notifications';

export const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
export const supported = Platform.OS !== 'web' && !isRunningInExpoGo() && !!projectId;

// Keep the native notification module out of Expo Go and web execution.
export const notifications = () => import('expo-notifications');

export async function installation(user: string) {
	const key = 'push.' + user;
	const saved = await getItemAsync(key);
	if (saved) return saved;
	const id = randomUUID();
	await setItemAsync(key, id);
	return id;
}

export async function expoToken(prompt: boolean, devicePushToken?: DevicePushToken) {
	const n = await notifications();
	if (Platform.OS === 'android') {
		await n.setNotificationChannelAsync('games', { name: 'Game updates', importance: n.AndroidImportance.HIGH });
	}
	let permission = await n.getPermissionsAsync();
	if (prompt && !permission.granted && permission.canAskAgain) permission = await n.requestPermissionsAsync();
	if (!permission.granted) return null;
	return (await n.getExpoPushTokenAsync({projectId, devicePushToken})).data;
}

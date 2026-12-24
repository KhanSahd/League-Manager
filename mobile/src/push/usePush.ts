import { useEffect } from 'react';
import { Alert, AppState } from 'react-native';
import { getItemAsync } from 'expo-secure-store';
import type { DevicePushToken, NotificationResponse } from 'expo-notifications';
import type { NavigationContainerRefWithCurrent } from '@react-navigation/native';
import type { DrawerParamList } from '../../types';
import { deliveryId, refreshToken, registered, rememberDevice, resolvePush, unsubscribe } from '../api/push';
import { expoToken, notifications, supported } from './native';
import { store } from '../redux/store';

export function usePush(user: string | undefined, navigation: NavigationContainerRefWithCurrent<DrawerParamList>) {
	useEffect(() => {
		if (!supported || !user) return;
		let current = true;
		let opening: string | undefined;
		const subscriptions: { remove: () => void }[] = [];
		const active = () => current && store.getState().auth.user?.id === user;

		async function refresh(native?: DevicePushToken) {
			const device = await getItemAsync('push.' + user);
			if (!active() || !device) return;
			rememberDevice(device);
			if (!await registered(device) || !active()) return;
			const token = await expoToken(false, native);
			if (!active()) return;
			if (token) await refreshToken(device, token);
			else await unsubscribe(device);
		}

		async function start() {
			const n = await notifications();
			if (!active()) return;
			n.setNotificationHandler({ handleNotification: async () => ({
				shouldShowBanner: active(), shouldShowList: active(), shouldPlaySound: false, shouldSetBadge: false,
			}) });
			async function open(response: NotificationResponse | null) {
				if (!active() || !response || response.actionIdentifier !== n.DEFAULT_ACTION_IDENTIFIER) return;
				const id = deliveryId(response.notification.request.content.data ?? {});
				if (!id || opening === id) return;
				opening = id;
				try {
					const target = await resolvePush(id);
					if (!active() || opening !== id || !navigation.isReady()) return;
					navigation.navigate('HomeScreen', { leagueId: target.leagueId, seasonId: target.seasonId,
						pushGameId: target.gameId, pushDelivery: id });
					n.clearLastNotificationResponse();
				} catch {
					if (active() && opening === id) {
						n.clearLastNotificationResponse();
						Alert.alert('Game unavailable', 'Check your connection and league access, then refresh Home.');
					}
				} finally {
					if (opening === id) opening = undefined;
				}
			}
			subscriptions.push(n.addNotificationResponseReceivedListener(open),
				n.addPushTokenListener(token => { void refresh(token).catch(() => {}); }),
				AppState.addEventListener('change', state => {
					if (state === 'active') void refresh().catch(() => {});
				}));
			void open(n.getLastNotificationResponse());
			await refresh();
		}
		// An offline provider must not block sign-in or the schedule.
		void start().catch(() => {});
		return () => {
			current = false;
			subscriptions.forEach(subscription => subscription.remove());
		};
	}, [user, navigation]);
}

import { api } from './client';

export type PushTarget = { leagueId: string; seasonId: string; gameId: string };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function deliveryId(data: Record<string, unknown>) {
	const id = data.deliveryId;
	return typeof id === 'string' && uuid.test(id) ? id : undefined;
}

export function resolvePush(id: string) {
	if (!uuid.test(id)) throw new Error('Invalid game update');
	return api<PushTarget>('/push/deliveries/' + id);
}

export type Preference = { available: boolean; subscribed: boolean; teamId?: string | null };

function path(device: string, league?: string) {
	return '/push/devices/' + device + (league ? '/leagues/' + league : '');
}

export function preference(device: string, league: string) {
	return api<Preference>(path(device, league));
}

export function subscribe(device: string, league: string, token: string, teamId?: string) {
	return api<Preference>(path(device, league), {
		method: 'PUT', body: JSON.stringify({token, teamId}),
	});
}

export function registered(device: string) {
	return api<boolean>(path(device));
}

export function refreshToken(device: string, token: string) {
	return api<void>(path(device), { method: 'PATCH', body: JSON.stringify({token}), emptyResponse: true });
}

export function unsubscribe(device: string, league?: string) {
	return api<void>(path(device, league), { method: 'DELETE', emptyResponse: true });
}

// Start the request with the outgoing session before clearing its bearer. Never delay local logout.
let activeDevice: string | undefined;
export function rememberDevice(device?: string) { activeDevice = device; }
export function detachDevice() {
	if (activeDevice) void unsubscribe(activeDevice).catch(() => {});
	activeDevice = undefined;
}

// Keep bearer credentials out of Redux actions and the devtools history.
type Session = { token: string; onExpired: () => void };
let session: Session | undefined;

export function setSession(next?: Session) {
	session = next;
}

export class ApiError extends Error {
	constructor(public readonly status: number, message: string) {
		super(message);
	}
}

export function apiRoot() {
	const host = process.env.EXPO_PUBLIC_IP_ADDY;
	const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
	const base = configured || (__DEV__ && host ? 'http://' + host + ':8080/api' : '');
	try {
		const url = new URL(base);
		if ((url.protocol === 'https:' || (__DEV__ && url.protocol === 'http:')) &&
			url.hostname && !url.username && !url.password && !url.search && !url.hash) {
			return url.href.replace(/\/+$/, '');
		}
	} catch {
		// Never include a malformed URL in the error shown to users.
	}
	throw new Error('Configure EXPO_PUBLIC_API_URL with an HTTPS API address.');
}

export async function api<T>(path: string, options: RequestInit & { emptyResponse?: boolean } = {}): Promise<T> {
	const { emptyResponse, ...request } = options;
	const url = apiRoot() + path;
	const headers = new Headers(options.headers);
	headers.set('Content-Type', 'application/json');
	const active = session;
	const authenticated = !headers.has('Authorization') && !path.startsWith('/auth/') && !path.startsWith('/password-reset/');
	if (authenticated) {
		const token = active?.token;
		if (token) headers.set('Authorization', 'Bearer ' + token);
	}
	const response = await fetch(url, { ...request, headers });
	const text = (await response.text()).trim();
	if (authenticated && active && active !== session) throw new Error('Session changed');
	if (authenticated && active && response.status === 401) active.onExpired();
	if (!response.ok) {
		let message = 'Request failed (HTTP ' + response.status + ')';
		try {
			const data = JSON.parse(text);
			if (typeof data?.message === 'string' && data.message) message = data.message;
		} catch {
			if (response.headers.get('content-type')?.startsWith('text/plain') && text) {
				message = text.slice(0, 240);
			}
		}
		throw new ApiError(response.status, message);
	}
	if (!text && emptyResponse) return undefined as T;
	try {
		return JSON.parse(text) as T;
	} catch {
		throw new ApiError(response.status, 'Unexpected response from the server.');
	}
}

import { api, apiRoot } from './client';

export type Publication = { key: string | null; revision: number };

export function publication(league: string, season: string, change?: { expected: number; published: boolean }) {
	return api<Publication>('/leagues/' + league + '/seasons/' + season + '/publication',
		change ? { method: 'PUT', body: JSON.stringify(change) } : {});
}

export function publicLink(state: Publication) {
	if (!state.key || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(state.key)) return null;
	return apiRoot() + '/watch#' + state.key;
}

export async function verifiedLink(league: string, season: string, reviewed: Publication) {
	const fresh = await publication(league, season);
	if (fresh.revision !== reviewed.revision || fresh.key !== reviewed.key) return null;
	return publicLink(fresh);
}

import { canManageLeague } from '../permissions';
import { getMyLeagues } from './league';
import { getSeasons } from './seasons';
import { seasonGames, type Game } from './games';
import { percentage, standings, type Table } from './standings';

export type Section = 'Schedule' | 'Results' | 'Standings';
export type Options = { section: Section; team: string; week: boolean; venues: boolean };
export type Snapshot = {
	league: string; season: string; games: Game[]; table?: Table; now: number;
};

export async function loadSnapshot(leagueId: string, seasonId: string, section: Section): Promise<Snapshot | null> {
	const league = (await getMyLeagues()).find(l => l.id === leagueId);
	if (!league || !canManageLeague(league)) return null;
	const season = (await getSeasons(leagueId)).find(s => s.id === seasonId);
	if (!season) return null;
	const table = section === 'Standings' ? await standings(leagueId, seasonId) : undefined;
	const games = table ? [] : (await seasonGames(leagueId, seasonId))
		.filter(g => g.leagueId === leagueId && g.seasonId === seasonId);
	return { league: league.name, season: season.name, games, table, now: Date.now() };
}

// Free text stays on one line. Explicitly choose fields instead of sharing API objects.
function line(text: string) {
	return text.replace(/[\s\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim();
}

export function preview(data: Snapshot, options: Options) {
	const { section, team, week, venues } = options;
	const schedule = section === 'Schedule';
	const heading = section === 'Standings' ? 'Standings' : schedule ? week ? 'Next 7 days' : 'Upcoming games' : 'Final scores';
	const header = [line(data.league) + ' · ' + line(data.season), heading];
	let rows: string[];
	if (section === 'Standings') {
		rows = (data.table?.teams ?? []).map(t => {
			const record = t.wins + '–' + t.losses;
			const diff = (t.differential > 0 ? '+' : '') + t.differential;
			return t.rank === null ? '— ' + line(t.name) + ' · No games played'
				: t.rank + '. ' + line(t.name) + ' · ' + record + ' · ' + percentage(t.winPercentage) + ' · ' + diff;
		});
		header.push('W–L · Win pct · Point diff');
	} else {
		const games = data.games.filter(g => {
			if (team && team !== g.homeTeamId && team !== g.awayTeamId) return false;
			const time = Date.parse(g.startsAt);
			if (!schedule) return g.status === 'FINAL';
			return g.status !== 'FINAL' && time >= data.now && (!week || time < data.now + 7 * 86400000);
		}).sort((a,b) => (Date.parse(a.startsAt) - Date.parse(b.startsAt)) * (schedule ? 1 : -1));
		if (team && games.length) {
			const game = games[0];
			header.push(line(game.homeTeamId === team ? game.homeTeamName : game.awayTeamName));
		}
		rows = games.map(g => {
			const date = new Date(g.startsAt).toLocaleString('en-US', {
				timeZone: g.timeZone, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
				...(schedule ? { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' } : {}),
			});
			const teams = line(g.homeTeamName) + (schedule ? ' vs ' : ' ' + g.homeScore + '–' + g.awayScore + ' ') + line(g.awayTeamName);
			const cancelled = g.status === 'CANCELLED';
			const venue = schedule && venues && !cancelled ? ' · ' + line(g.venue) : '';
			return (cancelled ? 'CANCELLED · ' : '') + teams + '\n' + date + venue;
		});
	}
	if (!rows.length) return '';
	return header.join('\n') + '\n\n' + rows.join(section === 'Standings' ? '\n' : '\n\n');
}

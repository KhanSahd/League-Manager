import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Share, Text, View } from 'react-native';
import { publication, verifiedLink, type Publication } from '../api/publication';
import { ApiError } from '../api/client';
import { getMyLeagues } from '../api/league';
import { getSeasons } from '../api/seasons';
import { LeagueForm } from '../screens/leagues/LeagueForm';
import { Banner } from '../screens/teams/Directory';
import { Action, ui, usePalette } from './controls';

type Props = { leagueId: string; seasonId: string; back: () => void };
type Details = { league: string; season: string; settings: Publication };
type Task = 'publish' | 'revoke' | 'share' | 'open';

export default function PublicSeason({leagueId,seasonId,back}: Props) {
	const c = usePalette();
	const [data, setData] = useState<Details>();
	const [message, notify] = useState('');
	const [busy, wait] = useState(false);
	const [review, confirm] = useState(false);
	const [attempt, retry] = useState(0);
	const mounted = useRef(false);
	const locked = useRef(false);

	function failed(error: unknown) {
		setData(undefined);
		confirm(false);
		if (error instanceof ApiError && [403,404].includes(error.status)) {
			notify('You no longer have access to manage this season.');
		} else if (error instanceof ApiError && error.status === 409) {
			notify('Someone changed this link. Reload to review its current status.');
		} else {
			notify('Couldn’t confirm the link status. Check your connection and reload before trying again.');
		}
	}

	useEffect(() => {
		let current = true;
		mounted.current = true;
		Promise.all([publication(leagueId,seasonId),getMyLeagues(),getSeasons(leagueId)])
			.then(([settings,leagues,seasons]) => {
				const league = leagues.find(l => l.id === leagueId);
				const season = seasons.find(s => s.id === seasonId);
				if (!league || !season) throw new ApiError(404,'Unavailable');
				if (current) setData({league:league.name,season:season.name,settings});
			}).catch(e => { if (current) failed(e); });
		return () => { current = false; mounted.current = false; };
	}, [leagueId,seasonId,attempt]);

	async function run(task: Task) {
		if (!data || locked.current) return;
		locked.current = true;
		wait(true);
		notify('');
		try {
			if (task === 'publish' || task === 'revoke') {
				const settings = await publication(leagueId,seasonId,{
					expected:data.settings.revision, published:task === 'publish',
				});
				if (mounted.current) {
					setData({...data,settings});
					confirm(false);
				}
				return;
			}
			const link = await verifiedLink(leagueId,seasonId,data.settings);
			if (!mounted.current) return;
			if (!link) throw new ApiError(409,'Changed');
			try {
				if (task === 'open') await Linking.openURL(link);
				else await Share.share({message:link});
			} catch {
				notify(task === 'open' ? 'Couldn’t open the browser.' : 'Couldn’t open the share sheet.');
			}
		} catch (e) {
			if (mounted.current) failed(e);
		} finally {
			locked.current = false;
			if (mounted.current) wait(false);
		}
	}

	const live = !!data?.settings.key;
	const body = [ui.body,{color:c.text}];
	const meta = [ui.meta,{color:c.muted}];
	return <LeagueForm title="Public season link" back={review ? () => confirm(false) : back} busy={busy}>
		{message && <Text accessibilityRole="alert" style={[ui.body,{color:c.error}]}>{message}</Text>}
		{!data ? message ? <Action title="Reload status" onPress={() => { notify(''); retry(n => n+1); }} />
			: <ActivityIndicator accessibilityLabel="Checking link status" color={c.action} /> : <>
			<Banner title={data.season} label={live ? 'Published' : 'Private'}>
				<Text style={[ui.body,{color:'#E2E9F2'}]}>{data.league}</Text>
			</Banner>
			{review && live ? <>
				<Text style={[ui.heading,{color:c.text}]}>Revoke this link?</Text>
				<Text style={body}>Everyone using it will lose access on their next refresh. Copies already saved will remain. Publishing again creates a new link.</Text>
			</> : <>
				<View style={{backgroundColor:c.surface, padding:18, borderRadius:16, gap:10}}>
					<Text style={[ui.heading,{color:c.text}]}>Anyone with the link</Text>
					<Text style={body}>No account needed. The full season includes team and group names, game times, venues, cancellations, final scores and standings.</Text>
					<Text style={meta}>Changes appear automatically. Player records, payment details and private notes stay hidden.</Text>
				</View>
				<Text style={meta}>Text sharing filters do not apply. Anyone can forward the link.</Text>
				{review && <Text style={body}>Publish this season with all venues visible? You choose where to share the link afterward.</Text>}
			</>}
			{review ? <>
				<Action title={busy ? 'Saving…' : live ? 'Confirm revocation' : 'Publish with venues'} disabled={busy}
					onPress={() => run(live ? 'revoke' : 'publish')} />
				<Action title="Cancel" subtle disabled={busy} onPress={() => confirm(false)} />
			</> : live ? <>
				<Action title="Share link" disabled={busy} onPress={() => run('share')} />
				<Action title="Open in browser" subtle disabled={busy} onPress={() => run('open')} />
				<Action title="Revoke link" subtle disabled={busy} onPress={() => confirm(true)} />
			</> : <Action title="Review publication" onPress={() => confirm(true)} />}
		</>}
	</LeagueForm>;
}

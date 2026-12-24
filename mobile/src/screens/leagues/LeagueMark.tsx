import { Text, View } from 'react-native';
import type { League } from '../../../types';

export function LeagueMark({ league, small }: { league: League; small?: boolean }) {
	const size = small ? 36 : 48;
	const initials = league.name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase();
	return (
		<View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
			style={{ height: size, width: size, alignItems: 'center', justifyContent: 'center', borderRadius: 11,
				backgroundColor: '#1C304B', borderWidth: 1, borderColor: '#405777', overflow: 'hidden' }}>
			<Text maxFontSizeMultiplier={1.15} style={{ color: '#FFFFFF', fontSize: small ? 15 : 19, fontWeight: '900', fontStyle: 'italic' }}>
				{initials}
			</Text>
			<View style={{ position: 'absolute', height: 3, width: size / 2, backgroundColor: '#FF956E', bottom: 0 }} />
		</View>
	);
}

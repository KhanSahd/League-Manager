import { Text, View } from 'react-native';
import { Ball } from '../schedule/Matchups';
import { ui, usePalette } from '../schedule/controls';

export function Brand() {
	const c = usePalette();
	return (
		<View accessible accessibilityLabel="LockTalk" style={[ui.row, { gap: 6 }]}>
			<Ball size={26} color={c.action} />
			<Text style={{ color: c.text, fontWeight: '900', fontStyle: 'italic', fontSize: 20, letterSpacing: -0.8 }}>
				LOCKTALK
			</Text>
		</View>
	);
}

import { ActivityIndicator, Text, View } from 'react-native';
import { usePalette } from '../schedule/controls';

export function LoadingScreen() {
	const c = usePalette();
	return (
		<View
			style={{
				flex: 1,
				backgroundColor: c.canvas,
				alignItems: 'center',
				justifyContent: 'center',
				padding: 24,
			}}
		>
			<View
				style={{
					width: 88,
					height: 88,
					borderRadius: 24,
					backgroundColor: c.surface,
					alignItems: 'center',
					justifyContent: 'center',
					marginBottom: 24,
					shadowColor: '#000',
					shadowOpacity: 0.12,
					shadowRadius: 12,
					shadowOffset: { width: 0, height: 6 },
					elevation: 4,
				}}
			>
				<ActivityIndicator size="large" color={c.action} />
			</View>

			<Text
				style={{
					color: c.text,
					fontSize: 22,
					fontWeight: '700',
					marginBottom: 8,
				}}
			>
				LockTalk
			</Text>

			<Text
				style={{
					color: c.muted,
					fontSize: 15,
					textAlign: 'center',
				}}
			>
				Getting everything ready...
			</Text>
		</View>
	);
}

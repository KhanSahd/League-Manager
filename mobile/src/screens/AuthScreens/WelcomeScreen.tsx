import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import type { StackScreenProps } from '@react-navigation/stack';
import type { AuthStackParamList } from '../../../types';
import { Action, ui, usePalette } from '../../schedule/controls';
import { Brand } from '../../ui/Brand';

function Court({ compact }: { compact: boolean }) {
	return (
		<View accessible={false} style={{ aspectRatio: compact ? 1.95 : 1.32, width: '100%', borderRadius: 18, overflow: 'hidden' }}>
			<Svg width="100%" height="100%" viewBox="0 0 360 273" preserveAspectRatio="xMidYMid slice">
				<Rect width="360" height="273" fill="#151F2F" />
				<G rotation={-18} origin="180,136">
					<Rect x={196} y={-58} width={116} height={186} fill="#29405D" />
					<G stroke="#68809C" strokeWidth={2} fill="none">
						<Path d="M196 -58V128H312V-58 M85 -58V54 A169 169 0 0 0 423 54V-58" />
						<Circle cx={254} cy={128} r={45} />
						<Path d="M-60 255H420 M52 255a45 45 0 0 1 90 0" />
					</G>
					<Path d="M228 38h52M254 38v8" stroke="#DFEAF6" strokeWidth={4} />
					<Circle cx={254} cy={56} r={10} stroke="#FF956E" strokeWidth={4} fill="none" />
				</G>
				<Circle cx={119} cy={152} r={81} fill="#080F1D" opacity={0.55} />
				<G rotation={-28} origin="109,135">
					<Circle cx={109} cy={135} r={81} fill="#FF8250" />
					<Path d="M109 54a81 81 0 0 1 0 162C179 186 173 93 109 54" fill="#EA5825" />
					<Path d="M109 54V216M28 135H190M62 69C102 102 102 168 62 201M156 69C116 102 116 168 156 201"
						stroke="#151F2F" strokeWidth={5} fill="none" />
				</G>
			</Svg>
		</View>
	);
}

export default function WelcomeScreen({ navigation }: StackScreenProps<AuthStackParamList, 'Welcome'>) {
	const c = usePalette();
	const { width, height } = useWindowDimensions();
	const compact = height < 730;
	return (
		<SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
			<StatusBar style="auto" />
			<ScrollView contentContainerStyle={[ui.page, { flexGrow: 1, maxWidth: 480, padding: compact ? 16 : 24, gap: compact ? 16 : 28 }]}>
				<Brand />
				<View style={{ flexGrow: 1, justifyContent: 'center', gap: compact ? 16 : 24 }}>
					<Court compact={compact} />
					<View style={{ gap: 12 }}>
						<Text accessibilityRole="header" style={{ color: c.text, fontSize: width < 370 || compact ? 36 : 44,
							fontWeight: '900', letterSpacing: -1.6 }}>Your league,{'\n'}in one place.</Text>
						<Text style={[ui.body, { color: c.muted, lineHeight: 24 }]}>
							Follow your teams, check tip-off times and find the right court.
						</Text>
					</View>
				</View>
				<View style={{ gap: 12 }}>
					<Action title="Sign in" onPress={() => navigation.navigate('Login')} />
					<Action title="Create account" subtle onPress={() => navigation.navigate('Register')} />
				</View>
			</ScrollView>
		</SafeAreaView>
	);
}

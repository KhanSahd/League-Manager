import { useEffect } from 'react';
import { type ImageStyle } from 'react-native';
import Animated, {
	cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming,
} from 'react-native-reanimated';

export function AnimatedLogo({ duration, style }: { duration: number; style?: ImageStyle }) {
	const progress = useSharedValue(0);
	const reducedMotion = useReducedMotion();

	useEffect(() => {
		if (reducedMotion) return;
		progress.value = -1;
		progress.value = withRepeat(withTiming(1, { duration }), -1, true);
		return () => cancelAnimation(progress);
	}, [duration, progress, reducedMotion]);

	const animation = useAnimatedStyle(() => ({
		opacity: 0.95 + progress.value * 0.05,
		transform: [
			{ scale: 1 + progress.value * 0.02 },
			{ rotate: 6 * progress.value + 'deg' },
			{ translateY: 8 * progress.value },
		],
	}));

	return (
		<Animated.Image
			source={require('../../assets/transparentLogo.png')}
			accessible={false}
			resizeMode="contain"
			style={[{ width: '100%', height: '100%' }, style, !reducedMotion && animation]}
		/>
	);
}

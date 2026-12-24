import { Pressable, Text, View } from 'react-native';
import { Moon, Smartphone, Sun } from 'lucide-react-native';
import { useAppDispatch, useAppSelector } from '../../redux/hooks';
import { selectAppearance } from '../../redux/slices/darkModeSlice';
import { ui, usePalette } from '../../schedule/controls';

const options = [
	{ id: 'system', title: 'System', Icon: Smartphone },
	{ id: 'light', title: 'Light', Icon: Sun },
	{ id: 'dark', title: 'Dark', Icon: Moon },
] as const;

export default function AppearancePicker() {
	const c = usePalette();
	const dispatch = useAppDispatch();
	const { preference, saving, failed } = useAppSelector(s => s.darkMode);
	return (
		<View style={{ gap: 10 }}>
			<Text accessibilityRole="header" style={[ui.kicker, { color: c.muted, marginLeft: 8 }]}>APPEARANCE</Text>
			<View accessibilityRole="radiogroup" accessibilityLabel="Appearance"
				style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, borderRadius: 16, backgroundColor: c.surface, padding: 4 }}>
				{options.map(({ id, title, Icon }) => {
					const chosen = id === preference;
					const color = chosen ? c.label : c.muted;
					return (
						<Pressable key={id} accessibilityRole="radio" accessibilityLabel={title} accessibilityState={{ checked: chosen }}
							disabled={saving} onPress={() => dispatch(selectAppearance(id))}
							style={{ flexGrow: 1, flexBasis: 70, minHeight: 56, paddingVertical: 8, gap: 4, alignItems: 'center',
								justifyContent: 'center', borderRadius: 12, backgroundColor: chosen ? c.action : c.surface }}>
							<Icon size={18} color={color} />
							<Text style={[ui.meta, { fontWeight: '700', color, textAlign: 'center' }]}>{title}</Text>
						</Pressable>
					);
				})}
			</View>
			{failed && <Text accessibilityRole="alert" style={[ui.meta, { color: c.error }]}>
				Couldn’t save your preference. Tap your choice to retry.
			</Text>}
		</View>
	);
}

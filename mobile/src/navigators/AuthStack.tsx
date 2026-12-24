import { createStackNavigator } from '@react-navigation/stack';
import type { AuthStackParamList } from '../../types';
import { usePalette } from '../schedule/controls';
import Login from '../screens/AuthScreens/Login';
import Register from '../screens/AuthScreens/Register';
import ForgotPassword from '../screens/AuthScreens/ForgotPassword';
import WelcomeScreen from '../screens/AuthScreens/WelcomeScreen';

const Stack = createStackNavigator<AuthStackParamList>();

export default function AuthStack() {
	const c = usePalette();
	return (
		<Stack.Navigator screenOptions={{ headerShown: false, cardStyle: { backgroundColor: c.canvas } }}>
			<Stack.Screen name="Welcome" component={WelcomeScreen} />
			<Stack.Screen name="Login" component={Login} />
			<Stack.Screen name="Register" component={Register} />
			<Stack.Screen name="Forgot-Password" component={ForgotPassword} />
		</Stack.Navigator>
	);
}

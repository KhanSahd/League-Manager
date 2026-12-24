import { detachDevice } from "../../api/push";
import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import * as SecureStore from 'expo-secure-store';
import type { AuthState, User } from '../../../types';
import type { AppDispatch, RootState } from '../store';
import { api, ApiError, setSession } from '../../api/client';

const initialState: AuthState = { user: null, loading: false, ready: false, error: null };
const authSlice = createSlice({
	name: 'auth',
	initialState,
	reducers: {
		checking: (state) => { state.loading = true; state.error = null; },
		signedIn: (_, action: PayloadAction<User>) => ({
			...initialState, user: action.payload, ready: true,
		}),
		signedOut: (_, action: PayloadAction<'pending' | 'failed' | undefined>) => ({
			...initialState,
			ready: true,
			loading: action.payload === 'pending',
			signOutFailed: action.payload === 'failed',
			error: action.payload === 'failed' ? 'Could not remove your saved session. Please retry sign out.' : null,
		}),
		retryRequired: (_, action: PayloadAction<string>) => ({
			...initialState, error: action.payload, ready: true,
		}),
	},
});

export const { signedIn, signedOut, retryRequired } = authSlice.actions;
export default authSlice.reducer;

export const logout = () => async (dispatch: AppDispatch) => {
	detachDevice();
	setSession();
	dispatch(signedOut('pending'));
	try {
		await SecureStore.deleteItemAsync('token');
		dispatch(signedOut());
	} catch {
		dispatch(signedOut('failed'));
	}
};

// Verify before persisting a new credential or showing any account data.
async function verify(token: string, dispatch: AppDispatch, persist: boolean) {
	if (!token) throw new Error('Missing session. Please sign in again.');
	const user = await api<User>('/me', { headers: { Authorization: 'Bearer ' + token } });
	if (!user?.id) throw new Error('Unable to verify this account.');
	if (persist) await SecureStore.setItemAsync('token', token);
	setSession({ token, onExpired: () => { void dispatch(logout()); } });
	dispatch(signedIn(user));
}

let verifying = false;
export const completeLogin = (token: string) => async (dispatch: AppDispatch, getState: () => RootState) => {
	const auth = getState().auth;
	if (verifying || auth.user || auth.loading || auth.signOutFailed) return;
	verifying = true;
	try {
		await verify(token, dispatch, true);
	} finally {
		verifying = false;
	}
};

export const bootstrapAuth = () => async (dispatch: AppDispatch, getState: () => RootState) => {
	if (getState().auth.loading || getState().auth.user) return;
	dispatch(authSlice.actions.checking());
	try {
		const token = await SecureStore.getItemAsync('token');
		if (!token) return dispatch(signedOut());
		await verify(token, dispatch, false);
	} catch (error) {
		if (error instanceof ApiError && error.status === 401) return dispatch(logout());
		dispatch(retryRequired('We couldn’t verify your session. Check your connection and try again.'));
	}
};

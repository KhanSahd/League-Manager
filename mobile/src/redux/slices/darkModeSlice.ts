import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { getItemAsync, setItemAsync } from 'expo-secure-store';
import type { AppDispatch, RootState } from '../store';

export type Preference = 'system' | 'light' | 'dark';
const key = 'locktalk.appearance';
const appearance = createSlice({
	name: 'darkMode',
	initialState: { preference: 'system' as Preference, ready: false, saving: false, failed: false },
	reducers: {
		restored(state, { payload }: PayloadAction<string | null>) {
			if (state.ready) return;
			state.preference = payload === 'light' || payload === 'dark' ? payload : 'system';
			state.ready = true;
		},
		change(state, { payload }: PayloadAction<Preference>) {
			state.preference = payload;
			state.ready = true;
			state.saving = true;
			state.failed = false;
		},
		saved(state, { payload }: PayloadAction<boolean>) {
			state.saving = false;
			state.failed = !payload;
		},
	},
});

export const restoreAppearance = () => async (dispatch: AppDispatch) => {
	const value = await getItemAsync(key).catch(() => null);
	dispatch(appearance.actions.restored(value));
};

export const selectAppearance = (preference: Preference) => async (dispatch: AppDispatch, getState: () => RootState) => {
	if (getState().darkMode.saving) return;
	dispatch(appearance.actions.change(preference));
	try {
		await setItemAsync(key, preference);
		dispatch(appearance.actions.saved(true));
	} catch {
		dispatch(appearance.actions.saved(false));
	}
};

export default appearance.reducer;

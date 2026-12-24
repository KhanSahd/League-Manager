import { createSlice, createAsyncThunk, isAnyOf } from '@reduxjs/toolkit';
import { createLeague, deleteLeague, getMyLeagues, updateLeague } from '../../api/league';
import { League, LeagueState, Sport, UpdateLeagueRequest } from '../../../types';
import { RootState } from '../store';

export const fetchMyLeagues = createAsyncThunk<League[], void, { rejectValue: string }>(
	'leagues/fetchMyLeagues',
	async (_, thunkAPI) => {
		try {
			const data = await getMyLeagues();
			return data;
		} catch (error: any) {
			return thunkAPI.rejectWithValue(error.message ?? 'Failed to fetch leagues');
		}
	},
);

export const updateLeagueInfo = createAsyncThunk<
	League,
	UpdateLeagueRequest,
	{ rejectValue: string }
>('leagues/updateLeagueInfo', async (leagueData, thunkAPI) => {
	if (leagueData.id) {
		const data = await updateLeague(leagueData.id, leagueData.name, leagueData.sport);
		return data;
	}
	return thunkAPI.rejectWithValue('League not found');
});

export const createNewLeague = createAsyncThunk<
	League,
	{ name: string; sport: Sport },
	{ state: RootState; rejectValue: string }
>('leagues/createLeague', async (leagueData, thunkAPI) => {
	try {
		const data = await createLeague(leagueData.name, leagueData.sport);
		return data;
	} catch (error: any) {
		return thunkAPI.rejectWithValue(error.message ?? 'Failed to create league');
	}
});

export const doDeleteLeague = createAsyncThunk<
	League,
	string,
	{ state: RootState; rejectValue: string }
>('leagues/deleteLeague', async (leagueId, thunkAPI) => {
	try {
		const data = await deleteLeague(leagueId);
		return data;
	} catch (error: any) {
		return thunkAPI.rejectWithValue(error.message ?? 'Failed to delete league');
	}
});

const initialState: LeagueState = {
	leagues: null,
	loading: false,
	error: null,
};

const leaguesSlice = createSlice({
	name: 'leagues',
	initialState,
	reducers: {},
	extraReducers(builder) {
		builder
			.addCase(fetchMyLeagues.pending, (state, action) => {
				state.refreshId = action.meta.requestId;
				state.loading = true;
				state.error = null;
			})
			.addCase(fetchMyLeagues.fulfilled, (state, action) => {
				if (state.refreshId !== action.meta.requestId) return;
				state.refreshId = undefined;
				state.loading = false;
				state.leagues = action.payload;
			})
			.addCase(fetchMyLeagues.rejected, (state, action) => {
				if (state.refreshId !== action.meta.requestId) return;
				state.refreshId = undefined;
				state.loading = false;
				state.error = 'Couldn’t refresh your leagues. Check your connection and try again.';
			})
			// A refresh started before a write may still contain the old membership list.
			.addCase(updateLeagueInfo.fulfilled, (state, { payload }) => {
				state.leagues = state.leagues?.map(item => item.id === payload.id ? payload : item) ?? null;
			})
			.addCase(createNewLeague.fulfilled, (state, { payload }) => {
				state.leagues = [...(state.leagues ?? []).filter(item => item.id !== payload.id), payload];
			})
			.addCase(doDeleteLeague.fulfilled, (state, { payload }) => {
				state.leagues = state.leagues?.filter(item => item.id !== payload.id) ?? null;
			})
			.addMatcher(isAnyOf(createNewLeague.fulfilled, updateLeagueInfo.fulfilled, doDeleteLeague.fulfilled), state => {
				state.refreshId = undefined;
				state.loading = false;
				state.error = null;
			});
	},
});

export default leaguesSlice.reducer;

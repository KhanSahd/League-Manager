import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { Player, PlayerState } from '../../../types';
import { RootState } from '../store';
import { addPlayer, getPlayers, removePlayer } from '../../api/teams';

export const fetchPlayersForTeam = createAsyncThunk<
	Player[] | null,
	{ teamId: string },
	{ state: RootState; rejectValue: string }
>('teams/fetchPlayersForTeam', async ({ teamId }, thunkAPI) => {
	try {
		if (teamId) {
			const data = await getPlayers(teamId);
			return data;
		}
		return null;
	} catch (error: any) {
		return thunkAPI.rejectWithValue(error.message || 'Failed to fetch players');
	}
});

export const addPlayerToTeam = createAsyncThunk<
	Player,
	{ teamId: string; firstName: string; lastName: string; jerseyNumber?: number; position?: string },
	{ state: RootState; rejectValue: string }
>('teams/addPlayerToTeam', async ({ teamId, firstName, lastName, jerseyNumber, position }, thunkAPI) => {
	try {
		if (teamId && firstName && lastName) {
			const data = await addPlayer(teamId, firstName, lastName, jerseyNumber, position);
			return data;
		}
		throw new Error('Invalid player data');
	} catch (error: any) {
		return thunkAPI.rejectWithValue(error.message || 'Failed to add player');
	}
});

export const removePlayerFromTeam = createAsyncThunk<
	void,
	{ teamId: string; playerId: string },
	{ state: RootState; rejectValue: string }
>('teams/removePlayerFromTeam', async ({ teamId, playerId }, thunkAPI) => {
	try {
		if (teamId && playerId) {
			await removePlayer(teamId, playerId);
			return;
		}
		throw new Error('Invalid player data');
	} catch (error: any) {
		return thunkAPI.rejectWithValue(error.message || 'Failed to remove player');
	}
});

const initialState: PlayerState = {
	players: null,
	loading: false,
	error: null,
};

const playersSlice = createSlice({
	name: 'players',
	initialState,
	reducers: {
		clearPlayers: (state) => {
			state.requestId = undefined;
			state.teamId = undefined;
			state.loading = false;
			state.players = null;
		},
	},
	extraReducers: (builder) => {
		builder
			.addCase(fetchPlayersForTeam.pending, (state, action) => {
				if (state.teamId !== action.meta.arg.teamId) Object.assign(state, initialState);
				state.teamId = action.meta.arg.teamId;
				state.requestId = action.meta.requestId;
				state.loading = true;
				state.error = null;
			})
			.addCase(fetchPlayersForTeam.fulfilled, (state, action) => {
				if (state.requestId !== action.meta.requestId) return;
				state.requestId = undefined;
				state.loading = false;
				state.players = action.payload;
			})
			.addCase(fetchPlayersForTeam.rejected, (state, action) => {
				if (state.requestId !== action.meta.requestId) return;
				state.requestId = undefined;
				state.loading = false;
				state.players = null;
				state.error = 'Couldn’t load players. Please try again.';
			})
			.addCase(addPlayerToTeam.fulfilled, (state, action) => {
				if (state.teamId !== action.meta.arg.teamId) return;
				state.requestId = undefined;
				state.loading = false;
				if (state.players) {
					state.players.push(action.payload);
				}
			})
			.addCase(removePlayerFromTeam.fulfilled, (state, action) => {
				if (state.teamId !== action.meta.arg.teamId) return;
				state.requestId = undefined;
				state.loading = false;
				if (state.players) {
					state.players = state.players.filter((p) => p.playerId !== action.meta.arg.playerId);
				}
			});
	},
});

export const { clearPlayers } = playersSlice.actions;
export default playersSlice.reducer;

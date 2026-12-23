import { combineReducers, configureStore, isPending, isFulfilled, isRejected, Middleware, UnknownAction } from '@reduxjs/toolkit';
import darkModeReducer from './slices/darkModeSlice';
import authReducer, { signedIn, signedOut, retryRequired } from './slices/AuthSlice';
import leaguesReducer from './slices/leaguesSlice';
import teamsReducer from './slices/TeamsSlice';
import playersReducer from './slices/PlayersSlice';
import seasonsReducer from './slices/SeasonsSlice';
import sportsReducer from './slices/SportsSlice';

const reduce = combineReducers({
	darkMode: darkModeReducer,
	auth: authReducer,
	leagues: leaguesReducer,
	teams: teamsReducer,
	players: playersReducer,
	seasons: seasonsReducer,
	sports: sportsReducer,
});

type State = ReturnType<typeof reduce>;
function changesSession(action: unknown) {
	return signedOut.match(action) || signedIn.match(action) || retryRequired.match(action);
}

function reducer(state: State | undefined, action: UnknownAction) {
	if (state && changesSession(action)) {
		return reduce({ darkMode: state.darkMode }, action);
	}
	return reduce(state, action);
}

// Ignore completions of private thunks started under a different account.
const sessionGuard: Middleware = () => {
	const pending = new Set<string>();
	return next => action => {
		if (changesSession(action)) pending.clear();
		if (isPending(action)) pending.add(action.meta.requestId);
		if ((isFulfilled(action) || isRejected(action)) && !pending.delete(action.meta.requestId)) {
			return action;
		}
		return next(action);
	};
};

export const store = configureStore({
	reducer,
	middleware: defaults => defaults().concat(sessionGuard),
});

// Infer the `RootState` type from the store itself
export type RootState = ReturnType<typeof store.getState>;

// Infer the `AppDispatch` type as well while you are here
export type AppDispatch = typeof store.dispatch;

import { createSlice  } from "@reduxjs/toolkit";
import type { PayloadAction } from "@reduxjs/toolkit";

interface HistoryBet {
    id: number;
    amount: number;
    result: string;
    createdAt: string;
}

interface HistoryBetsState {
    historyBets: HistoryBet[];
}

const initialState: HistoryBetsState = {
    historyBets: []
};

const historyBetsSlice = createSlice({
    name: "historyBets",
    initialState,
    reducers: {
        setHistoryBets: (
            state,
            action: PayloadAction<HistoryBet[]>
        ) => {
            state.historyBets = action.payload.slice(0, 10);
        },

        addNewHistoryBets: (
            state,
            action: PayloadAction<HistoryBet>
        ) => {
            state.historyBets.unshift(action.payload);

            if (state.historyBets.length > 10) {
                state.historyBets.pop();
            }
        }
    }
});

export const { setHistoryBets, addNewHistoryBets } =
    historyBetsSlice.actions;

export default historyBetsSlice.reducer;


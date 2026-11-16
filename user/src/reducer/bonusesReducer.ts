import { createSlice } from "@reduxjs/toolkit"
type ItemCategory = "notification" | "bonus";

interface FeedItem {
  id: string | number;
  category: ItemCategory;
  type?: string; // For notifications: recharge-success, etc.
  icon?: any;    // For bonuses
  title: string;
  message?: string;
  reward?: string;
  progress?: number;
  isClaimed?: boolean;
  timestamp: string; // ISO format: "2026-02-10T14:30:00"
}
const initialState = {
    bonuses: []
};

const BonusSlice = createSlice({
    name: "BonusSlice",
    initialState,
    reducers: {
        setReuxBonuses: (state, action)=> {
            state.bonuses = action.payload
        },
        clearReduxBonuses: (state, action)=> {
            console.log(action)
            state.bonuses = []
        },
        removeReduxBonus: (state, action)=> {
             const filteredBonuses = state.bonuses.filter((bonus: FeedItem ) => bonus.id != action.payload);
             state.bonuses = filteredBonuses
        }
    }

})
export const {setReuxBonuses, clearReduxBonuses, removeReduxBonus} = BonusSlice.actions;
export default BonusSlice.reducer;

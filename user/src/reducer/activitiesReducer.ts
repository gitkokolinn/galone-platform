import { createSlice } from "@reduxjs/toolkit";

interface Activity {
  id: string;
  type: "bet" | "recharge" | "withdraw";
  username: string;
  amount: number;
  timestamp: number;
}
const initialState   = {
    activities: []
};
const activitiesSlice = createSlice({
    name: "activities",
    initialState, 
    reducers: {
        setReduxActivites: (state, action)=> {
            state.activities = action.payload
        },
        clearReduxActivities : (state, action)=> {
            console.log(action)
            state.activities = []
        },
        removeReduxActivities: (state, action)=> {
            const newActitivites = state.activities.filter( (activity : Activity)  => activity.id != action.payload);
            state.activities = newActitivites
        }
    }
});

export default activitiesSlice.reducer;
export const {setReduxActivites, clearReduxActivities, removeReduxActivities} = activitiesSlice.actions;

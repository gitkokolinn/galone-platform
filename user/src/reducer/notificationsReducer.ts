import { createSlice } from "@reduxjs/toolkit"

const initialState = {
    notifications: []
}
const NotificationSlice = createSlice({
    name: "NotificationSlice",
    initialState,
    reducers: {
        setNotifications : (state, action)=> {
            state.notifications = action.payload
        },
        

    }
});
export const { setNotifications } = NotificationSlice.actions;
export default NotificationSlice.reducer;


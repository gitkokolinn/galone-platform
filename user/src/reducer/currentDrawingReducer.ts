import { createSlice } from "@reduxjs/toolkit"

const initialState = {
    currentDrawing: {
        id: "",
        resultOne: "",
         resultTwo: "",
         resultThree: "",
         resultTime: "",
         operation: "",
         created_at: "",
         status: ""
    }
}
const CurrentDrawingSlice = createSlice({
    name: "currentDrawing",
    initialState, 
    reducers: {
        openCurrentDrawing :( state, action)=> {
            state.currentDrawing = action.payload
        },
        endCurrentDrawing: (state, action)=> {
            console.log(action)
            state.currentDrawing.id = "",
            state.currentDrawing.resultOne = "",
            state.currentDrawing.resultTwo = "",
            state.currentDrawing.resultThree = "",
            state.currentDrawing.resultTime = "",
            state.currentDrawing.operation = "break",
            state.currentDrawing.created_at = "",
            state.currentDrawing.status = "closed"
        },


        

    }
});

export const { openCurrentDrawing, endCurrentDrawing} = CurrentDrawingSlice.actions;
export default CurrentDrawingSlice.reducer;


import { createSlice } from '@reduxjs/toolkit'

const socketSlice = createSlice({
  name: 'socket',
  initialState: {
    status: 'disconnected', // 'connecting' | 'connected' | 'reconnecting' | 'disconnected'
    lastMessageAt: null,
  },
  reducers: {
    socketStatusChanged(state, action) {
      state.status = action.payload
    },
    socketMessageReceived(state) {
      state.lastMessageAt = Date.now()
    },
  },
})

export const { socketStatusChanged, socketMessageReceived } = socketSlice.actions
export default socketSlice.reducer

export const selectSocketStatus = (state) => state.socket.status
export const selectIsLive = (state) => state.socket.status === 'connected'


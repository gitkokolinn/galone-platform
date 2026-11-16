import { createSlice, nanoid } from '@reduxjs/toolkit'

// Lightweight app-wide toasts. Lives in redux (not React context) so the
// socket middleware can raise a toast the moment a live event arrives.
const toastSlice = createSlice({
  name: 'toast',
  initialState: { items: [] }, // { id, kind: 'success'|'error'|'info'|'alert', title, body, to }
  reducers: {
    toastPushed: {
      reducer(state, action) {
        state.items.push(action.payload)
        if (state.items.length > 5) state.items.shift()
      },
      prepare({ kind = 'info', title, body = '', to = null }) {
        return { payload: { id: nanoid(), kind, title, body, to } }
      },
    },
    toastDismissed(state, action) {
      state.items = state.items.filter(t => t.id !== action.payload)
    },
  },
})

export const { toastPushed, toastDismissed } = toastSlice.actions
export default toastSlice.reducer
export const selectToasts = (state) => state.toast.items


import { configureStore } from '@reduxjs/toolkit'
import { adminApi } from '../services/adminApi'
import { registerTokenGetter, registerUnauthorizedHandler } from '../services/axiosClient'
import authReducer, { selectToken, loggedOut } from '../features/auth/authSlice'
import socketReducer from '../features/socket/socketSlice'
import toastReducer from '../features/toast/toastSlice'
import { createSocketMiddleware } from './socketMiddleware'

export const store = configureStore({
  reducer: {
    [adminApi.reducerPath]: adminApi.reducer,
    auth: authReducer,
    socket: socketReducer,
    toast: toastReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(adminApi.middleware, createSocketMiddleware()),
})

// hand axios a way to read the token and to react to a 401 without importing
// the store directly (that would be a circular import)
registerTokenGetter(() => selectToken(store.getState()))
registerUnauthorizedHandler(() => store.dispatch(loggedOut()))


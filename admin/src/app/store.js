import { configureStore } from '@reduxjs/toolkit'
import {setupListeners} from '@reduxjs/toolkit/query'
import { adminApi } from '../services/adminApi'
import { registerTokenGetter, registerUnauthorizedHandler, registerSessionTokenHandler } from '../services/axiosClient'
import authReducer, { selectToken, loggedOut, credentialsSet } from '../features/auth/authSlice'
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
setupListeners(store.dispatch)

// hand axios a way to read the token and to react to a 401 without importing
// the store directly (that would be a circular import)
registerTokenGetter(() => selectToken(store.getState()))
registerSessionTokenHandler(token => store.dispatch(credentialsSet({token,admin:store.getState().auth.admin})))
registerUnauthorizedHandler(() => store.dispatch(loggedOut()))


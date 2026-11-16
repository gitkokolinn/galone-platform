import { createSlice } from '@reduxjs/toolkit'

const STORAGE_KEY = 'golone_admin_auth'

function loadPersisted() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function persist(state) {
  try {
    if (state.token) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: state.token, admin: state.admin }))
    } else {
      localStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    // storage unavailable — fail silently, session just won't survive a refresh
  }
}

const persisted = loadPersisted()

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    token: persisted?.token || null,
    admin: persisted?.admin || null, // { admin_id, name, email, role }
  },
  reducers: {
    credentialsSet(state, action) {
      state.token = action.payload.token
      state.admin = action.payload.admin
      persist(state)
    },
    loggedOut(state) {
      state.token = null
      state.admin = null
      persist(state)
    },
  },
})

export const { credentialsSet, loggedOut } = authSlice.actions
export default authSlice.reducer

export const selectToken = (state) => state.auth.token
export const selectCurrentAdmin = (state) => state.auth.admin
export const selectIsAuthenticated = (state) => Boolean(state.auth.token)


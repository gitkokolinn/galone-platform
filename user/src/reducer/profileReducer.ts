// import { createSlice } from "@reduxjs/toolkit";
// import type { PayloadAction } from "@reduxjs/toolkit";
// import type { ProfileData } from "../pages/profile";

// interface ProfileState {
//     profile: ProfileData | null;
// }

// const initialState: ProfileState = {
//     profile: null
// };

// const profileSlice = createSlice({
//     name: "profile",
//     initialState,
//     reducers: {
//         setProfile: (
//             state,
//             action: PayloadAction<ProfileData>
//         ) => {
//             state.profile = action.payload;
//         },

//         // Logout → clear profile
//         logout: (state) => {
//             state.profile = null;
//         },

//         changeProfileDetails: (
//             state,
//             action: PayloadAction<Partial<ProfileData>>
//         ) => {
//             if (state.profile) {
//                 state.profile = {
//                     ...state.profile,
//                     ...action.payload
//                 };
//             }
//         }
//     }
// });

// export const {
//     setProfile,
//     logout,
//     changeProfileDetails
// } = profileSlice.actions;

// export default profileSlice.reducer;


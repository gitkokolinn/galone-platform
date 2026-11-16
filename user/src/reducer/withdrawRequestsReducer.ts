import { createSlice } from "@reduxjs/toolkit";
import type { PayloadAction } from "@reduxjs/toolkit";

export type WithdrawStatus = "pending" | "approved" | "rejected";

export interface WithdrawFormData {
  accountHolderName: string;
  phoneNumber: string;
  amount: string;
}

export interface WithdrawItem extends WithdrawFormData {
  id: string;
  status: WithdrawStatus;
  createdAt: string;
}

interface WithdrawState {
  withdrawList: WithdrawItem[];
}

const initialState: WithdrawState = {
  withdrawList: []
};

const withdrawSlice = createSlice({
  name: "withdraw",
  initialState,
  reducers: {
    // User submits withdraw
    addWithdraw: (
      state,
      action: PayloadAction<WithdrawFormData>
    ) => {
      const newWithdraw: WithdrawItem = {
        ...action.payload,
        id: crypto.randomUUID(),
        status: "pending",
        createdAt: new Date().toISOString()
      };

      state.withdrawList.unshift(newWithdraw);

      // Optional: limit to 10 items
      if (state.withdrawList.length > 10) {
        state.withdrawList.pop();
      }
    },

    // Admin updates status
    updateWithdrawStatus: (
      state,
      action: PayloadAction<{
        id: string;
        status: WithdrawStatus;
      }>
    ) => {
      const withdraw = state.withdrawList.find(
        item => item.id === action.payload.id
      );

      if (withdraw) {
        withdraw.status = action.payload.status;
      }
    },

    clearWithdrawList: (state) => {
      state.withdrawList = [];
    }
  }
});

export const {
  addWithdraw,
  updateWithdrawStatus,
  clearWithdrawList
} = withdrawSlice.actions;

export default withdrawSlice.reducer;


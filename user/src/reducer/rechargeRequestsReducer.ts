import { createSlice } from "@reduxjs/toolkit";
import type { PayloadAction } from "@reduxjs/toolkit";

export interface RechargeFormData {
  accountHolderName: string;
  phoneNumber: string;
  transactionId: string;
  amount: string;
}

export type RechargeStatus = "pending" | "approved" | "rejected";

export interface RechargeItem extends RechargeFormData {
  id: string;
  status: RechargeStatus;
  createdAt: string;
}

interface RechargeState {
  rechargeList: RechargeItem[];
}

const initialState: RechargeState = {
  rechargeList: []
};

const rechargeSlice = createSlice({
  name: "recharge",
  initialState,
  reducers: {
    addRecharge: (
      state,
      action: PayloadAction<RechargeFormData>
    ) => {
      const newRecharge: RechargeItem = {
        ...action.payload,
        id: crypto.randomUUID(), 
        status: "pending",
        createdAt: new Date().toISOString()
      };

      state.rechargeList.unshift(newRecharge);
    },

    updateRechargeStatus: (
      state,
      action: PayloadAction<{
        id: string;
        status: RechargeStatus;
      }>
    ) => {
      const recharge = state.rechargeList.find(
        item => item.id === action.payload.id
      );

      if (recharge) {
        recharge.status = action.payload.status;
      }
    },
    clearRechargeList: (state) => {
      state.rechargeList = [];
    }
  }
});

export const {
  addRecharge,
  updateRechargeStatus,
  clearRechargeList
} = rechargeSlice.actions;

export default rechargeSlice.reducer;


import{createContext,useContext}from'react';import{useAlerts}from'./useAlerts';
const Context=createContext(null);
export function AlertProvider({children}){const alerts=useAlerts();return <Context.Provider value={alerts}>{children}</Context.Provider>}
export const useAdminAlerts=()=>useContext(Context);

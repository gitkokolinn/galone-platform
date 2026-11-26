import {useCallback,useSyncExternalStore} from 'react';
export default function useComposer(store,id){
 return useSyncExternalStore(useCallback(listener=>store.subscribe(id,listener),[store,id]),useCallback(()=>store.get(id),[store,id]));
}

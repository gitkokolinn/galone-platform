import {useCallback,useEffect,useRef,useState} from 'react';
import axios from 'axios';
import {TEST_API_BASE} from '../config';
import {requestSignal} from '../utils/requestDeadline';

type Row={id:number};
type State<T>={key:string;rows:T[];total:number;cursor:number|null;hasMore:boolean;busy:boolean;moreBusy:boolean;error:boolean;loaded:boolean};
// Reads stay scoped to their owner/filter. Refresh preserves known rows, while
// a failed next page leaves both the earlier pages and its cursor available.
export function usePagedInbox<T extends Row>({path,field,enabled,revision=''}:{path:string;field:'bonuses'|'notifications';enabled:boolean;revision?:string}){
 const empty=():State<T>=>({key:path,rows:[],total:0,cursor:null,hasMore:false,busy:false,moreBusy:false,error:false,loaded:false});
 const[state,setState]=useState<State<T>>(empty),current=useRef(state),owner=useRef(path),sequence=useRef(0),controller=useRef<AbortController|null>(null);
 owner.current=path;
 const update=useCallback((change:(value:State<T>)=>State<T>)=>{const next=change(current.current);current.current=next;setState(next)},[]);
 const read=useCallback(async(append=false):Promise<boolean>=>{
  if(!enabled)return true;
  const before=current.current.key===path?current.current.cursor:null;
  if(append&&(current.current.busy||current.current.moreBusy||!before))return true;
  controller.current?.abort();const lifetime=new AbortController();controller.current=lifetime;const request=++sequence.current;
  update(value=>({...value,...(value.key===path?{}:{key:path,rows:[],total:0,cursor:null,hasMore:false,loaded:false}),busy:!append,moreBusy:append,error:false}));
  try{
   const response=await axios.get(`${TEST_API_BASE}${path}${path.includes('?')?'&':'?'}limit=20${append?'&before_id='+before:''}`,{signal:requestSignal(lifetime.signal),timeout:12000});
   const data=response.data,rows:T[]=data[field];if(!Array.isArray(rows))throw Error('Invalid inbox page');
   if(request!==sequence.current||owner.current!==path||lifetime.signal.aborted)return false;
   const cursor=Number(data.next_before),hasMore=data.has_more===true&&Number.isSafeInteger(cursor)&&cursor>0;
   update(value=>({...value,rows:append?[...new Map([...value.rows,...rows].map(row=>[row.id,row])).values()]:rows,total:Number(data.total??data.count??rows.length)||0,cursor:hasMore?cursor:null,hasMore,error:false,loaded:true}));
   return true;
  }catch{
   if(request===sequence.current&&owner.current===path&&!lifetime.signal.aborted)update(value=>({...value,error:true}));
   return false;
  }finally{
   if(request===sequence.current&&!lifetime.signal.aborted)update(value=>({...value,busy:false,moreBusy:false}));
  }
 },[path,field,enabled,update]);
 const refresh=useCallback(()=>read(false),[read]),loadMore=useCallback(()=>read(true),[read]);
 useEffect(()=>{void refresh();return()=>{sequence.current++;controller.current?.abort()}},[refresh,revision]);
 const visible=state.key===path?state:empty();
 return {...visible,busy:enabled&&(visible.busy||!visible.loaded&&!visible.error),refresh,loadMore};
}

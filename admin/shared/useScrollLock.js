import {useEffect} from 'react';
let count=0,previous='';
export default function useScrollLock(enabled=true){useEffect(()=>{if(!enabled)return;if(count++===0){previous=document.body.style.overflow;document.body.style.overflow='hidden'}return()=>{if(--count===0)document.body.style.overflow=previous}},[enabled]);}

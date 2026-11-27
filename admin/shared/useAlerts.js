import {useCallback,useEffect,useRef,useState} from 'react';
import {ALERT_COOLDOWN_MS,DEFAULT_ALERT_VOLUME,playAlertSound} from './alertSound.js';
// Browsers require a first interaction before playing audio. A login click or
// any normal keyboard/touch action unlocks it; the preference starts enabled.
export function useAlerts(volume=DEFAULT_ALERT_VOLUME,preferenceKey){
 const [enabled,setEnabled]=useState(()=>{try{return !preferenceKey||localStorage.getItem(preferenceKey)!=='muted'}catch{return true}}),[ready,setReady]=useState(false),context=useRef(null),enabledRef=useRef(enabled),volumeRef=useRef(volume),last=useRef(0),stopSound=useRef(null);
 useEffect(()=>{enabledRef.current=enabled;if(preferenceKey)try{localStorage.setItem(preferenceKey,enabled?'enabled':'muted')}catch{}},[enabled,preferenceKey]);useEffect(()=>{volumeRef.current=volume},[volume]);
 const unlock=useCallback(async()=>{try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;if(!context.current||context.current.state==='closed')context.current=new Audio();if(context.current.state!=='running')await context.current.resume();setReady(context.current.state==='running')}catch{}},[]);
 useEffect(()=>{const activate=()=>void unlock();window.addEventListener('pointerdown',activate,{passive:true});window.addEventListener('keydown',activate);return()=>{window.removeEventListener('pointerdown',activate);window.removeEventListener('keydown',activate);stopSound.current?.();void context.current?.close().catch(()=>{})}},[unlock]);
 const play=useCallback(()=>{if(!enabledRef.current||Date.now()-last.current<ALERT_COOLDOWN_MS)return;const c=context.current;if(!c||c.state!=='running'){setReady(false);return}last.current=Date.now();stopSound.current?.();stopSound.current=playAlertSound(c,volumeRef.current)},[]);
 const mute=useCallback(()=>{enabledRef.current=false;stopSound.current?.();setEnabled(false)},[]),enable=useCallback(()=>{enabledRef.current=true;setEnabled(true);void unlock()},[unlock]);
 return{enabled,ready,play,mute,enable,unlock};
}

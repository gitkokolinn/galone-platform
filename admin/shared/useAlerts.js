import {useCallback,useEffect,useRef,useState} from 'react';
// Browsers require a first interaction before playing audio. A login click or
// any normal keyboard/touch action unlocks it; the preference starts enabled.
export function useAlerts(volume=0.7){
 const [enabled,setEnabled]=useState(true),[ready,setReady]=useState(false),context=useRef(null),enabledRef=useRef(true),volumeRef=useRef(volume),last=useRef(0);
 useEffect(()=>{enabledRef.current=enabled},[enabled]);useEffect(()=>{volumeRef.current=volume},[volume]);
 const unlock=useCallback(async()=>{try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;if(!context.current||context.current.state==='closed')context.current=new Audio();if(context.current.state!=='running')await context.current.resume();setReady(context.current.state==='running')}catch{}},[]);
 useEffect(()=>{const activate=()=>void unlock();window.addEventListener('pointerdown',activate,{passive:true});window.addEventListener('keydown',activate);return()=>{window.removeEventListener('pointerdown',activate);window.removeEventListener('keydown',activate);void context.current?.close().catch(()=>{})}},[unlock]);
 const play=useCallback(()=>{if(!enabledRef.current||Date.now()-last.current<800)return;const c=context.current;if(!c||c.state!=='running'){setReady(false);return}last.current=Date.now();for(const[f,t]of[[740,0],[988,.17]]){const o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(0,c.currentTime+t);g.gain.linearRampToValueAtTime(Math.max(.01,volumeRef.current)*.17,c.currentTime+t+.015);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+t+.17);o.connect(g);g.connect(c.destination);o.start(c.currentTime+t);o.stop(c.currentTime+t+.18)}},[]);
 const mute=useCallback(()=>{enabledRef.current=false;setEnabled(false)},[]),enable=useCallback(()=>{enabledRef.current=true;setEnabled(true);void unlock()},[unlock]);
 return{enabled,ready,play,mute,enable,unlock};
}

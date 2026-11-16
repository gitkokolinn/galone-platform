import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';import {promisify}from'node:util';
import {mkdtemp,readFile,rm}from'node:fs/promises';import{tmpdir}from'node:os';import{join}from'node:path';
import ffmpeg from 'ffmpeg-static';
import{normalizeCameraRecording}from'../src/services/cameraRecording.js';
import{mp4DurationMs,MAX_REPLAY_BYTES}from'../src/services/tiltedVideo.js';
const exec=promisify(execFile),sample=new URL('./fixtures/tilted-sample.mp4',import.meta.url);
test('camera WebM and fragmented MediaRecorder MP4 become bounded playable H.264 MP4',{timeout:30000},async()=>{
 const dir=await mkdtemp(join(tmpdir(),'camera-fixture-'));
 try{
  for(const [name,flags,mime]of[['capture.webm',['-c:v','libvpx','-f','webm'],'video/webm'],['capture.mp4',['-c:v','copy','-movflags','frag_keyframe+empty_moov','-f','mp4'],'video/mp4']]){
   const path=join(dir,name);await exec(ffmpeg,['-nostdin','-loglevel','error','-i',sample.pathname,'-an',...flags,'-y',path]);
   const input=await readFile(path);if(mime==='video/mp4')assert.throws(()=>mp4DurationMs(input));
   const ready=await normalizeCameraRecording(input,mime);assert.ok(ready.length<MAX_REPLAY_BYTES);assert.equal(mp4DurationMs(ready),2000);
  }
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('invalid/oversized recording rejected; one conversion at a time; failures release slot',{timeout:30000},async()=>{
 await assert.rejects(()=>normalizeCameraRecording(Buffer.alloc(MAX_REPLAY_BYTES+1),'video/webm'),e=>e.statusCode===400);
 await assert.rejects(()=>normalizeCameraRecording(Buffer.alloc(64),'video/mp4'),e=>e.statusCode===400);
 const sampleBytes=await readFile(sample);const first=normalizeCameraRecording(sampleBytes,'video/mp4');await assert.rejects(()=>normalizeCameraRecording(sampleBytes,'video/mp4'),e=>e.statusCode===429);assert.equal(mp4DurationMs(await first),2000);
 const bad=Buffer.alloc(64);bad.writeUInt32BE(0x1a45dfa3);await assert.rejects(()=>normalizeCameraRecording(bad,'video/webm'),e=>e.statusCode===400);
 assert.equal(mp4DurationMs(await normalizeCameraRecording(sampleBytes,'video/mp4')),2000);
});

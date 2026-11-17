import {readFile,writeFile,rename,unlink} from 'node:fs/promises';import {resolve} from 'node:path';
const root=process.env.TEST_DATA_ROOT||'/app',output=resolve(root,'.mode-runtime.env');let state;
try{state=JSON.parse(await readFile(resolve(root,'.production-state.json'),'utf8'))}catch(error){if(error.code!=='ENOENT')throw error}
if(!state?.enabled){await unlink(output).catch(error=>{if(error.code!=='ENOENT')throw error});process.exit(0)}
if(state.schema_version!==1||!Number.isSafeInteger(state.actor)||state.actor<1||!Number.isFinite(Date.parse(state.activated_at))||state.origin!=='https://galonegalonebet.com')throw Error('Invalid production activation receipt');
const values={GALONE_APP_MODE:'production',GALONE_TESTING:'false',SITE_ORIGIN:state.origin,NOTIFICATIONS_SINCE:state.activated_at,TG_ENABLE_SENDING:'true',CASHBACK_SCHEDULER:'on'};
await writeFile(output+'.part',Object.entries(values).map(([k,v])=>'export '+k+"='"+v.replaceAll("'","'\\''")+"'").join('\n')+'\n',{mode:0o600});await rename(output+'.part',output);console.log('Approved production runtime selected.');

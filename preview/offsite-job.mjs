import {offsiteArchive,runtimeRoot} from '../api/src/services/operations.js';
try{const result=await offsiteArchive(runtimeRoot());console.log('OFFSITE_BACKUP_OK '+result.at)}catch{console.error('OFFSITE_BACKUP_FAILED: inspect the private storage configuration');process.exitCode=1}

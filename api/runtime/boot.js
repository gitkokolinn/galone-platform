import 'dotenv/config';
import {assertSupportedRuntime,assertProductionConfig} from '../src/services/runtime.js';
if(assertSupportedRuntime()==='testing')await import('../testing/guard.js');else assertProductionConfig();

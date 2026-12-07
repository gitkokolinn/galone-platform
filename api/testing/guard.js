import 'dotenv/config';
// This distribution is deliberately local-only; it must never start against a live database.
export function assertTestingConfig(env = process.env) {
  if (env.GALONE_TESTING !== 'true') throw new Error('Set GALONE_TESTING=true. This copy is for local testing only.');
  if (!['127.0.0.1','localhost','::1'].includes(env.DB_HOST) || env.DB_NAME !== 'galone_test' || env.DB_USER !== 'galone_test') {
    throw new Error('Testing requires the local galone_test database and galone_test user.');
  }
  for (const k of ['JWT_SECRET','ADMIN_JWT_SECRET','ADMIN_TOKEN']) if (!env[k] || env[k].length < 32) throw new Error(`${k} must contain at least 32 characters. Run setup.`);
  for (const k of ['BOT_TOKEN','BOT_API_KEY','YT_API_KEY','VAPID_PRIVATE_KEY']) if (env[k]) throw new Error(`${k} must be empty in this testing copy.`);
}
assertTestingConfig();
// All current external integration code uses fetch or web-push. Fetch is denied here;
// Telegram and push also have explicit no-op guards in their clients.
const localFetch = globalThis.fetch;
export const rawLocalFetch = (input, init) => {
  const u = new URL(input instanceof Request ? input.url : String(input));
  if (!['127.0.0.1','localhost','[::1]'].includes(u.hostname)) return Promise.reject(new Error('External connections are disabled in local testing.'));
  return localFetch(input, init);
};
globalThis.fetch=async(input,init)=>{
 const url=new URL(input instanceof Request?input.url:String(input));
 if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname))return rawLocalFetch(input,init);
 const{prepareWelcomeFixture}=await import('./welcome-fixture.js');
 return rawLocalFetch(input,await prepareWelcomeFixture(input,init));
};

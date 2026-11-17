export function runtimeInfo(env=process.env){const production=env.GALONE_APP_MODE==='production'&&env.GALONE_TESTING==='false';return{environment:production?'production':'testing',real_money:production}}
export function assertSupportedRuntime(env=process.env){
 if(env.GALONE_TESTING==='true'&&env.GALONE_APP_MODE!=='production')return 'testing';
 if(env.GALONE_TESTING==='false'&&env.GALONE_APP_MODE==='production')return 'production';
 throw Error('An explicit testing or approved production runtime is required');
}
export function assertProductionConfig(env=process.env){
 if(assertSupportedRuntime(env)!=='production')throw Error('Production runtime is not approved');
 for(const name of ['JWT_SECRET','ADMIN_JWT_SECRET','ADMIN_TOKEN','STAFF_API_KEY','DB_PASSWORD'])if(typeof env[name]!=='string'||env[name].length<32)throw Error('Missing private production setting: '+name);
 const origin=new URL(env.SITE_ORIGIN||'');if(origin.protocol!=='https:'||origin.origin!==env.SITE_ORIGIN||origin.hostname==='localhost')throw Error('Production requires its exact HTTPS site origin');
 if(!['127.0.0.1','localhost','::1'].includes(env.DB_HOST)||!env.DB_NAME||!env.DB_USER)throw Error('Production database must remain on the private loopback interface');
 if(env.LIVE_STAFF_SECURE_COOKIE!=='true')throw Error('Production staff cookies require HTTPS');
 if(env.SEED_DEMO_DATA!=='false')throw Error('Demo seeding is forbidden in production');
 for(const name of ['VAPID_PUBLIC_KEY','VAPID_PRIVATE_KEY','BOT_TOKEN','OFFSITE_S3_BUCKET','OFFSITE_BACKUP_KEY'])if(!env[name])throw Error('Production integration is incomplete: '+name);
 return true;
}

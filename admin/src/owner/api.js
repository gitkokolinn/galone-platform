import {adminApi} from '../services/adminApi';
export const insightsApi=adminApi.injectEndpoints({endpoints:b=>({
 ownerPlayers:b.query({query:params=>({url:'/admin/insights/users',params}),providesTags:['UserList']}),
 ownerInsights:b.query({query:params=>({url:'/admin/insights/overview',params}),providesTags:['Dashboard','UserList']}),
 ownerDaily:b.query({query:params=>({url:'/admin/insights/daily',params}),providesTags:['Dashboard']}),
})});

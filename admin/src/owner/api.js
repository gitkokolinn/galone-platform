import {adminApi} from '../services/adminApi';
export const insightsApi=adminApi.injectEndpoints({endpoints:b=>({
 ownerPlayers:b.query({query:params=>({url:'/admin/insights/users',params}),providesTags:['UserList']}),
 ownerInsights:b.query({query:params=>({url:'/admin/insights/overview',params}),providesTags:['Dashboard','UserList']}),
 ownerOperations:b.query({query:()=>({url:'/admin/insights/operations'}),providesTags:['Dashboard','OwnerCampaign','Cashback']}),
 ownerRewards:b.query({query:params=>({url:'/admin/insights/rewards',params}),providesTags:['OwnerCampaign','UserList']}),
 ownerAuditLog:b.query({query:params=>({url:'/admin/control/audit',params}),providesTags:['Admin','OwnerCampaign']}),
 ownerAuditDetail:b.query({query:key=>({url:'/admin/control/audit/'+key}),providesTags:['Admin','OwnerCampaign']}),
 ownerFinancialUser:b.query({query:id=>({url:'/admin/finance/users/'+id}),providesTags:['UserList']}),
 ownerDaily:b.query({query:params=>({url:'/admin/insights/daily',params}),providesTags:['Dashboard']}),
 ownerAgents:b.query({query:params=>({url:'/admin/insights/agents',params}),providesTags:['UserList']}),
 ownerAgent:b.query({query:({id,...params})=>({url:'/admin/insights/agents/'+id,params}),providesTags:['UserList']}),
 ownerCampaigns:b.query({query:params=>({url:'/admin/campaigns',params}),providesTags:['OwnerCampaign']}),
 ownerCampaign:b.query({query:({id,...params})=>({url:'/admin/campaigns/'+id,params}),providesTags:['OwnerCampaign']}),
 previewCampaign:b.mutation({query:body=>({url:'/admin/campaigns/preview',method:'POST',body}),invalidatesTags:['OwnerCampaign']}),
 campaignAction:b.mutation({query:({id,action,...body})=>({url:`/admin/campaigns/${id}/${action}`,method:'POST',body}),invalidatesTags:['OwnerCampaign','Dashboard','UserList']}),
 translateCampaign:b.mutation({query:body=>({url:'/admin/campaigns/translate',method:'POST',body})}),
})});

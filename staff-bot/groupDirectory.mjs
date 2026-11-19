// These groups are registered destinations only. Do not advertise unfinished
// reporting, account mutations or alert delivery as working commands.
export const GROUP_INFO={
 system:'🛠️ ဂလုံးဂလုံး TEST — စနစ်အရေးပေါ်သတိပေးချက်\n\nဒီ Group ကို စနစ်ချို့ယွင်းမှု အသိပေးချက်များအတွက် ချိတ်ဆက်ထားပါပြီ။\n\nလက်ရှိ Group ချိတ်ဆက်ခြင်းသာ ပြီးထားပါတယ်။ အလိုအလျောက် အရေးပေါ်သတိပေးမှုကို မဖွင့်ရသေးပါ။\n\n/id — Group အမှတ်ကြည့်ရန်\n/help — ဒီ Group အကြောင်းကြည့်ရန်',
 user_control:'🔐 ဂလုံးဂလုံး TEST — ကစားသူအကောင့်ထိန်းချုပ်ရေး\n\nဒီ Group ကို ခွင့်ပြုထားသော Admin များ၏ အကောင့်စီမံခန့်ခွဲမှုအတွက် ချိတ်ဆက်ထားပါပြီ။\n\nလက်ရှိ Group ချိတ်ဆက်ခြင်းသာ ပြီးထားပါတယ်။ အကောင့်ပြင်ဆင်ခြင်းနှင့် အသိပေးစာပို့ခြင်း ခလုတ်များကို မဖွင့်ရသေးပါ။\nစကားဝှက်နှင့် အတည်ပြုကုဒ်များကို ဒီ Group ထဲ မပို့ပါနှင့်။\n\n/id — Group အမှတ်ကြည့်ရန်\n/help — ဒီ Group အကြောင်းကြည့်ရန်',
 reports:'📊 ဂလုံးဂလုံး TEST — နေ့စဉ်စာရင်းနှင့် အမြတ်အစွန်း\n\nဒီ Group ကို စာရင်းအစီရင်ခံစာများအတွက် ချိတ်ဆက်ထားပါပြီ။\n\nလက်ရှိ Group ချိတ်ဆက်ခြင်းသာ ပြီးထားပါတယ်။ နေ့စဉ်စာရင်း အလိုအလျောက်ပို့ခြင်းနှင့် စာရင်းကြည့်ခလုတ်များကို မဖွင့်ရသေးပါ။\n\n/id — Group အမှတ်ကြည့်ရန်\n/help — ဒီ Group အကြောင်းကြည့်ရန်'
};
export function extraGroups(env){
 const groups={};
 for(const[role,key]of Object.entries({system:'TG_SYSTEM_GROUP_ID',user_control:'TG_USER_CONTROL_GROUP_ID',reports:'TG_REPORT_GROUP_ID'}))if(env[key]!==undefined)groups[role]=env[key];
 return groups;
}

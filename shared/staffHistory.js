export const staffRoundKinds=Object.freeze({opened:'ပွဲစဉ်စတင်',betting_closed:'လောင်းကြေးပိတ်',drawing_started:'အလုံးစဆွဲ',result_pending:'ရလဒ်ကြေညာရန်စောင့်',tilted_pending:'အံစောင်းကြေညာရန်စောင့်',result:'ရလဒ်ကြေညာ',an_sao:'အံစောင်း',timeout:'အချိန်ကျော်ပယ်ဖျက်',manual:'ပုံမှန်ပယ်ဖျက်',closed:'နေ့စဉ်ပွဲပိတ်'});
export const staffHistorySources=Object.freeze({round:'ပွဲစဉ်',live:'တိုက်ရိုက်',video:'ဗီဒီယို'});
export const normalizeStaffRound=value=>String(value??'').normalize('NFKC').replace(/[၀-၉]/g,char=>String(char.codePointAt(0)-0x1040));

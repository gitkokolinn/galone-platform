export const PHASE_LABELS = Object.freeze({
  waiting:'ပွဲစဉ် မစတင်ရသေးပါ',
  betting:'လောင်းကြေး ဖွင့်ထားသည်',
  closed:'လောင်းကြေး ပိတ်ထားသည်',
  drawing:'အလုံးဆွဲနေသည်',
  result:'ရလဒ် ထွက်ပြီးပါပြီ',
  cancelled:'ပွဲစဉ် ပယ်ဖျက်ထားသည်',
  paused:'ပွဲ ခဏရပ်ထားသည်',
  'day-ended':'ယနေ့ပွဲများ ပြီးဆုံးပါပြီ',
});

const timeFormat = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Yangon',hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'});
// Some tablet browsers omit Burmese ICU data and silently fall back to English.
const months = ['ဇန်နဝါရီ','ဖေဖော်ဝါရီ','မတ်','ဧပြီ','မေ','ဇွန်','ဇူလိုင်','ဩဂုတ်','စက်တင်ဘာ','အောက်တိုဘာ','နိုဝင်ဘာ','ဒီဇင်ဘာ'];
const weekdays = {Sun:'တနင်္ဂနွေနေ့',Mon:'တနင်္လာနေ့',Tue:'အင်္ဂါနေ့',Wed:'ဗုဒ္ဓဟူးနေ့',Thu:'ကြာသပတေးနေ့',Fri:'သောကြာနေ့',Sat:'စနေနေ့'};
const burmeseNumber = value => String(value).replace(/\d/g,digit=>'၀၁၂၃၄၅၆၇၈၉'[Number(digit)]);
const weekdayFormat = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Yangon',weekday:'short'});
const isoDateFormat = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Yangon',year:'numeric',month:'2-digit',day:'2-digit'});

export function myanmarCalendar(epoch) {
  const date = new Date(epoch);
  const parts = Object.fromEntries(isoDateFormat.formatToParts(date).map(part=>[part.type,part.value]));
  return {time:timeFormat.format(date),date:`${burmeseNumber(Number(parts.day))} ${months[Number(parts.month)-1]} ${burmeseNumber(parts.year)}`,weekday:weekdays[weekdayFormat.format(date)],isoDate:`${parts.year}-${parts.month}-${parts.day}`};
}

export function createServerClock() {
  let anchor = null, epoch = null;
  return {
    sync(serverTime, started, received) {
      const parsed = Date.parse(serverTime);
      if (!Number.isFinite(parsed) || !Number.isFinite(started) || !Number.isFinite(received) || received < started) throw Error('Invalid server time');
      epoch = parsed + (received-started)/2;
      anchor = received;
    },
    now(monotonic) { return anchor === null ? null : epoch + monotonic-anchor; },
    reset() { anchor = epoch = null; },
  };
}

export function readBoardSnapshot(data) {
  if (!data || !Number.isFinite(Date.parse(data.server_time))) throw Error('Missing server time');
  if (data.round === null) return {server_time:data.server_time,round:null};
  const round = data.round;
  if (!round || !Number.isSafeInteger(round.id) || round.id < 1 || !Object.hasOwn(PHASE_LABELS,round.phase)) throw Error('Invalid current round');
  return {server_time:data.server_time,round:{id:round.id,phase:round.phase}};
}

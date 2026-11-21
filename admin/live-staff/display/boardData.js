const phases = new Set(['waiting','betting','closed','drawing','result','cancelled','paused','day-ended']);

const timeFormat = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Yangon',hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit',numberingSystem:'latn'});
const isoDateFormat = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Yangon',year:'numeric',month:'2-digit',day:'2-digit',numberingSystem:'latn'});

export function myanmarCalendar(epoch) {
  const date = new Date(epoch);
  const parts = Object.fromEntries(isoDateFormat.formatToParts(date).map(part=>[part.type,part.value]));
  return {time:timeFormat.format(date),date:`${parts.day}/${parts.month}/${parts.year}`,isoDate:`${parts.year}-${parts.month}-${parts.day}`};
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
  if (!round || !Number.isSafeInteger(round.id) || round.id < 1 || !phases.has(round.phase)) throw Error('Invalid current round');
  return {server_time:data.server_time,round:{id:round.id,phase:round.phase}};
}

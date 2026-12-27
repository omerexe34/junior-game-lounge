import { lang, mark, t, tn } from '../i18n/index.js';
import { PROTOCOL } from './codec.js';

/** Sunucunun geri çevirme nedenleri (docs/ONLINE.md "Nedenler") oyuncunun diline. */
const SAY = {
  typo: mark('This does not look like an address'), offline: mark('You are not connected to the internet'), silent: mark('Nobody answers at this address'), other: mark('No Stepdown server at this address'), closed: mark('The server is not open yet'),
  net: mark('No connection to the server'), server: mark('Something went wrong. Try again.'), busy: mark('The server is full. Try again soon.'), slow: mark('Too many tries. Wait a little.'),
  name_short: mark('Use 3 to 16 letters or numbers'), name_long: mark('Use 3 to 16 letters or numbers'), name_chars: mark('Use 3 to 16 letters or numbers'), name_rude: mark('Choose another name'), name_taken: mark('That name is taken'), name_locked: mark('You can change your name again on {date}'),
  pass_short: mark('Use at least 8 characters'), pass_weak: mark('Too easy to guess'), wrong: mark('Wrong name or password'), auth: mark('Log in again'), banned: mark('You cannot play online until {date}'),
  no_room: mark('No room with this code'), full: mark('The room is full'), map: mark('Your friend has another version of the game'),
  race_on: mark('A race is already on'), no_race: mark('The race is over'), late: mark('The race has already started'), alone: mark('No one joined'), nobody: mark('No rider is near the start'), not_yours: mark('Only the rider who started it can do that'), not_owner: mark('Only the owner of the room can choose'),
  shop: mark('Not on sale yet'), idle: mark('You were away for a while'), elsewhere: mark('Your account is open on another phone'), restart: mark('The server is being updated'), day: mark('Online is full for today. It opens again at {time}.'),
};
const when = (more, how) => (more.until ? new Intl.DateTimeFormat(lang(), how).format(new Date(more.until * 1000)) : '');
/** neden + yanındaki bilgiler { until (sn), v, size: dolu odanın yeri } -> cümle. */
export function sentence(why, more = {}) {
  if (why === 'version') return more.v > PROTOCOL ? t('Update the game') : t('The server is being updated');
  if (why === 'full' && more.size > 0) return tn('The room is full. It holds {n} rider.|The room is full. It holds {n} riders.', more.size);
  return t(SAY[why] || SAY.server, { date: when(more, { day: 'numeric', month: 'long' }), time: when(more, { hour: 'numeric', minute: '2-digit' }) });
}

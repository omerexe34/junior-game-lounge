import { byId } from '../data/catalog.js';
import { coins, num, t } from '../i18n/index.js';
import { httpOf } from '../net/config.js';
import { sentence } from '../net/words.js';
import { h, text } from './dom.js';
import { picture } from './kisiler.js';

/**
 * Hesap: misafir oynar, isteyen adını ve parolasını koyup ilerlemesini başka telefona taşır. E-posta istenmez; bunun yerine bir kez gösterilen kurtarma kodu vardır.
 * Her iş tek sayfadır, kutular üsttedir (yan tutulan telefonda klavye alt yarıyı örter). Geri tuşu önce bir önceki sayfaya döner.
 */
export function createAccountPage(ctx) {
  let view = '', busy = false, code = ''; const doll = h('canvas', { width: 250, height: 320 }), stand = h('div.hbinici', { 'aria-hidden': 'true' }, doll), dress = picture(ctx, stand, doll), left = h('div.hsol.koyu.scroll'), form = h('form.hform.scroll', { onsubmit: e => { e.preventDefault(); go?.(); } }), said = h('p.uyari', { 'aria-live': 'polite' }), el = ctx.page('hesapsayfa', t('Account'), h('div.hesap', null, left, form, stand)), A = () => ctx.net?.account; let go = null;
  const field = (name, label, more = {}) => { const i = h('input.kutu', { name, type: 'text', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: false, 'aria-label': label, placeholder: label, oninput: () => text(said, ''), onkeydown: e => { if (e.key !== 'Enter') return; e.preventDefault(); const L = [...form.querySelectorAll('input')], k = L.indexOf(i); if (L[k + 1]) L[k + 1].focus(); else go?.(); }, ...more }); return i; };
  const user = () => field('username', t('Name'), { maxlength: 16, autocomplete: 'username' });
  /** Parola kutusu: yazılan görünebilir, telefonda yazım yanlışı çok olur. */
  function pass(label, fresh) { const i = field('password', label, { type: 'password', maxlength: 72, autocomplete: fresh ? 'new-password' : 'current-password' }), b = ctx.btn('btn', t('Show'), () => { const on = i.type === 'password'; i.type = on ? 'text' : 'password'; text(b, on ? t('Hide') : t('Show')); }); return Object.assign(h('div.ikili.parola', null, i, b), { input: i }); }
  const to = (v, label, sel = 'btn') => ctx.btn(sel, label, () => show(v)), paper = (title, ...lines) => left.replaceChildren(h('h3', null, title), ...lines.filter(Boolean).map(s => (typeof s === 'string' ? h('p', null, s) : s)));
  /** İşi yapan sarı düğme; sunucu yanıtlayana dek ikinci kez basılmaz. fn -> { ok, error }. */
  function fill(fields, label, fn, done, others = [], sel = 'btn.yellow') {
    go = async () => { if (busy) return; const empty = fields.map(f => f.input || f).find(i => !i.value.trim()); if (empty) return empty.focus(); busy = true; b.disabled = true; text(said, ''); document.activeElement?.blur?.(); const r = await fn(); busy = false; b.disabled = false; if (!r.ok) return text(said, sentence(r.error, r)); done(r); };
    const b = ctx.btn(sel, label, () => go()); form.replaceChildren(...fields, said, h('div.ikili', null, b, ...others)); text(said, '');
  }
  const privacy = () => { const base = ctx.net?.address && httpOf(ctx.net.address); return base ? h('a.gizlilik', { href: base + '/privacy', target: '_blank', rel: 'noopener' }, t('Privacy: what is stored')) : null; };
  /** Hesapla taşınan: cümle değil, oyuncunun kendi sayıları. */
  const saved = () => { const D = ctx.store.data; return h('dl.hsayi', null, [[t('Coins'), coins(D.money)], [t('Level'), num(D.level)], [t('Bikes'), num(D.owned.filter(id => byId[id]?.slot === 'bike').length)]].map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v)))); };
  const V = {
    guest() { const n = user(), p = pass(t('Password'), true); n.value = /^Rider\d+$/.test(A().me.name) ? '' : A().me.name; paper(t('Keep your progress'), t('With a name and a password it comes with you to another phone.'), saved(), t('No e-mail needed. You can also ride without an account.'), privacy(), A().me.token ? to('remove', t('Delete my online data'), 'btn.ince') : null); fill([n, p], t('Create account'), () => A().register(n.value.trim(), p.input.value), r => { code = r.code; show('code'); }, [to('login', t('I have an account'))]); },
    login() { const n = user(), p = pass(t('Password')); n.value = A().me.out ? A().me.name : ''; paper(t('Log in'), A().me.out ? t('You were logged out. Your progress on this phone is still here.') : t('Your progress comes to this phone.'), privacy()); fill([n, p], t('Log in'), () => A().login(n.value.trim(), p.input.value), () => { ctx.toast({ text: t('Logged in') }); show(''); }, [to('recover', t('Forgot the password'))]); },
    recover() { const n = user(), c = field('code', t('Recovery code'), { autocapitalize: 'characters' }), p = pass(t('New password'), true); n.value = A().me.out ? A().me.name : ''; paper(t('Forgot the password'), t('You got a recovery code when you made the account. Without it nobody can open the account again.')); fill([n, c, p], t('Save'), () => A().recover(n.value.trim(), c.value.trim(), p.input.value), r => { code = r.code; show('code'); }); },
    code() { go = () => show(''); paper(t('Write this code down'), t('It is the only way back when you forget your password. It is shown once.')); form.replaceChildren(h('b.kodu.kurtar', null, code), h('div.ikili', null, ctx.btn('btn.yellow', t('I wrote it down'), () => { code = ''; show(''); }), ctx.btn('btn', t('Copy'), async () => { const ok = ctx.native?.copy?.(code) || await navigator.clipboard?.writeText(code).then(() => true, () => false); ctx.toast(ok ? { text: t('Copied') } : { text: t('Could not copy'), kind: 'bad' }); }))); },
    member() { go = null; paper(A().me.name, t('Your progress is saved with this account.'), saved(), privacy()); form.replaceChildren(h('div.hdort', null, to('password', t('Change password')), ctx.btn('btn', t('Log out'), async () => { if (busy) return; busy = true; await A().logout(); busy = false; show(''); }), to('remove', t('Delete account')))); },
    password() { const o = pass(t('Old password')), p = pass(t('New password'), true); paper(t('Change password'), t('Your other phones have to log in again.')); fill([o, p], t('Save'), () => A().password(o.input.value, p.input.value), () => { ctx.toast({ text: t('Password changed') }); show(''); }); },
    /** Misafirin de sunucuda adı ve dereceleri vardır; parolası olmadığı için yalnız burada silinir. */
    remove() { const guest = A().me.guest, p = guest ? null : pass(t('Password')); paper(guest ? t('Delete my online data') : t('Delete account'), t('Name, times and saved progress on the server are deleted for good.'), t('The game on this phone stays as it is.')); fill(p ? [p] : [], t('Delete'), () => A().remove(p?.input.value), () => { ctx.toast({ text: guest ? t('Deleted') : t('Account deleted') }); show(''); }, [to('', t('Keep it'))], 'btn.red'); },
  };
  function show(v) { if (!A()) return; view = v || (A().me.out ? 'login' : A().me.token && !A().me.guest ? 'member' : 'guest'); el.dataset.view = view; V[view](); }
  ctx.bus.on('net', e => { if (e.what === 'me' && !el.hidden && !busy && ['member', 'guest'].includes(view)) show(''); });
  return { el, /** Kurtarma kodu gösterilirken arkadaşı yarış başlattı ya da oyuncu geri bastı: kod bir kez gösterilir, yazılana dek geri gelir. */ get due() { return view === 'code' && el.hidden; }, open() { if (!el.hidden && view !== 'code') { ctx.net?.server.find(); dress(ctx.act('wear')); show(''); } }, close() { busy = false; }, esc() { if (view === 'code') return true; if (['guest', 'member'].includes(view) || view === 'login' && A()?.me.out) return false; show(view === 'recover' ? 'login' : ''); return true; } };
}

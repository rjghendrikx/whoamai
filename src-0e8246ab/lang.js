// Two languages, side by side in the code: t('English', 'Nederlands'). The page opens in English; the choice is kept, and changing it loads the page again.
const asked = new URLSearchParams(location.search).get('lang');
let kept = null;
try { if (asked) localStorage.setItem('lang', asked); kept = localStorage.getItem('lang'); } catch { /* storage is off: the address still says it */ }
export const lang = (asked ?? kept) === 'nl' ? 'nl' : 'en';
export const t = (en, nl) => (lang === 'nl' ? nl : en);
export const number = (v, options) => v.toLocaleString(t('en-GB', 'nl-NL'), options);
document.documentElement.lang = lang;
document.getElementById('view').ariaLabel = t('GPT-2 as a machine of rings', 'GPT-2 als een machine van ringen'); document.getElementById('sheet').ariaLabel = t('The computation', 'De berekening'); document.getElementById('looks').ariaLabel = t('Look and language', 'Weergave en taal'); document.getElementById('colophon').ariaLabel = t('About this machine', 'Over deze machine');
document.title = t('whoamai: look inside a language model', 'whoamai: kijk in een taalmodel');
document.getElementById('lang').addEventListener('click', () => { const to = new URL(location.href); to.searchParams.set('lang', t('nl', 'en')); location.assign(to); });

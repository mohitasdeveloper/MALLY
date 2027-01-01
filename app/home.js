'use client';
import { useEffect, useState } from 'react';
import { sb, run, toast } from '../lib/supabase';
import Books from './books';
import Mobile from './mobile-books';
import { CompanyForm } from './tally';

export default function Home({ mobile }) {
  const [user, setUser] = useState();
  const [cos, setCos] = useState([]);
  const [co, setCo] = useState(null);
  const [adding, setAdding] = useState(false);
  const [dark, setDark] = useState(null);
  useEffect(() => { setDark((localStorage.getItem('theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark'); }, []);
  useEffect(() => { if (dark !== null) document.documentElement.dataset.theme = dark ? 'dark' : 'light'; }, [dark]);
  useEffect(() => {
    const { data } = sb.auth.onAuthStateChange((_e, s) => { setUser(s?.user ?? null); if (!s) setCo(null); });
    return () => data.subscription.unsubscribe();
  }, []);
  const load = () => run(sb.from('companies').select('*').order('name')).then(setCos);
  useEffect(() => { if (user?.id) load(); }, [user?.id]);

  async function auth(e) {
    e.preventDefault();
    const cred = Object.fromEntries(new FormData(e.currentTarget));
    const signup = e.nativeEvent.submitter?.value === 'up';
    const { data, error } = await sb.auth[signup ? 'signUp' : 'signInWithPassword'](cred);
    if (error) toast(error.message, true);
    else if (!data.session) toast('Turn off "Confirm email" in Supabase, then try again.', true);
  }
  const shut = () => { setCo(null); load(); };
  const theme = <button onClick={() => { localStorage.setItem('theme', dark ? 'light' : 'dark'); setDark(!dark); }}>{dark ? '☀ Light' : '☾ Dark'}</button>;

  if (user === undefined) return <main>Loading…</main>;
  if (!user) return <><header><b>Mally</b>{theme}</header><main className="auth panel">
    <h2>Sign in or create an account</h2>
    <form className="row" onSubmit={auth}>
      <input name="email" type="email" placeholder="Email" required />
      <input name="password" type="password" placeholder="Password (6+ characters)" minLength={6} required />
      <button className="go" value="in">Sign in</button>
      <button value="up">Create account</button>
    </form></main></>;
  return <>
    <header><b>Mally {co && '/ ' + co.name}</b>{theme}
      {co && !mobile && <button onClick={shut}>Change company <kbd>F3</kbd></button>}
      {!(mobile && co) && <button onClick={() => sb.auth.signOut()}>Sign out</button>}</header>
    {co ? mobile ? <Mobile key={co.id} co={co} shut={shut} altered={setCo} /> : <Books key={co.id} co={co} shut={shut} altered={setCo} /> : <main>
      <h2>Select company</h2>
      {cos.length > 0 && <div className="panel menu">{cos.map((c, i) => <button key={c.id} autoFocus={i === 0} onClick={() => setCo(c)}>{c.name}</button>)}</div>}
      {adding || !cos.length ? <CompanyForm done={c => { setAdding(false); load(); setCo(c); }} cancel={() => setAdding(false)} /> : <button className="go" onClick={() => setAdding(true)}>Create company</button>}
    </main>}
  </>;
}

'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Marcador, { Loaded } from '@/components/Marcador';
import Progreso from '@/components/Progreso';
import { api, local } from '@/components/http';

const KEY = 'oli:sesion';

export default function Home() {
  const [session, setSession] = useState<string | null | undefined>(undefined);
  const [data, setData] = useState<Loaded | null>(null);
  const [err, setErr] = useState('');
  const [loadedAt, setLoadedAt] = useState(0);
  const [prog, setProg] = useState(false);

  useEffect(() => setSession(local.get(KEY)), []);
  const leave = useCallback(() => { local.set(KEY, null); setSession(null); setData(null); setProg(false); }, []);
  const headers = useMemo(() => ({ 'x-sesion': session || '' }), [session]);

  const load = useCallback(async () => {
    if (!session) return;
    try {
      setErr('');
      setData(await api('/api/yo', { headers }));
      setLoadedAt(Date.now());
    } catch (e: any) {
      if (e.status === 401) leave(); else setErr(e.message);
    }
  }, [session, headers, leave]);
  useEffect(() => { load(); }, [load]);

  // Al volver a abrir la página otro día, recarga los datos
  useEffect(() => {
    const f = () => { if (!document.hidden && loadedAt && Date.now() - loadedAt > 30 * 60000) load(); };
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, [load, loadedAt]);

  if (session === undefined) return <main className="screen" />;
  if (!session) return <Enter onEnter={(s) => { local.set(KEY, s); setSession(s); }} />;
  return (
    <main className="screen">
      <div className="top">
        <img src="/logo-white.png" alt="ARV TRAINER" />
        <button className="link" onClick={leave}>No soy yo</button>
      </div>
      {data && <div className="tabs" role="tablist" aria-label="Secciones">
          <button role="tab" aria-selected={!prog} onClick={() => { setProg(false); load(); }}>Apuntar</button>
          <button role="tab" aria-selected={prog} onClick={() => setProg(true)}>Mi progreso</button>
        </div>}
      {data && prog ? <Progreso url="/api/yo/progreso" headers={headers} /> : data ? (
        <Marcador key={loadedAt} url="/api/yo" headers={headers} data={data} readOnly={!data.edition.open} cacheKey={session.split('.')[0]} onAuthLost={leave} />
      ) : err ? (
        <div className="stack" style={{ marginTop: 40 }}><p className="error">{err}</p><button className="btn" onClick={load}>Volver a intentarlo</button></div>
      ) : <p className="muted" style={{ marginTop: 40 }}>Cargando tus marcas…</p>}
    </main>
  );
}

function Enter({ onEnter }: { onEnter: (s: string) => void }) {
  const [f, setF] = useState({ name: '', sur: '', pin: '' });
  const [ask, setAsk] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [ed, setEd] = useState<{ name: string; open: boolean } | null>(null);
  useEffect(() => { api('/api/edicion').then((d) => setEd(d.edition)).catch(() => {}); }, []);

  const send = async (create: boolean) => {
    if (!f.name.trim() || !f.sur.trim()) return setErr('Escribe tu nombre y tu apellido.');
    if (f.pin.length !== 4) return setErr('El código tiene que tener 4 cifras.');
    setBusy(true); setErr('');
    try {
      onEnter((await api('/api/entrar', { method: 'POST', body: { name: `${f.name} ${f.sur}`, pin: f.pin, create } })).session);
    } catch (e: any) {
      if (e.data?.nuevo) setAsk(e.data.name); else setErr(e.message);
      setBusy(false);
    }
  };

  return (
    <main className="screen enter">
      <div>
        <img src="/logo-white.png" alt="ARV TRAINER" className="logo" />
        <h1 className="display">Olimpiadas</h1>
        <p className="display ed">{ed?.name || '\u00a0'}</p>
      </div>
      {ask ? (
        <div className="stack">
          <p style={{ fontSize: 19, fontWeight: 600 }}>¿Es tu primera vez aquí, {ask}?</p>
          <p className="muted">Si ya habías entrado, vuelve y escribe el nombre igual que aquel día. Así no se separan tus marcas.</p>
          {err && <p className="error" role="alert">{err}</p>}
          <button className="btn" disabled={busy} onClick={() => send(true)}>Sí, empezar</button>
          <button className="btn line" onClick={() => { setAsk(null); setErr(''); }}>Corregir mi nombre</button>
        </div>
      ) : (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); send(false); }}>
          <div className="two">
            <div className="field"><label htmlFor="n">Nombre</label><input id="n" className="input" autoComplete="given-name" maxLength={25} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div className="field"><label htmlFor="s">Apellido</label><input id="s" className="input" autoComplete="family-name" maxLength={34} value={f.sur} onChange={(e) => setF({ ...f, sur: e.target.value })} /></div>
          </div>
          <div className="field">
            <label htmlFor="p">Código de 4 cifras</label>
            <input id="p" className="input pin" inputMode="numeric" autoComplete="off" maxLength={4} value={f.pin} onChange={(e) => setF({ ...f, pin: e.target.value.replace(/\D/g, '') })} />
            <p className="muted">La primera vez, invéntate uno. Te servirá para volver a entrar.</p>
          </div>
          {ed && !ed.open && <p className="muted">Las Olimpiadas están cerradas. Puedes entrar a ver tus marcas.</p>}
          {err && <p className="error" role="alert">{err}</p>}
          <button className="btn" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
          <a className="link" href="/entrenador" style={{ alignSelf: 'flex-start' }}>Soy entrenador o entrenadora</a>
        </form>
      )}
    </main>
  );
}

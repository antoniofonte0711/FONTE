// Capodanno 2027: biglietto da 4,99 € per vedere lo spettacolo, con dedica.
// Serve il secret STRIPE_KEY (lo inserisce Antonio da Supabase, mai nel repo).
// I video stanno nell'archivio privato `capodanno`.
import { createClient } from 'npm:@supabase/supabase-js@2';

const PAGINA = 'https://antoniofonte0711.github.io/FONTE/capodanno/';
const ORIGINE = 'https://antoniofonte0711.github.io';
const PREZZO = 499;                                   // centesimi di euro
const FINO_A = Date.UTC(2027, 0, 2, 11);              // i collegamenti ai video valgono fino al 2/1
const FILE = ['spettacolo-4.mp4', 'finale-5.mp4'];

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const cors = { 'Access-Control-Allow-Origin': ORIGINE, 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const risposta = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

async function stripe(percorso: string, corpo?: URLSearchParams) {
  const chiave = Deno.env.get('STRIPE_KEY');
  if (!chiave) throw new Error('STRIPE_KEY mancante');
  const r = await fetch('https://api.stripe.com/v1/' + percorso, {
    method: corpo ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + chiave },
    body: corpo,
  });
  const dati = await r.json();
  if (!r.ok) throw new Error('Stripe ' + r.status + ' ' + (dati.error?.message ?? ''));
  return dati;
}

const pulisci = (nome: unknown) => String(nome ?? '').replace(/[^\p{L}\p{M}\p{N} '’.&-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 30);

function nuovoCodice() {
  const lettere = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // senza 0 O 1 I L: si ricopia bene sulla TV
  return [...crypto.getRandomValues(new Uint8Array(8))].map(b => lettere[b % lettere.length]).join('');
}

// Un biglietto rimborsato (anche in parte) non vale piu'. Serve il permesso "Charges and Refunds: Lettura"
// sulla chiave; finche' manca, o se Stripe non risponde, il biglietto resta valido.
async function rimborsato(sessione: string) {
  if (!sessione.startsWith('cs_')) return false;                  // i regali non passano da Stripe
  try {
    const s = await stripe('checkout/sessions/' + sessione);
    if (!s.payment_intent) return false;
    const c = await stripe('charges?payment_intent=' + s.payment_intent);
    return c.data.some((x: { amount_refunded: number }) => x.amount_refunded > 0);
  } catch (e) {
    console.error('controllo rimborso', e);
    return false;
  }
}

async function video() {
  const durata = Math.max(3600, Math.floor((FINO_A - Date.now()) / 1000));
  const { data, error } = await db.storage.from('capodanno').createSignedUrls(FILE, durata);
  if (error || data.some(d => !d.signedUrl)) throw new Error('video non disponibili');
  return { spettacolo: data[0].signedUrl, finale: data[1].signedUrl };
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST' && req.method !== 'GET') return risposta({ errore: 'metodo' }, 405);
  try {
    const q = req.method === 'GET' ? { azione: 'stato' } : await req.json();

    // Aperta dal browser: dice se i video ci sono e se la chiave di Stripe e' stata inserita
    if (q.azione === 'stato') {
      const { data: presenti } = await db.storage.from('capodanno').list();
      return risposta({ presenti: presenti?.map(f => f.name), stripe: Boolean(Deno.env.get('STRIPE_KEY')) });
    }

    if (q.azione === 'compra') {
      const nome = pulisci(q.nome);
      if (q.accetto !== true) return risposta({ errore: 'Serve la spunta per avere subito il video.' }, 400);
      const s = await stripe('checkout/sessions', new URLSearchParams({
        mode: 'payment', locale: 'it',
        'line_items[0][quantity]': '1',
        'line_items[0][price_data][currency]': 'eur',
        'line_items[0][price_data][unit_amount]': String(PREZZO),
        'line_items[0][price_data][product_data][name]': 'Spettacolo di Capodanno 2027' + (nome ? ' con dedica a ' + nome : ''),
        'metadata[nome]': nome,
        success_url: PAGINA + '?pagato={CHECKOUT_SESSION_ID}',
        cancel_url: PAGINA,
      }));
      return risposta({ url: s.url });
    }

    if (q.azione === 'entra') {
      let riga;
      if (typeof q.pagato === 'string' && /^cs_[A-Za-z0-9_]{10,200}$/.test(q.pagato)) {
        const s = await stripe('checkout/sessions/' + q.pagato);
        if (s.payment_status !== 'paid' || s.amount_total !== PREZZO) return risposta({ errore: 'Pagamento non completato.' }, 402);
        // La prima volta crea il codice; le volte dopo restituisce lo stesso
        await db.from('capodanno_biglietti').upsert({ codice: nuovoCodice(), sessione: s.id, nome: pulisci(s.metadata?.nome), prova: !s.livemode }, { onConflict: 'sessione', ignoreDuplicates: true });
        ({ data: riga } = await db.from('capodanno_biglietti').select('codice, nome, prova, sessione').eq('sessione', s.id).single());
      } else {
        const codice = String(q.codice ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (codice.length === 8) ({ data: riga } = await db.from('capodanno_biglietti').select('codice, nome, prova, sessione').eq('codice', codice).maybeSingle());
        // I biglietti fatti con la chiave di prova non valgono piu' quando si passa agli incassi veri
        if (riga?.prova && !Deno.env.get('STRIPE_KEY')?.includes('_test_')) riga = null;
        if (!riga) return risposta({ errore: 'Codice non valido.' }, 404);
      }
      if (!riga) throw new Error('biglietto non creato');
      if (await rimborsato(riga.sessione)) return risposta({ errore: 'Biglietto rimborsato: non è più valido.' }, 404);
      return risposta({ codice: riga.codice, nome: riga.nome, video: await video() });
    }

    return risposta({ errore: 'azione' }, 400);
  } catch (e) {
    console.error(e);
    return risposta({ errore: 'Servizio non disponibile, riprova tra poco.' }, 500);
  }
});

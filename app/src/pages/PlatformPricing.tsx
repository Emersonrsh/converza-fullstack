import { useCallback, useEffect, useState } from 'react';
import { api, money, num } from '../api';
import { Icon } from '../icons';
import { Modal, Spinner, cx, toast } from '../components/ui';

/**
 * Painel da plataforma → Preços e promoções: preço da instância (Brasil) e promoções da assinatura.
 * Sem cupom, a promoção vale sozinha para quem assinar no período; com cupom, só para quem digitar o código.
 */

type DiscountType = 'fixed_price' | 'percent' | 'amount_off';
type PromoState = 'live' | 'scheduled' | 'ended' | 'sold_out' | 'paused';
interface Promo {
  id: string; name: string; description: string | null; active: boolean; code: string | null;
  discountType: DiscountType; discountValue: number; durationMonths: number | null;
  startsAt: string | null; endsAt: string | null; maxRedemptions: number | null; redemptions: number;
  minInstances: number | null; maxInstances: number | null; state: PromoState; unitPrice: number; activeSubscribers: number;
}
interface Resp {
  basePrice: number; envDefault: number; custom: boolean; updatedAt: string | null; updatedBy: string | null; minUnit: number;
  renewing: number; pixAutoRenewing: number; promotions: Promo[];
}

const STATE: Record<PromoState, [string, string]> = {
  live: ['No ar', 'green'], scheduled: ['Agendada', 'blue'], ended: ['Encerrada', ''], sold_out: ['Vagas esgotadas', 'amber'], paused: ['Pausada', ''],
};
const TYPE_LABEL: Record<DiscountType, string> = { fixed_price: 'Preço fixo por instância', percent: 'Desconto em %', amount_off: 'Desconto em R$ por instância' };

const parseMoney = (s: string) => Number(s.replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, ''));
const fmtNum = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dt = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : null);
/** ISO → valor do <input type="datetime-local"> (horário de quem está usando) */
const toLocal = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : null);

function discountText(p: Pick<Promo, 'discountType' | 'discountValue'>) {
  if (p.discountType === 'fixed_price') return `${money(p.discountValue)} por instância`;
  if (p.discountType === 'percent') return `${String(p.discountValue).replace('.', ',')}% de desconto`;
  return `${money(p.discountValue)} a menos por instância`;
}
function durationText(m: number | null) {
  return m === null ? 'enquanto continuar assinando' : `nas ${m === 1 ? 'primeira mensalidade' : `${m} primeiras mensalidades`}`;
}

export function PlatformPricing({ onChanged }: { onChanged?: () => void }) {
  const [data, setData] = useState<Resp | null>(null);
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<number | null>(null);
  const [edit, setEdit] = useState<Promo | 'new' | null>(null);

  const load = useCallback(() => api.get<Resp>('/platform/pricing').then((r) => { setData(r); setPrice(fmtNum(r.basePrice)); }).catch((e) => toast((e as Error).message)), []);
  useEffect(() => { void load(); }, [load]);

  async function savePrice(value: number | null) {
    setBusy(true);
    try {
      const r = await api.put<{ basePrice: number; repricing: number }>('/platform/pricing', { instancePriceBRL: value });
      toast(r.repricing ? `Preço salvo: ${money(r.basePrice)}. ${num(r.repricing)} assinatura(s) mudam a partir da próxima mensalidade.` : `Preço salvo: ${money(r.basePrice)}.`);
      setConfirm(null);
      void load();
      onChanged?.();
    } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  }

  if (!data) return <div className="card pad"><Spinner /></div>;
  const typed = parseMoney(price);
  const changed = Number.isFinite(typed) && Math.abs(typed - data.basePrice) >= 0.005;

  return (
    <div className="pfr" data-testid="pf-pricing">
      <div className="card pad pfr-base">
        <div className="pf-card-h"><b>Preço da instância</b><small>mensalidade de cada número de WhatsApp, na cobrança do Brasil (Pix e cartão pela Asaas)</small></div>
        <div className="pfr-base-row">
          <label className="pfp-f pfr-price">
            <span>Preço por instância (R$)</span>
            <div className="pfr-money"><i>R$</i><input className="input" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} data-testid="pf-price-input" /></div>
          </label>
          <button type="button" className="btn primary" disabled={!changed || busy || !(typed >= data.minUnit)} onClick={() => setConfirm(typed)} data-testid="pf-price-save">Salvar preço</button>
          {data.custom && <button type="button" className="btn ghost" disabled={busy} onClick={() => setConfirm(data.envDefault)} data-testid="pf-price-reset">Voltar ao padrão ({money(data.envDefault)})</button>}
        </div>
        <small className="faint">
          {data.custom && data.updatedAt ? `Definido por ${data.updatedBy ?? '—'} em ${dt(data.updatedAt)}. ` : `Padrão do servidor (INSTANCE_PRICE_BRL). `}
          Mínimo {money(data.minUnit)} (limite da Asaas). A cobrança internacional (Paddle, em dólar) segue o preço cadastrado na Paddle.
        </small>
      </div>

      <div className="card pad">
        <div className="pfr-head">
          <div className="pf-card-h"><b>Promoções</b><small>sem cupom, valem sozinhas para quem assinar no período; com cupom, só para quem digitar o código. Não se somam: o cliente fica com a mais barata</small></div>
          <button type="button" className="btn primary" onClick={() => setEdit('new')} data-testid="pf-promo-new"><Icon name="plus" size={14} />Nova promoção</button>
        </div>
        {data.promotions.length === 0 ? (
          <div className="pf-empty"><Icon name="tag" size={22} /><b>Nenhuma promoção</b><span>Crie uma para oferecer preço especial, desconto ou cupom.</span></div>
        ) : (
          <div className="pfr-list">
            {data.promotions.map((p) => (
              <button type="button" key={p.id} className="pfr-item" onClick={() => setEdit(p)} data-testid="pf-promo-row">
                <div className="pfr-item-main">
                  <div className="pfr-item-top">
                    <b>{p.name}</b>
                    <span className={cx('pill', STATE[p.state][1])} data-testid="pf-promo-state">{STATE[p.state][0]}</span>
                    {p.code ? <span className="pfr-code"><Icon name="tag" size={12} />{p.code}</span> : <span className="pfr-auto">automática</span>}
                  </div>
                  <small>
                    {p.discountType === 'fixed_price' ? <>Preço fixo: <b>{money(p.unitPrice)}</b>/instância</> : <>{discountText(p)} → <b>{money(p.unitPrice)}</b>/instância</>}, {durationText(p.durationMonths)}
                    {(p.minInstances || p.maxInstances) && ` · ${p.minInstances ? `a partir de ${p.minInstances}` : ''}${p.minInstances && p.maxInstances ? ' e ' : ''}${p.maxInstances ? `até ${p.maxInstances}` : ''} instâncias`}
                  </small>
                  <small className="faint">
                    {p.startsAt || p.endsAt ? `${p.startsAt ? `de ${dt(p.startsAt)}` : 'desde já'} ${p.endsAt ? `até ${dt(p.endsAt)}` : 'sem data para acabar'}` : 'sem datas'}
                  </small>
                </div>
                <div className="pfr-item-nums">
                  <span><b>{num(p.redemptions)}</b>{p.maxRedemptions !== null ? ` de ${num(p.maxRedemptions)}` : ''} usaram</span>
                  <span><b>{num(p.activeSubscribers)}</b> pagando com ela</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {confirm !== null && (
        <Modal title="Mudar o preço da instância" icon="dollar" onClose={() => setConfirm(null)} footer={<>
          <button type="button" className="btn ghost" onClick={() => setConfirm(null)}>Cancelar</button>
          <button type="button" className="btn primary" disabled={busy} onClick={() => void savePrice(confirm === data.envDefault && data.custom ? null : confirm)} data-testid="pf-price-confirm">{busy ? 'Salvando…' : 'Confirmar'}</button>
        </>}>
          <p>De <b>{money(data.basePrice)}</b> para <b>{money(confirm)}</b> por instância.</p>
          <ul className="pfr-ul">
            <li>Vale na hora para quem assinar a partir de agora.</li>
            <li><b>{num(data.renewing)} {data.renewing === 1 ? 'assinatura ativa muda' : 'assinaturas ativas mudam'}</b> a partir da próxima mensalidade (a do mês atual, já paga, não muda).</li>
            <li>Quem assinou com promoção de preço fixo continua pagando o preço da promoção.</li>
            {data.pixAutoRenewing > 0 && <li><b>{num(data.pixAutoRenewing)} {data.pixAutoRenewing === 1 ? 'cliente paga' : 'clientes pagam'} por Pix Automático:</b> mudar o valor exige uma nova autorização. A Asaas troca a assinatura dele, e o débito automático volta quando ele pagar a próxima mensalidade pelo QR Code e autorizar de novo no banco.</li>}
          </ul>
        </Modal>
      )}
      {edit && <PromoModal promo={edit === 'new' ? null : edit} base={data.basePrice} minUnit={data.minUnit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void load(); onChanged?.(); }} />}
    </div>
  );
}

/* ------------------------------------------------------------------ criar / editar promoção */

function PromoModal({ promo, base, minUnit, onClose, onSaved }: { promo: Promo | null; base: number; minUnit: number; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState(() => ({
    name: promo?.name ?? '',
    description: promo?.description ?? '',
    active: promo?.active ?? true,
    useCode: !!promo?.code,
    code: promo?.code ?? '',
    discountType: (promo?.discountType ?? 'fixed_price') as DiscountType,
    discountValue: promo ? fmtNum(promo.discountValue) : '',
    forever: promo ? promo.durationMonths === null : true,
    durationMonths: String(promo?.durationMonths ?? 3),
    startsAt: toLocal(promo?.startsAt ?? null),
    endsAt: toLocal(promo?.endsAt ?? null),
    limit: promo?.maxRedemptions !== null && promo?.maxRedemptions !== undefined,
    maxRedemptions: String(promo?.maxRedemptions ?? 100),
    minInstances: promo?.minInstances ? String(promo.minInstances) : '',
    maxInstances: promo?.maxInstances ? String(promo.maxInstances) : '',
  }));
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const value = parseMoney(f.discountValue);
  const unit = !Number.isFinite(value) || value <= 0 ? null
    : Math.max(minUnit, Math.round((f.discountType === 'fixed_price' ? value : f.discountType === 'percent' ? base * (1 - Math.min(100, value) / 100) : base - value) * 100) / 100);
  const intOrNull = (s: string) => (s.trim() ? Math.round(Number(s)) : null);

  async function save() {
    setBusy(true);
    try {
      const body = {
        name: f.name, description: f.description || null, active: f.active, code: f.useCode ? f.code : null,
        discountType: f.discountType, discountValue: value,
        durationMonths: f.forever ? null : intOrNull(f.durationMonths),
        startsAt: fromLocal(f.startsAt), endsAt: fromLocal(f.endsAt),
        maxRedemptions: f.limit ? intOrNull(f.maxRedemptions) : null,
        minInstances: intOrNull(f.minInstances), maxInstances: intOrNull(f.maxInstances),
      };
      if (promo) await api.put(`/platform/promotions/${promo.id}`, body);
      else await api.post('/platform/promotions', body);
      toast(promo ? 'Promoção salva.' : 'Promoção criada.');
      onSaved();
    } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  }
  async function remove() {
    if (!promo) return;
    setBusy(true);
    try { await api.del(`/platform/promotions/${promo.id}`); toast('Promoção apagada.'); onSaved(); } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <Modal title={promo ? 'Editar promoção' : 'Nova promoção'} icon="tag" width={620} onClose={onClose} footer={<>
      {promo && (del
        ? <button type="button" className="btn danger" disabled={busy} onClick={() => void remove()} data-testid="pf-promo-delete-confirm">Apagar mesmo</button>
        : <button type="button" className="btn ghost" onClick={() => setDel(true)} data-testid="pf-promo-delete">Apagar</button>)}
      <span className="spacer" />
      <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
      <button type="button" className="btn primary" disabled={busy || !f.name.trim() || unit === null} onClick={() => void save()} data-testid="pf-promo-save">{busy ? 'Salvando…' : 'Salvar'}</button>
    </>}>
      <div className="pfr-form">
        {del && <div className="pfr-warn">Quem já assinou com esta promoção continua com o desconto que pegou. Ela só deixa de valer para assinaturas novas.</div>}
        <label className="pfp-f"><span>Nome</span><input className="input" value={f.name} maxLength={80} placeholder="Ex.: Promoção de lançamento" onChange={(e) => set('name', e.target.value)} data-testid="pf-promo-name" /></label>
        <label className="pfp-f"><span>Texto para o cliente (opcional)</span><input className="input" value={f.description} maxLength={200} placeholder="Ex.: Preço especial para os primeiros clientes" onChange={(e) => set('description', e.target.value)} data-testid="pf-promo-desc" /></label>

        <div className="pfr-row">
          <label className="pfp-f"><span>Tipo de desconto</span>
            <select className="input" value={f.discountType} onChange={(e) => set('discountType', e.target.value as DiscountType)} data-testid="pf-promo-type">
              {(Object.keys(TYPE_LABEL) as DiscountType[]).map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
            </select>
          </label>
          <label className="pfp-f"><span>{f.discountType === 'percent' ? 'Desconto (%)' : f.discountType === 'fixed_price' ? 'Preço da instância (R$)' : 'Desconto por instância (R$)'}</span>
            <input className="input" inputMode="decimal" value={f.discountValue} placeholder={f.discountType === 'percent' ? '30' : '89,90'} onChange={(e) => set('discountValue', e.target.value)} data-testid="pf-promo-value" />
          </label>
        </div>
        <div className="pfr-preview" data-testid="pf-promo-preview">{unit === null ? 'Informe o desconto.' : <>Instância sai por <b>{money(unit)}</b> (preço normal {money(base)})</>}</div>

        <div className="pfr-row">
          <label className="pfp-f"><span>Por quanto tempo</span>
            <select className="input" value={f.forever ? 'forever' : 'months'} onChange={(e) => set('forever', e.target.value === 'forever')} data-testid="pf-promo-duration">
              <option value="forever">Enquanto continuar assinando</option>
              <option value="months">Só nas primeiras mensalidades</option>
            </select>
          </label>
          {!f.forever && <label className="pfp-f"><span>Quantas mensalidades</span><input className="input" type="number" min={1} max={120} value={f.durationMonths} onChange={(e) => set('durationMonths', e.target.value)} data-testid="pf-promo-months" /></label>}
        </div>

        <div className="pfr-row">
          <label className="pfp-f"><span>Como o cliente pega</span>
            <select className="input" value={f.useCode ? 'code' : 'auto'} onChange={(e) => set('useCode', e.target.value === 'code')} data-testid="pf-promo-how">
              <option value="auto">Automática (todo mundo que assinar)</option>
              <option value="code">Com cupom</option>
            </select>
          </label>
          {f.useCode && <label className="pfp-f"><span>Cupom</span><input className="input" value={f.code} maxLength={30} placeholder="LANCAMENTO" onChange={(e) => set('code', e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))} data-testid="pf-promo-code" /></label>}
        </div>

        <div className="pfr-row">
          <label className="pfp-f"><span>Começa (opcional)</span><input className="input" type="datetime-local" value={f.startsAt} onChange={(e) => set('startsAt', e.target.value)} data-testid="pf-promo-start" /></label>
          <label className="pfp-f"><span>Termina (opcional)</span><input className="input" type="datetime-local" value={f.endsAt} onChange={(e) => set('endsAt', e.target.value)} data-testid="pf-promo-end" /></label>
        </div>

        <div className="pfr-row">
          <label className="pfp-f"><span>Vagas</span>
            <select className="input" value={f.limit ? 'limit' : 'free'} onChange={(e) => set('limit', e.target.value === 'limit')} data-testid="pf-promo-limit">
              <option value="free">Sem limite</option>
              <option value="limit">Limitar quantas empresas pegam</option>
            </select>
          </label>
          {f.limit && <label className="pfp-f"><span>Quantas empresas</span><input className="input" type="number" min={1} value={f.maxRedemptions} onChange={(e) => set('maxRedemptions', e.target.value)} data-testid="pf-promo-max" /></label>}
        </div>

        <div className="pfr-row">
          <label className="pfp-f"><span>Mínimo de instâncias (opcional)</span><input className="input" type="number" min={1} max={100} value={f.minInstances} onChange={(e) => set('minInstances', e.target.value)} data-testid="pf-promo-min-inst" /></label>
          <label className="pfp-f"><span>Máximo de instâncias (opcional)</span><input className="input" type="number" min={1} max={100} value={f.maxInstances} onChange={(e) => set('maxInstances', e.target.value)} data-testid="pf-promo-max-inst" /></label>
        </div>

        <label className="pfr-check"><input type="checkbox" checked={f.active} onChange={(e) => set('active', e.target.checked)} data-testid="pf-promo-active" /><span>Promoção ligada</span></label>
        {promo && <small className="faint">Mudanças valem para quem assinar daqui para frente. Quem já assinou fica com os termos que pegou.</small>}
      </div>
    </Modal>
  );
}

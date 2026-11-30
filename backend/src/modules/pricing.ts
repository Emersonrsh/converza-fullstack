/**
 * Preço da instância (Brasil) e promoções, configurados no Painel da plataforma.
 *
 * - Preço base: o do painel; sem valor lá, INSTANCE_PRICE_BRL (plans.ts).
 * - Promoção: sem código vale sozinha para quem assinar no período; com código é cupom.
 *   Quem assina guarda uma cópia dos termos (mudar ou apagar a promoção não muda quem já assinou).
 * - A cobrança internacional (Paddle, em dólar) segue o preço do catálogo da Paddle.
 */
import { and, eq, sql } from 'drizzle-orm';
import { db, schema } from '../db';
import { AppError } from '../utils/http';
import { PRICING } from './plans';

export type DiscountType = 'fixed_price' | 'percent' | 'amount_off';
export type PromoRow = typeof schema.promotions.$inferSelect;
type SubLike = Pick<typeof schema.subscriptions.$inferSelect, 'promoType' | 'promoValue' | 'promoMonthsLeft'>;

/** A Asaas não aceita cobrança abaixo disso: nenhuma instância sai mais barata. */
export const MIN_UNIT_BRL = 5;
const r2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------ preço base */

let cache: { at: number; value: number } | null = null;

/** Preço base da instância em reais (painel > INSTANCE_PRICE_BRL). */
export async function basePriceBRL(): Promise<number> {
  if (cache && Date.now() - cache.at < 10_000) return cache.value;
  const [row] = await db.select({ v: schema.pricingSettings.instancePriceBRL }).from(schema.pricingSettings).where(eq(schema.pricingSettings.id, 1)).limit(1);
  const v = row?.v !== null && row?.v !== undefined ? Number(row.v) : NaN;
  const value = Number.isFinite(v) && v > 0 ? v : PRICING.instanceBRL;
  cache = { at: Date.now(), value };
  return value;
}

export async function setBasePriceBRL(value: number | null, by: string) {
  await db.insert(schema.pricingSettings).values({ id: 1, instancePriceBRL: value === null ? null : value.toFixed(2), updatedBy: by, updatedAt: new Date() })
    .onConflictDoUpdate({ target: schema.pricingSettings.id, set: { instancePriceBRL: value === null ? null : value.toFixed(2), updatedBy: by, updatedAt: new Date() } });
  cache = null;
}

/* ------------------------------------------------------------ desconto */

/** Preço da instância com um desconto aplicado (nunca abaixo do mínimo da Asaas). */
export function discounted(base: number, type: string | null | undefined, value: number | string | null | undefined): number {
  const v = Number(value ?? 0);
  let p = base;
  if (type === 'fixed_price') p = v;
  else if (type === 'percent') p = base * (1 - Math.min(100, Math.max(0, v)) / 100);
  else if (type === 'amount_off') p = base - v;
  return r2(Math.max(MIN_UNIT_BRL, p));
}

/** A promoção desta assinatura ainda vale na próxima mensalidade? */
export function promoOn(sub: SubLike) {
  return !!sub.promoType && (sub.promoMonthsLeft === null || sub.promoMonthsLeft > 0);
}

/** Preço da instância para esta assinatura (com a promoção dela, se ainda valer). */
export async function unitPriceFor(sub: SubLike): Promise<number> {
  const base = await basePriceBRL();
  return promoOn(sub) ? discounted(base, sub.promoType, sub.promoValue) : base;
}

export async function monthlyFor(sub: SubLike, instances: number): Promise<number> {
  return r2(instances * (await unitPriceFor(sub)));
}

/* ------------------------------------------------------------ escolher a promoção */

/** Por que esta promoção não vale agora para esta quantidade (null = vale). */
export function promoBlock(p: PromoRow, instances: number | null, now = new Date()): string | null {
  if (!p.active) return 'Esta promoção não está ativa.';
  if (p.startsAt && p.startsAt > now) return 'Esta promoção ainda não começou.';
  if (p.endsAt && p.endsAt <= now) return 'Esta promoção já terminou.';
  if (p.maxRedemptions !== null && p.redemptions >= p.maxRedemptions) return 'As vagas desta promoção acabaram.';
  if (instances !== null && p.minInstances !== null && instances < p.minInstances) return `Esta promoção vale a partir de ${p.minInstances} instâncias.`;
  if (instances !== null && p.maxInstances !== null && instances > p.maxInstances) return `Esta promoção vale até ${p.maxInstances} instâncias.`;
  return null;
}

export interface PromoOffer {
  id: string; name: string; description: string | null; code: string | null;
  discountType: DiscountType; discountValue: number; durationMonths: number | null;
  endsAt: Date | null; minInstances: number | null; maxInstances: number | null;
  unitPrice: number; basePrice: number; spotsLeft: number | null;
}

export async function offerOf(p: PromoRow): Promise<PromoOffer> {
  const base = await basePriceBRL();
  return {
    id: p.id, name: p.name, description: p.description, code: p.code, discountType: p.discountType as DiscountType,
    discountValue: Number(p.discountValue), durationMonths: p.durationMonths, endsAt: p.endsAt,
    minInstances: p.minInstances, maxInstances: p.maxInstances,
    unitPrice: discounted(base, p.discountType, p.discountValue), basePrice: base,
    spotsLeft: p.maxRedemptions === null ? null : Math.max(0, p.maxRedemptions - p.redemptions),
  };
}

/** A melhor promoção automática (sem código) valendo agora. `instances` null = qualquer quantidade. */
export async function bestAutomatic(instances: number | null): Promise<PromoRow | null> {
  const list = await db.select().from(schema.promotions).where(and(eq(schema.promotions.active, true), sql`${schema.promotions.code} is null`));
  const base = await basePriceBRL();
  const ok = list.filter((p) => !promoBlock(p, instances));
  ok.sort((a, b) => discounted(base, a.discountType, a.discountValue) - discounted(base, b.discountType, b.discountValue));
  return ok[0] ?? null;
}

/** Cupom digitado pelo cliente (erro com o motivo quando não vale). */
export async function promoByCode(code: string, instances: number | null): Promise<PromoRow> {
  const c = code.trim();
  const [p] = c ? await db.select().from(schema.promotions).where(sql`upper(${schema.promotions.code}) = upper(${c})`).limit(1) : [];
  if (!p) throw new AppError(422, 'Cupom não encontrado. Confira o código.', { code: 'coupon_invalid' });
  const why = promoBlock(p, instances);
  if (why) throw new AppError(422, why, { code: 'coupon_unavailable' });
  return p;
}

/** A promoção que vale para uma assinatura nova: o cupom (se digitado) ou a melhor automática. */
export async function promoForCheckout(instances: number, coupon?: string | null): Promise<PromoRow | null> {
  const auto = await bestAutomatic(instances);
  if (!coupon || !coupon.trim()) return auto;
  const byCode = await promoByCode(coupon, instances);
  if (!auto) return byCode;
  // não acumula: fica a que sai mais barata para o cliente
  const base = await basePriceBRL();
  return discounted(base, auto.discountType, auto.discountValue) < discounted(base, byCode.discountType, byCode.discountValue) ? auto : byCode;
}

/** Campos da assinatura com os termos da promoção (ou vazios, sem promoção). */
export function promoFields(p: PromoRow | null) {
  return p
    ? { promotionId: p.id, promoName: p.name, promoType: p.discountType, promoValue: p.discountValue, promoMonthsLeft: p.durationMonths, promoCounted: false }
    : { promotionId: null, promoName: null, promoType: null, promoValue: null, promoMonthsLeft: null, promoCounted: false };
}

/** Primeiro pagamento com a promoção: ocupa uma vaga (uma vez só). */
export async function countRedemption(accountId: string, promotionId: string) {
  const [claimed] = await db.update(schema.subscriptions).set({ promoCounted: true })
    .where(and(eq(schema.subscriptions.accountId, accountId), eq(schema.subscriptions.promoCounted, false))).returning({ id: schema.subscriptions.id });
  if (claimed) await db.update(schema.promotions).set({ redemptions: sql`${schema.promotions.redemptions} + 1` }).where(eq(schema.promotions.id, promotionId));
}

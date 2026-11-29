import { useNavigate } from 'react-router-dom';
import { Icon } from '../icons';

const LABEL = 'Promoção de lançamento: instâncias a partir de R$ 89,90';

/**
 * Banner da promoção no topo do dashboard.
 * No PC é montado em HTML/SVG (nítido em qualquer resolução e sempre na largura toda);
 * só o notebook é imagem. No celular usa a arte vertical pronta.
 */
export function PromoBanner({ onClose }: { onClose: () => void }) {
  const nav = useNavigate();
  return (
    <section className="promo-banner" data-testid="promo-banner">
      <button type="button" className="pb-x" onClick={onClose} aria-label="Fechar"><Icon name="close" size={14} /></button>
      <a href="/billing" onClick={(e) => { e.preventDefault(); nav('/billing'); }} aria-label={LABEL}>
        <div className="pbx" aria-hidden="true">
          <svg className="pbx-lines" viewBox="0 0 1000 125" preserveAspectRatio="none">
            <defs>
              <filter id="pbxGlow" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="2.2" /></filter>
              <linearGradient id="pbxFadeL" x1="0" x2="1"><stop offset="0" stopColor="#3ff5d2" /><stop offset="1" stopColor="#3ff5d2" stopOpacity="0" /></linearGradient>
              <linearGradient id="pbxFadeR" x1="1" x2="0"><stop offset="0" stopColor="#3ff5d2" /><stop offset="1" stopColor="#3ff5d2" stopOpacity="0" /></linearGradient>
            </defs>
            <g filter="url(#pbxGlow)" opacity=".75">
              <path d="M0 52 C 70 18, 180 4, 330 0" stroke="url(#pbxFadeL)" strokeWidth="5" fill="none" vectorEffect="non-scaling-stroke" />
              <path d="M560 125 C 760 118, 900 96, 1000 58" stroke="url(#pbxFadeR)" strokeWidth="5" fill="none" vectorEffect="non-scaling-stroke" />
            </g>
            <path d="M0 52 C 70 18, 180 4, 330 0" stroke="url(#pbxFadeL)" strokeWidth="2" fill="none" vectorEffect="non-scaling-stroke" />
            <path d="M0 70 C 90 34, 200 16, 300 10" stroke="url(#pbxFadeL)" strokeWidth="1" fill="none" opacity=".45" vectorEffect="non-scaling-stroke" />
            <path d="M560 125 C 760 118, 900 96, 1000 58" stroke="url(#pbxFadeR)" strokeWidth="2" fill="none" vectorEffect="non-scaling-stroke" />
            <path d="M640 125 C 820 116, 930 100, 1000 78" stroke="url(#pbxFadeR)" strokeWidth="1" fill="none" opacity=".45" vectorEffect="non-scaling-stroke" />
          </svg>

          <div className="pbx-brand">
            <img src="/logo.png" alt="" />
            <div><b>CONVERZA</b><small>VENDAS NO AUTOMÁTICO</small></div>
          </div>

          <div className="pbx-feats">
            <div className="pbx-feat">
              <svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" /></svg>
              <span>Automação<br />de vendas</span>
            </div>
            <div className="pbx-feat">
              <svg viewBox="0 0 24 24"><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5" /><path d="m3 16 9 5 9-5" /></svg>
              <span>Múltiplas<br />instâncias</span>
            </div>
            <div className="pbx-feat">
              <svg viewBox="0 0 24 24"><path d="M5 20v-6M10 20V10M15 20v-8M20 20V4" /></svg>
              <span>Mais<br />resultados</span>
            </div>
          </div>

          <div className="pbx-sep" />

          <div className="pbx-offer">
            <span className="pbx-pill">
              <svg viewBox="0 0 24 24"><path d="M14.5 3.5c3-1 5.5-1 6-.5s.5 3-.5 6l-6.5 6.5-5-5 6-7Z" /><circle cx="15.5" cy="8.5" r="1.6" /><path d="M8.5 10.5 5 10l-2 2.5 4.5 1M13.5 15.5l.5 3.5-2.5 2-1-4.5M6.5 17.5 4 20" /></svg>
              PROMOÇÃO DE LANÇAMENTO
            </span>
            <span className="pbx-lead">Instâncias a partir de</span>
            <span className="pbx-price"><span className="cur">R$</span><span className="int">89</span><span className="dec">,90</span></span>
            <svg className="pbx-arc" viewBox="0 0 400 24" preserveAspectRatio="none"><path d="M4 20 C 120 2, 280 2, 396 12" /></svg>
          </div>

          <img className="pbx-laptop" src="/banners/promo-laptop.webp" width={992} height={640} alt="" />
        </div>
        <img className="pbx-mobile" src="/banners/promo-mobile.webp" width={1672} height={941} alt={LABEL} />
      </a>
    </section>
  );
}

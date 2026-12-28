import { documentReferenceProfiles, documentStockMm, referenceSeriesLabel, documentReferenceNote, documentPanelDetails, documentAccessoryRows } from "../lib/document-reference";
import React from "react";
import { quoteGlassEstimates } from "../lib/glass-order";

const fmt = (v: number) => v.toLocaleString("tr-TR", { maximumFractionDigits: 3 });
const systemLabels: Record<string, string> = { katlanir: "Katlanır", surme: "Sürme", giyotin: "Giyotin", isicamli: "Isıcamlı" };

const calculationMethod = <p>Teklifte girilen ölçü mm olarak gösterilir, kayıt cm olarak saklanır. Seçilmiş birebir belge referansı dışında yalnızca ön hesap kullanılır. Uygun Gio-Safe yapılandırması dokuz Winnice örneğinden kalibre edilmiş tahmindir; diğer sistemler eşit bölmeli genel tahmindir.</p>;

// Compact wizard mode has a single disclosure containing every technical detail.
// The default mode preserves the full glass-order reference layout.
function MeasureDetail({ compact, title, children }: { compact: boolean; title: string; children: React.ReactNode }) {
  return compact
    ? <div className="ml-measure-detail-block"><strong>{title}</strong>{children}</div>
    : <details className="ml-measure-profiles"><summary>{title}</summary>{children}</details>;
}

export function GlassMeasurementGuide({ items, allowanceMm, compact = false }: { items: unknown; allowanceMm: number; compact?: boolean }) {
  const estimates = quoteGlassEstimates(items, allowanceMm);
  if (!estimates.length) return null;
  return <section className={`ml-measure-guide${compact ? " ml-measure-guide-compact" : ""}`} aria-label="Tahmini cam ölçüsü ve hesaplama">
    <header><strong>{compact ? "Cam ölçüleri" : "Cam ölçüsü nasıl hesaplanıyor?"}</strong><span className="ml-measure-tag">TAHMİNİ · ÜRETİM ÖLÇÜSÜ DEĞİL</span></header>
    {!compact && <MeasureDetail compact={false} title="ⓘ Hesaplama yöntemi">{calculationMethod}</MeasureDetail>}
    {estimates.map(({item, cut, copies, valid, reason, reference, calibrated, rows}, index) => {
      const title = `${item.facadeName || `Cephe ${index + 1}`} · ${item.seriesName || systemLabels[cut.type] || (cut.type ? "Bilinmeyen sistem" : "Eski kayıt / sistem belirtilmemiş")}`;
      if (!valid) return <article key={index} className="ml-measure-item"><strong>{title}</strong><p role="status" className="ml-measure-error">{reason} Otomatik aktarım yapılamaz.</p></article>;
      const special = Boolean(reference || calibrated);
      const outsideRange = calibrated && !calibrated.insideObservedRange;
      const unknownRemainder = calibrated && !calibrated.remainderObserved;
      const missingType = !special && !cut.type;
      const angled = !special && Number(item.angleDeg) !== 0 && Number.isFinite(Number(item.angleDeg));
      const warnings = [
        outsideRange && "Gözlenen ölçü aralığı dışında.",
        unknownRemainder && "Kanat yuvarlama durumu doğrulanmadı.",
        missingType && "Sistem türü yok; dikey kanat varsayımı.",
        angled && `Köşe açısı ${item.angleDeg}°: köşe bağlantısı/açılı cam düşümü hesaba dahil değil.`,
        reference ? "Üretim öncesi onay gerekir." : "Üretici/usta teyidi zorunlu.",
      ].filter(Boolean).join(" ");
      const total = <div className="ml-measure-result">Toplam {fmt(rows.reduce((n,row)=>n+row.quantity,0))} cam · {fmt(Math.round(rows.reduce((n,row)=>n+row.widthMm*row.heightMm*row.quantity/1000000,0)*100)/100)} m²</div>;
      const diagram = special ? (cut.horizontal ? <svg className="ml-measure-diagram" viewBox="0 0 340 225" role="img" aria-label={`Gio-Safe ${reference?"belge referansı":"tahmini şema"}: ${cut.width} × ${cut.height} mm`}>
            {[rows[0],rows[rows.length===2?0:1],rows[rows.length-1]].map((row, i) => <g key={i}>
              <rect x="45" y={26 + 57*i} width="250" height="55" rx="3" fill="var(--cf-accent-well)" stroke="var(--cf-accent)" strokeWidth="2"/>
              <text x="170" y={45+57*i} textAnchor="middle" fill="var(--cf-text)" fontSize="11">{["ÜST", "ORTA", "ALT AÇILIR"][i]}</text>
              <text x="170" y={64+57*i} textAnchor="middle" fill="var(--cf-accent)" fontSize="13" fontWeight="bold">{row.widthMm} × {row.heightMm} mm</text>
            </g>)}
            <text x="170" y="15" textAnchor="middle" fill="var(--cf-text)" fontSize="12">{fmt(cut.width)} mm</text>
            <text transform="translate(18 108) rotate(-90)" textAnchor="middle" fill="var(--cf-text)" fontSize="12">{fmt(cut.height)} mm</text>
            <text x="170" y="218" textAnchor="middle" fill="var(--cf-muted)" fontSize="11">{reference?"Belge örneği":"Kalibre edilmiş tahmin"} · şematik</text>
          </svg> : <svg className="ml-measure-diagram" viewBox="0 0 340 225" role="img" aria-label={`${cut.panels} dikey kanat`}>
            <text x="170" y="15" textAnchor="middle" fill="var(--cf-text)" fontSize="12">{fmt(cut.width)} mm</text>
            <text transform="translate(18 108) rotate(-90)" textAnchor="middle" fill="var(--cf-text)" fontSize="12">{fmt(cut.height)} mm</text>
            {Array.from({length:cut.panels},(_,i)=><g key={i}><rect x={38+264*i/cut.panels} y="30" width={264/cut.panels-2} height="162" rx="3" fill="var(--cf-accent-well)" stroke="var(--cf-accent)" strokeWidth="2"/><text x={38+264*(i+.5)/cut.panels} y="100" textAnchor="middle" fill="var(--cf-text)" fontSize="11">K{i+1}</text><text x={38+264*(i+.5)/cut.panels} y="120" textAnchor="middle" fontSize="10" fill="var(--cf-accent)">{rows[0].widthMm}</text><text x={38+264*(i+.5)/cut.panels} y="135" textAnchor="middle" fontSize="10" fill="var(--cf-accent)">×{rows[0].heightMm}</text></g>)}
            <text x="170" y="218" textAnchor="middle" fill="var(--cf-muted)" fontSize="11">Belge örneği · şematik</text>
          </svg>) : (<svg className="ml-measure-diagram" viewBox="0 0 340 225" role="img" aria-label={`Şematik cephe: ${fmt(cut.width)} mm en, ${fmt(cut.height)} mm boy, ${cut.panels} ${cut.horizontal ? "yatay cam" : "dikey kanat"}`}>
            <rect x="48" y="36" width="244" height="151" rx="3" fill="var(--cf-accent-well)" stroke="var(--cf-accent)" strokeWidth="2"/>
            {Array.from({length: Math.min(cut.panels, 14) - 1}, (_, i) => cut.horizontal
              ? <line key={i} x1="48" x2="292" y1={36+151*(i+1)/Math.min(cut.panels,14)} y2={36+151*(i+1)/Math.min(cut.panels,14)} stroke="var(--cf-accent)" strokeWidth="2"/>
              : <line key={i} y1="36" y2="187" x1={48+244*(i+1)/Math.min(cut.panels,14)} x2={48+244*(i+1)/Math.min(cut.panels,14)} stroke="var(--cf-accent)" strokeWidth="2"/>)}
            <path d="M48 26V16H292V26 M38 36H28V187H38" fill="none" stroke="var(--cf-muted)" strokeWidth="1.5"/>
            <text x="170" y="12" textAnchor="middle" fill="var(--cf-text)" fontSize="12">{fmt(cut.width)} mm</text>
            <text transform="translate(17 111) rotate(-90)" textAnchor="middle" fill="var(--cf-text)" fontSize="12">{fmt(cut.height)} mm</text>
            <text x="170" y="207" textAnchor="middle" fill="var(--cf-muted)" fontSize="11">{cut.panels > 14 ? `${cut.panels} cam (kısaltılmış şema)` : `${cut.panels} ${cut.horizontal ? "yatay cam" : "dikey kanat"}`} · ölçekli değil</text>
          </svg>);
      const deduction = <MeasureDetail compact={compact} title="ⓘ Ölçü düşümü ve hesaplama detayı">{special ? (cut.horizontal ? <p><b>{reference?"Belgedeki gözlenen en farkı:":"Örneklerden çıkarılan tahmini en farkı:"}</b> {fmt(cut.width)} − {rows[0].widthMm} = {cut.width-rows[0].widthMm} mm; alt açılır kanatta {fmt(cut.width)} − {rows[rows.length-1].widthMm} = {cut.width-rows[rows.length-1].widthMm} mm. Üç cam boyu toplamı {fmt(rows.reduce((n,row)=>n+row.heightMm*row.quantity/copies,0))} mm; dış yükseklik farkı {fmt(cut.height-rows.reduce((n,row)=>n+row.heightMm*row.quantity/copies,0))} mm.</p> : <p><b>Gözlenen düşüm:</b> {fmt(cut.width)} ÷ {cut.panels} − {fmt(rows[0].widthMm)} = {fmt(cut.width/cut.panels-rows[0].widthMm)} mm en farkı; {fmt(cut.height)} − {rows[0].heightMm} = {fmt(cut.height-rows[0].heightMm)} mm boy farkı. Bunlar yalnızca belge ölçülerinin karşılaştırmasıdır.</p>) : <><p><b>En:</b> {fmt(cut.width/10)} cm × 10 = {fmt(cut.width)} mm<br/><b>Boy:</b> {fmt(cut.height/10)} cm × 10 = {fmt(cut.height)} mm</p>
            <p>{cut.horizontal ? "Giyotin: yükseklik" : "Dikey kanat: genişlik"} {cut.panels} eşit parçaya bölünür. Atölye ayarındaki genel pay: <b>{fmt(cut.allowance)} mm</b>.</p>
            <p><b>Cam eni:</b> {fmt(cut.width)}{cut.horizontal ? "" : ` ÷ ${cut.panels}`} = {fmt(cut.widthBase)} − {fmt(cut.widthDeduction)} → <b>{fmt(cut.widthMm)} mm</b><br/>
              <b>Cam boyu:</b> {fmt(cut.height)}{cut.horizontal ? ` ÷ ${cut.panels}` : ""} = {fmt(cut.heightBase)} − {fmt(cut.heightDeduction)} → <b>{fmt(cut.heightMm)} mm</b></p>
            <p>Sonuç en yakın tam mm'ye yuvarlanır. Bölünen eksenden 1 × pay; diğer eksenden 2 × pay düşülür. Pay, doğrulanmış cam/profil kataloğu ölçüsü değildir.</p></>}</MeasureDetail>;
      const source = special ? <MeasureDetail compact={compact} title="ⓘ Kaynak ve kapsam"><p>{reference?"Bu ölçüler aynı ebatlı belgeden aynen alınmıştır; genel 20 mm pay eklenmez. Üretim öncesi onay gerekir.":calibrated?.warning}</p>{reference && <p>{documentReferenceNote(item)}</p>}</MeasureDetail> : null;
      const profiles = special ? <MeasureDetail compact={compact} title={`${reference?"Belgeden alınan":"Örneklerden tahmin edilen"} profil listesi (${(reference?documentReferenceProfiles(item):calibrated?.profiles||[]).length} kalem)`}><div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr><th className="text-left p-1">Kod / Profil</th><th className="text-right p-1">Kesim (mm)</th><th className="text-right p-1">Adet</th><th className="text-right p-1">Stok boyu</th></tr></thead><tbody>
          {(reference?documentReferenceProfiles(item):calibrated?.profiles||[]).map(([code,name,mm,perSystem])=><tr key={code+name}><td className="p-1">{code} · {name}</td><td className="text-right p-1">{mm}</td><td className="text-right p-1">{perSystem*copies}</td><td className="text-right p-1">{documentStockMm(code)} mm</td></tr>)}
          </tbody></table></div><p>{reference?"Profil kesimleri yalnızca bu yapılandırmanın kullanıcı tarafından sağlanan imalat formundan alınmıştır.":"Profil kesimleri gözlenen örneklere göre tahmindir; katalog kodu/uzunluk/adet ve uç açıları ustaca teyit edilmeden kesim yapılmaz."} Stok boyları ayrı alüminyum sipariş örneğinden alınmıştır; kesim boyu değildir.</p>
        </MeasureDetail>
        : <MeasureDetail compact={compact} title="Profil düşüm detayları (eski genel tahmin)"><p>{cut.horizontal ? "Üst/alt kasa rayı" : "Üst/alt kasa"}: {fmt(cut.width)} mm × 2; {cut.horizontal ? "yan kılavuz" : "yan dikme"}: {fmt(cut.height)} mm × 2 (cephe başına).</p>
          <p>{cut.horizontal ? "Yatay kayıt/travers" : "Dikey kanat kaydı"}: {fmt(cut.horizontal ? cut.width : cut.height)} − 80 = {fmt(Math.max(0, (cut.horizontal ? cut.width : cut.height) - 80))} mm × {cut.horizontal ? cut.panels + 1 : cut.panels * 2} (cephe başına).</p>
          <p>80 mm, mevcut atölye profil tahminindeki sabit düşümdür. Üreticiye özgü onaylı birleşim payı değildir; seri kesitleri ve gerçek ölçüler kontrol edilmelidir. Cam kesim payından ayrıdır.</p>
        </MeasureDetail>;
      const panelDetails = special && documentPanelDetails(item).length>0 ? <MeasureDetail compact={compact} title="Kanat baza ve kapak yönleri">{documentPanelDetails(item).map(p=><p key={p.panel}>K{p.panel} · Baza {fmt(p.base)} mm · Sol {p.left} / Sağ {p.right}</p>)}</MeasureDetail> : null;
      const accessoryDetails = special && documentAccessoryRows(item).length>0 ? <MeasureDetail compact={compact} title="Aksesuar kontrol listesi · örnek dağılımı">{documentAccessoryRows(item).map(a=><p key={a.name}>{a.name}{a.mm?` · ${fmt(a.mm)} mm`:""} × {a.quantity}</p>)}</MeasureDetail> : null;
      const rowMath = special ? <>{rows.map(row => <p key={row.position}><b>{row.position}:</b> {fmt(row.widthMm)} × {fmt(row.heightMm)} mm · {fmt(row.quantity)} adet · {fmt(row.widthMm*row.heightMm*row.quantity/1000000)} m²</p>)}</> : <div className="ml-measure-result">{fmt(cut.widthMm)} × {fmt(cut.heightMm)} mm · {cut.panels} × {copies} = {fmt(cut.panels * copies)} adet</div>;
      return <article key={index} className="ml-measure-item">
        <strong>{title}</strong>
        {compact ? <>
          <p role="status" className="ml-measure-warning">{warnings}</p>
          {diagram}
          {!special && <p className="ml-measure-cut-size">Tahmini cam: <b>{fmt(cut.widthMm)} × {fmt(cut.heightMm)} mm</b></p>}
          {total}
          <details className="ml-measure-profiles ml-measure-all-details"><summary>Hesap detayları</summary>
            <MeasureDetail compact title="Hesaplama yöntemi">{calculationMethod}</MeasureDetail>
            {rowMath}{deduction}{source}{profiles}{panelDetails}{accessoryDetails}
          </details>
        </> : <>
          {special && <div className="ml-measure-result">{referenceSeriesLabel(item)} · {reference ? "Belge referansı" : "Winnice örnekleri · TAHMİN"} · {fmt(cut.width)} × {fmt(cut.height)} mm</div>}
          <div className="ml-measure-grid">
            {diagram}
            <div className="ml-measure-math">
              {rowMath}
              {special && total}
              {deduction}
              <small>{reference?"Belge referansı · üretim öncesi onay gerekir.":special?"Tahmini ölçü · üretici/usta teyidi zorunlu.":"Genel tahmin · üretici/usta teyidi gerekir."}</small>
              {(outsideRange || unknownRemainder) && <p className="ml-measure-error">{outsideRange && "Gözlenen ölçü aralığı dışında. "}{unknownRemainder && "Kanat yuvarlama durumu doğrulanmadı."}</p>}
              {source}
            </div>
          </div>
          {missingType && <p className="ml-measure-error">Eski kayıtta sistem türü yok: dikey kanat varsayımı gösteriliyor. Gerçek sistemi kontrol edin.</p>}
          {angled && <p className="ml-measure-error">Köşe açısı {item.angleDeg}°: köşe bağlantısı veya açılı cam düşümü hesaba dahil değildir.</p>}
          {profiles}{panelDetails}{accessoryDetails}
        </>}
      </article>;
    })}
  </section>;
}

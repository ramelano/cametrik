import { glassSupplierOrderReady, specKeyOf, type GlassOrder, type GlassSupplierPrice } from "./glass-order";
import { getGioSafeGlassRate, type GioSafeGlassRate, type GioSafePriceCatalog } from "./giosafe-price-catalog";

/** A draft-only suggestion, never an accounting or production change.
 * The catalogue's 4+12+4 rate is for this exact processed glass variant;
 * plain ısıcam, altered layers and mixed specifications never inherit it.
 * A supplier-list entry (including a conflicting or zero rate) or any
 * explicit order-local rate has priority over the catalogue suggestion. */
export function glassOrderCatalogRate(
  order: Pick<GlassOrder,"orderStatus"|"isDeleted"|"unitPriceOverride"|"lines">,
  prices: readonly GlassSupplierPrice[],
  catalog: GioSafePriceCatalog|null|undefined,
): GioSafeGlassRate|undefined {
  if(!catalog || order.isDeleted || order.orderStatus!=="draft" || order.unitPriceOverride!=null || !glassSupplierOrderReady(order))return undefined;
  const first=order.lines[0];
  if(first.glassFeature!=="4+12+4 Isıcam Temper+Rodaj" || order.lines.some(line=>line.glassColor!==first.glassColor || line.glassFeature!==first.glassFeature))return undefined;
  const key=specKeyOf(first.glassColor,first.glassFeature);
  if(prices.some(row=>!row.isDeleted && specKeyOf(row.glassColor,row.glassFeature)===key))return undefined;
  const rate=getGioSafeGlassRate(catalog,"4+12+4",first.glassColor);
  return rate&&Number.isFinite(rate.netUnitPrice)&&rate.netUnitPrice>0?rate:undefined;
}

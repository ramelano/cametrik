import { describe, expect, it } from "vitest";
import { glassOrderCatalogRate } from "../glass-order-catalog";
import { emptyGlassLine, normalizeGlassOrder, type GlassSupplierPrice } from "../glass-order";
import type { GioSafePriceCatalog } from "../giosafe-price-catalog";
const glassRate={glassType:"4+12+4",glassColor:"Füme+Şeffaf",unit:"m2" as const,sourceDate:"2026-01-01",netUnitPrice:500,vatRate:20,grossUnitPrice:600};
const catalog:GioSafePriceCatalog={version:1,currency:"TRY",sourceDate:"2026-01-01",finishes:{Eloksal:[],Bronz:[],"Antrasit Gri":[],Pres:[],RAL:[]},glass:[glassRate]};
const line=emptyGlassLine({id:"l",widthMm:1300,heightMm:800,quantity:3,glassColor:glassRate.glassColor,glassFeature:"4+12+4 Isıcam Temper+Rodaj"});
const order=normalizeGlassOrder({id:"o",orderStatus:"draft",lines:[line],unitPriceOverride:null});
const supplier:GlassSupplierPrice={id:"p",specKey:"p",label:"Test",glassColor:line.glassColor,glassFeature:line.glassFeature,pricePerM2:999};
describe("draft glass catalog rate",()=>{
  it("offers only exact color + processing for valid draft",()=>{
    expect(glassOrderCatalogRate(order,[],catalog)).toEqual(glassRate);
    expect(glassOrderCatalogRate({...order,lines:[{...line,glassColor:"Şeffaf+Füme"}]},[],catalog)).toBeUndefined();
    expect(glassOrderCatalogRate({...order,lines:[{...line,glassFeature:"4+12+4 Isıcam"}]},[],catalog)).toBeUndefined();
    expect(glassOrderCatalogRate({...order,lines:[{...line,widthMm:0}]},[],catalog)).toBeUndefined();
    expect(glassOrderCatalogRate({...order,lines:[line,{...line,id:"x",glassColor:"Şeffaf+Füme"}]},[],catalog)).toBeUndefined();
    expect(glassOrderCatalogRate(order,[],null)).toBeUndefined();
  });
  it("never overwrites an existing explicit rate, supplier price or issued record",()=>{
    expect(glassOrderCatalogRate({...order,unitPriceOverride:70},[],catalog)).toBeUndefined();
    expect(glassOrderCatalogRate({...order,unitPriceOverride:0},[],catalog)).toBeUndefined();
    expect(glassOrderCatalogRate(order,[supplier],catalog)).toBeUndefined();
    expect(glassOrderCatalogRate(order,[{...supplier,pricePerM2:0}],catalog)).toBeUndefined();
    expect(glassOrderCatalogRate(order,[supplier,{...supplier,id:"p2",pricePerM2:998}],catalog)).toBeUndefined();
    expect(glassOrderCatalogRate(order,[{...supplier,isDeleted:true}],catalog)).toEqual(glassRate);
    expect(glassOrderCatalogRate({...order,orderStatus:"ordered"},[],catalog)).toBeUndefined();
    expect(glassOrderCatalogRate({...order,isDeleted:true},[],catalog)).toBeUndefined();
    expect(order.unitPriceOverride).toBeNull();
  });
});

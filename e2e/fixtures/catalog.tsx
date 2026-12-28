import { useState } from "react";
import { createRoot } from "react-dom/client";
import { GioSafeCatalogPanel } from "../../src/components/GioSafeCatalogPanel";
import { GIOSAFE_FINISHES, type GioSafePriceCatalog } from "../../src/lib/giosafe-price-catalog";
// Synthetic data only. This fixture deliberately exercises no cloud/auth path.
const defaults:GioSafePriceCatalog={
  version:1,sourceDate:"2025-01-01",currency:"TRY",
  finishes:Object.fromEntries(GIOSAFE_FINISHES.map(f=>[f,Array.from({length:9},(_,i)=>({code:"QA-"+(i+1),name:"QA Profil "+(i+1),kind:"profile",unit:"kg",kgPerM:1,stockMm:6000,netUnitPrice:100,vatRate:20,grossUnitPrice:120}))])) as GioSafePriceCatalog["finishes"],
  accessoryMotorAllowance:{netPerSystem:1234.56,sourceDate:"2025-01-01",sourceWidthMm:2800,sourceHeightMm:2301},
  glass:[{glassType:"QA cam",glassColor:"QA renk",unit:"m2",sourceDate:"2025-01-01",netUnitPrice:600,vatRate:20,grossUnitPrice:720}],
};
function Fixture(){
  const [catalog,setCatalog]=useState<GioSafePriceCatalog>(()=>JSON.parse(sessionStorage.getItem("qa-price-catalog")||"null")||defaults);
  return <GioSafeCatalogPanel catalog={catalog} defaults={defaults} loading={false} error="" onSave={async next=>{sessionStorage.setItem("qa-price-catalog",JSON.stringify(next));setCatalog(next);return true;}} onReset={async()=>{sessionStorage.removeItem("qa-price-catalog");setCatalog(defaults);return true;}}/>;
}
createRoot(document.getElementById("root")!).render(<Fixture/>);

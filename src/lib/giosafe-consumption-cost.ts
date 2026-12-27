// Financial preview only. No production/cut or inventory object escapes this
// function. A calibrated estimate is not manufacturer confirmation.
import { calibratedGioSafeDraft } from "./giosafe-calibrated-draft";
import { GIOSAFE_REFERENCE_PROFILES, matchingGioSafeReference, type GioSafeReferenceItem } from "./giosafe-reference";
import { referenceProfileStockSpec } from "./giosafe-materials";
import { optimizeProfileCuts } from "./cutting";
import { manualCutListStatus } from "./manual-cut-list";
import type { MaterialConsumption } from "./reference-material-report";

export type GioSafeConsumptionSettings = {kerfMm?:number;trimTotalMm?:number;maxScrapLengthMm?:number;allowShortHeightExtrapolation?:boolean};
export type GioSafeConsumption = MaterialConsumption & {source:"giosafe-calibrated"|"giosafe-extrapolated";exteriorM2:number;systems:number;facades:number};
const MAX_SYSTEMS = 500;

/** Strict default: observed 2800–3500 × 2200–2800 mm rectangle.
 * Optional financial-only extrapolation extends ONLY the lower height to
 * 2000 mm (200 mm / 9.1% below the lowest observed 2200 mm), covering the
 * user's 3000×2000 example without extending the observed width/upper limit.
 * Same construction and every other guard still apply. Not a bill of
 * materials, official cutting rule or permission to manufacture. */
export function gioSafeConsumptionPlan(items:readonly GioSafeReferenceItem[], options:GioSafeConsumptionSettings={}):GioSafeConsumption|null {
  if(!items.length||items.length>MAX_SYSTEMS)return null;
  const kerfMm=options.kerfMm??3,trimTotalMm=options.trimTotalMm??20,maxScrapLengthMm=options.maxScrapLengthMm??300;
  if(![kerfMm,trimTotalMm,maxScrapLengthMm].every(n=>Number.isFinite(n)&&n>=0)||kerfMm>20||trimTotalMm>160||maxScrapLengthMm>2000)return null;
  const grouped=new Map<string,{stockMm:number;kgPerMm:number;lengths:number[]}>();
  let glassM2=0,netKg=0,wasteKg=0,exteriorM2=0,systems=0,extrapolated=false;
  for(const item of items){
    const count=Number(item.quantity);
    if(!Number.isSafeInteger(count)||count<1||systems+count>MAX_SYSTEMS)return null;
    const draft=calibratedGioSafeDraft(item);
    if(!draft||!draft.remainderObserved||draft.profiles.length!==GIOSAFE_REFERENCE_PROFILES.length)return null;
    if(!draft.insideObservedRange){
      const w=Number(item.widthCm)*10,h=Number(item.heightCm)*10;
      if(options.allowShortHeightExtrapolation!==true||w<2800||w>3500||h<2000||h>=2200)return null;
      extrapolated=true;
    }
    // A stale or different selected document must not be silently ignored.
    if(item.glassReferenceId&&matchingGioSafeReference(item)?.id!==item.glassReferenceId)return null;
    const glassTotal=draft.glass.reduce((sum,row)=>sum+row.perSystem,0);
    if(glassTotal!==3)return null;
    const manual=manualCutListStatus(item);
    if(manual.state==="verified"){
      // Verified custom profile measurements may differ. Do not overwrite the
      // artisan's geometry with an inferred estimate.
      const actual=new Map<string,number>(),inferred=new Map<string,number>();
      for(const row of manual.list?.rows||[]){const key=row.code+"|"+row.lengthMm;actual.set(key,(actual.get(key)||0)+Number(row.quantity));}
      for(const [code,,mm,perSystem] of draft.profiles){const key=code+"|"+mm;inferred.set(key,(inferred.get(key)||0)+perSystem*count);}
      if(actual.size!==inferred.size||[...inferred].some(([key,n])=>actual.get(key)!==n))return null;
    }
    systems+=count;
    exteriorM2+=Number(item.widthCm)*Number(item.heightCm)*count/10000;
    for(const row of draft.glass){
      if(![row.widthMm,row.heightMm,row.perSystem].every(n=>Number.isSafeInteger(n)&&n>0))return null;
      glassM2+=row.widthMm*row.heightMm*row.perSystem*count/1e6;
    }
    for(const [code,,lengthMm,perSystem] of draft.profiles){
      const spec=referenceProfileStockSpec(code);
      if(!spec||!Number.isFinite(spec.kgPerMm)||spec.kgPerMm<=0||!Number.isSafeInteger(lengthMm)||lengthMm<=0||!Number.isSafeInteger(perSystem)||perSystem<=0)return null;
      const group=grouped.get(code)||{...spec,lengths:[]};
      for(let n=0;n<perSystem*count;n++)group.lengths.push(lengthMm);
      grouped.set(code,group);
    }
  }
  for(const group of grouped.values()){
    const optimized=optimizeProfileCuts(group.lengths,{stockLength:group.stockMm,kerfMm,trimTotalMm,maxScrapLengthMm});
    if(optimized.unplaced.length||Math.abs(optimized.used+optimized.waste+optimized.reusable-optimized.purchased)>0.001)return null;
    netKg+=optimized.used*group.kgPerMm;
    wasteKg+=optimized.waste*group.kgPerMm;
  }
  if(![glassM2,netKg,exteriorM2].every(n=>Number.isFinite(n)&&n>0)||!Number.isFinite(wasteKg)||wasteKg<0)return null;
  return {source:extrapolated?"giosafe-extrapolated":"giosafe-calibrated",glassM2,netKg,wasteKg,exteriorM2,systems,facades:items.length};
}

/** Enter an explicit net rate without thousands separators; accepts TR comma
 * or dot decimals, never hidden tariff defaults or blank→zero conversion. */
export function parseExplicitNetRate(value:string):number|null {
  const normalized=value.trim().replace(",",".");
  if(!/^\d+(?:\.\d{1,2})?$/.test(normalized))return null;
  const n=Number(normalized);
  return Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER/100?n:null;
}

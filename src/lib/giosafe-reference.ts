// Technical values transcribed from the three matching user-supplied WinNice forms.
// No customer/order identifiers; no extrapolation beyond exact documented configurations.
export const GIOSAFE_REFERENCE_ID = "giosafe-3250x2500-3-4+12+4-v1";
export type GioSafeReferenceItem = {
  seriesId?: unknown; mechType?: unknown; widthCm?: unknown; heightCm?: unknown; panels?: unknown;
  quantity?: unknown; glassType?: unknown; glassColor?: unknown; aluminumColor?: unknown;
  angleDeg?: unknown; motorized?: unknown; openingDirection?: unknown; glassReferenceId?: unknown;
  hole?: unknown; holeNote?: unknown;
};
export const GIOSAFE_REFERENCE_GLASS = [
  { position: "Üst ve orta kanat", widthMm: 3094, heightMm: 752, perSystem: 2 },
  { position: "Alt açılır kanat", widthMm: 3100, heightMm: 754, perSystem: 1 },
] as const;
export const GIOSAFE_REFERENCE_PROFILES = [
  ["153-15-03-03", "Eğimli alt kasa", 3228, 1],
  ["153-15-03-14", "Motor L tip alt ve üst şase", 3220, 2],
  ["153-15-03-04", "Tek parça yan dikme", 2327, 2],
  ["153-15-03-06", "Yan dikme dış ara çıtası (Dış-1)", 2326, 2],
  ["153-15-03-06", "Yan dikme orta ara çıtası (Orta-2)", 1514, 2],
  ["153-15-03-05", "Yan dikme ön kapak", 1514, 2],
  ["153-15-03-11", "Yan dikme kapakları (uzun)", 1514, 2],
  ["153-15-03-11", "Yan dikme kapakları (kısa)", 772, 2],
  ["153-15-03-08", "Üst kanat yan baza", 798, 2],
  ["153-15-03-08", "Orta kanat yan baza", 792, 2],
  ["153-15-03-07", "Alt açılır kanat yan baza", 756, 2],
  ["153-15-03-12", "Hareketli trabzan", 3061, 1],
  ["153-15-03-10", "Üst trabzan bazası", 3066, 1],
  ["153-15-03-09", "Çekme profili", 3066, 3],
  ["153-15-03-13", "İlk açılır kanat tutma kol profili", 3072, 1],
  ["153-15-03-10", "Alt menteşe yatak profili", 3072, 1],
  ["153-15-04-29", "Pres alüminyum sekizgen 70'lik boru", 3189, 1],
] as const;


// Each vector follows the catalogue-code/position order above, including duplicate codes.
const documents = [
  {id:GIOSAFE_REFERENCE_ID, widthCm:325, heightCm:250, glass:GIOSAFE_REFERENCE_GLASS, profiles:GIOSAFE_REFERENCE_PROFILES.map(row=>row[2])},
  {id:"giosafe-3000x2500-3-4+12+4-v1", widthCm:300, heightCm:250,
    glass:[{position:"Üst ve orta kanat",widthMm:2844,heightMm:752,perSystem:2},{position:"Alt açılır kanat",widthMm:2850,heightMm:754,perSystem:1}],
    profiles:[2978,2970,2327,2326,1514,1514,1514,772,798,792,756,2811,2816,2816,2822,2822,2939]},
  {id:"giosafe-3250x2200-3-4+12+4-v1", widthCm:325, heightCm:220,
    glass:[{position:"Üst ve orta kanat",widthMm:3094,heightMm:652,perSystem:2},{position:"Alt açılır kanat",widthMm:3100,heightMm:654,perSystem:1}],
    profiles:[3228,3220,2027,2026,1314,1314,1314,672,698,692,656,3061,3066,3066,3072,3072,3189]},
  // Matching Winnice cam/imalat forms received 27.12.2026. The source lists
  // three identical systems; counts below are per system, not size formulae.
  {id:"giosafe-3500x2800-3-4+12+4-v1", widthCm:350, heightCm:280,
    glass:[{position:"Üst ve orta kanat",widthMm:3344,heightMm:852,perSystem:2},{position:"Alt açılır kanat",widthMm:3350,heightMm:854,perSystem:1}],
    profiles:[3478,3470,2627,2626,1714,1714,1714,872,898,892,856,3311,3316,3316,3322,3322,3439]},
  {id:"giosafe-2800x2300-3-4+12+4-v1", widthCm:280, heightCm:230,
    glass:[{position:"Üst kanat",widthMm:2644,heightMm:686,perSystem:1},{position:"Orta kanat",widthMm:2644,heightMm:685,perSystem:1},{position:"Alt açılır kanat",widthMm:2650,heightMm:687,perSystem:1}],
    profiles:[2778,2770,2127,2126,1381,1381,1381,706,732,725,689,2611,2616,2616,2622,2622,2739]},
  // Two independent new mobile-app exports (glass and manufacturing). The first
  // has the reverse glass-layer order; preserve that order in order documents.
  {id:"giosafe-2800x2301-3-4+12+4-v1", widthCm:280, heightCm:230.1, glassColor:"Füme+Şeffaf",
    glass:[{position:"Üst ve orta kanat",widthMm:2644,heightMm:686,perSystem:2},{position:"Alt açılır kanat",widthMm:2650,heightMm:687,perSystem:1}],
    profiles:[2778,2770,2128,2127,1382,1382,1382,706,732,726,689,2611,2616,2616,2622,2622,2739]},
  {id:"giosafe-3127x2537-3-4+12+4-v1", widthCm:312.7, heightCm:253.7,
    glass:[{position:"Üst kanat",widthMm:2971,heightMm:765,perSystem:1},{position:"Orta kanat",widthMm:2971,heightMm:764,perSystem:1},{position:"Alt açılır kanat",widthMm:2977,heightMm:766,perSystem:1}],
    profiles:[3105,3097,2364,2363,1539,1539,1539,785,811,804,768,2938,2943,2943,2949,2949,3066]},
  // 28.12.2026 test project: 4 identical 4000x2700 and 2 identical
  // 3250x2700 openings, cleanable L-case. Profile/cam quantities are from
  // the imalat and glass-order exports. The motor was excluded from its cost.
  {id:"giosafe-4000x2700-3-4+12+4-v1", widthCm:400, heightCm:270,
    glass:[{position:"Üst ve orta kanat",widthMm:3844,heightMm:819,perSystem:2},{position:"Alt açılır kanat",widthMm:3850,heightMm:820,perSystem:1}],
    profiles:[3978,3970,2527,2526,1648,1648,1648,839,865,859,822,3811,3816,3816,3822,3822,3939]},
  {id:"giosafe-3250x2700-3-4+12+4-v1", widthCm:325, heightCm:270,
    glass:[{position:"Üst ve orta kanat",widthMm:3094,heightMm:819,perSystem:2},{position:"Alt açılır kanat",widthMm:3100,heightMm:820,perSystem:1}],
    profiles:[3228,3220,2527,2526,1648,1648,1648,839,865,859,822,3061,3066,3066,3072,3072,3189]},
] as const;

/** A document may only be selected for its exact configuration. */
export function matchingGioSafeReference(item: GioSafeReferenceItem) {
  if (!(item.seriesId === "giosafe-giyotin" && item.mechType === "giyotin" &&
    Number(item.panels) === 3 && item.glassType === "4+12+4" &&
    ["Şeffaf+Füme","Füme+Şeffaf"].includes(String(item.glassColor)) && item.aluminumColor === "Antrasit Gri" &&
    Number(item.angleDeg) === 0 && item.motorized === true && item.openingDirection === "Yukarı Açılır" &&
    !String(item.holeNote || item.hole || "").trim())) return undefined;
  return documents.find(d=>d.widthCm===Number(item.widthCm) && d.heightCm===Number(item.heightCm) && item.glassColor===("glassColor" in d?d.glassColor:"Şeffaf+Füme"));
}
export function gioSafeReferenceMatches(item: GioSafeReferenceItem) {
  return !!matchingGioSafeReference(item);
}
export function selectedGioSafeReference(item: GioSafeReferenceItem) {
  const document=matchingGioSafeReference(item);
  return !!document && item.glassReferenceId === document.id;
}
export function gioSafeReferenceRows(item: GioSafeReferenceItem) {
  const copies=Number(item.quantity);
  const document=matchingGioSafeReference(item);
  if (!document || item.glassReferenceId!==document.id || !Number.isSafeInteger(copies) || copies<1 || !Number.isSafeInteger(copies*3)) return [];
  return document.glass.map(row=>({...row, quantity:row.perSystem*copies}));
}
export function gioSafeReferenceProfiles(item: GioSafeReferenceItem) {
  const document=matchingGioSafeReference(item);
  if (!document || item.glassReferenceId!==document.id) return [];
  return GIOSAFE_REFERENCE_PROFILES.map(([code,name,,perSystem],i)=>[code,name,document.profiles[i],perSystem] as const);
}
/** Stock-bar lengths observed in the supplied aluminium order; never cutting lengths. */
export function gioSafeReferenceStockMm(code:string) {
  return GIOSAFE_REFERENCE_PROFILES.some(row=>row[0]===code) ? code==="153-15-03-11" ? 6000 : 7000 : undefined;
}

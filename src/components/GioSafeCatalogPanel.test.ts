import { describe, it, expect } from "vitest";
import { parseCatalogRate, changeCatalogRate } from "./GioSafeCatalogPanel";

describe("catalog rate input drafts",()=>{
  it("accepts Turkish decimals and explicit zero, rejects empty, negative, grouping and excess precision",()=>{
    for(const [input,value] of [["12,34",12.34],["12.34",12.34],["0",0],[" 25 ",25]] as const)expect(parseCatalogRate(input)).toBe(value);
    for(const value of ["","-1","2,000","1.234,56","0,001","NaN","Infinity","1e3","123,"])expect(parseCatalogRate(value)).toBeNull();
  });
  it("recomputes gross from net and VAT and derives a net from explicit gross",()=>{
    const original={net:"100",vat:"20",gross:"120",last:"net" as const};
    expect(changeCatalogRate(original,"net","250").gross).toBe("300");
    expect(changeCatalogRate(original,"vat","10").gross).toBe("110");
    expect(changeCatalogRate(original,"gross","240").net).toBe("200");
    expect(changeCatalogRate(original,"vat","101").gross).toBe("");
  });
  it("preserves gross until a missing VAT is supplied",()=>{
    const empty={net:"",vat:"",gross:"",last:"net" as const};
    const gross=changeCatalogRate(empty,"gross","240");
    expect(gross.net).toBe("");
    expect(changeCatalogRate(gross,"vat","20").net).toBe("200");
  });
});

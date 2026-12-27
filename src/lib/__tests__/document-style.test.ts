import { describe, expect, it, vi } from "vitest";
import { contrastRatio } from "../brand";
import { DOCUMENT_STYLE, documentPalette, documentLogoSource, documentLogoFit, drawDocumentAntet } from "../document-style";
describe("shared paper document system",()=>{
  it("preserves quote paper defaults, permits accessible explicit brand colors and ink-saving mode",()=>{
    expect(documentPalette()).toEqual(DOCUMENT_STYLE);
    expect(documentPalette("javascript:x")).toEqual(DOCUMENT_STYLE);
    for(const color of ["#ffffff","#000000","#fef08a","#ff0000","#789abd","#00ff00"]){
      const p=documentPalette(color);
      expect(contrastRatio(p.bandText,p.band)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.codeText,p.codeBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.ink,"#ffffff")).toBeGreaterThanOrEqual(4.5);
    }
    expect(documentPalette("#ff0000",true).band).toBe("#ffffff");
  });
  it("uses a single safe logo source rule and contains portrait/wide artwork without stretching",()=>{
    expect(documentLogoSource("javascript:foo.png")).toBe("");
    expect(documentLogoSource("file:/foo.png")).toBe("");
    expect(documentLogoSource("//outside.test/l.png")).toBe("");
    expect(documentLogoSource("logo.svg")).toBe("logo.svg");
    expect(documentLogoFit(400,100,224,128)?.width).toBeCloseTo(224);
    expect(documentLogoFit(400,100,224,128)?.height).toBeCloseTo(56);
    expect(documentLogoFit(100,400,224,128)?.width).toBeCloseTo(32);
    expect(documentLogoFit(100,400,224,128)?.height).toBeCloseTo(128);
    expect(documentLogoFit(20,40,224,128)).toEqual({width:20,height:40});
    expect(documentLogoFit(0,400,224,128)).toBeNull();
  });
  it("uses exactly one actual logo when loaded, otherwise just its monogram",()=>{
    const fillText=vi.fn(),drawImage=vi.fn(),fillRect=vi.fn();
    const ctx={fillText,drawImage,fillRect,measureText:()=>({width:100})} as unknown as CanvasRenderingContext2D;
    const logo={naturalWidth:400,naturalHeight:100} as HTMLImageElement;
    const doc={companyName:"Demo Firma",title:"CAM SİPARİŞİ",code:"CAM00001",date:"27.12.2026"};
    drawDocumentAntet(ctx,doc,logo,documentPalette(),1654,64);
    expect(drawImage).toHaveBeenCalledTimes(1);
    expect(fillText.mock.calls.some(([t])=>t==="DF")).toBe(false);
    const call=drawImage.mock.calls[0];
    expect(call[3]/call[4]).toBe(4);
    drawImage.mockClear();fillText.mockClear();
    drawDocumentAntet(ctx,doc,null,documentPalette(),1654,64);
    expect(drawImage).not.toHaveBeenCalled();
    expect(fillText.mock.calls.filter(([t])=>t==="DF")).toHaveLength(1);
  });
});

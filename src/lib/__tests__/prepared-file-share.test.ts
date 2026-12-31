import { describe, expect, it, vi } from "vitest";
import { sharePreparedFile, canSharePreparedFile, deliverPreparedFile, deliverPreparedFileToWhatsApp, WHATSAPP_RECIPIENT_URL, pdfShareDevice, manualPdfShareGuide, allowWhatsAppWebFallback } from "../prepared-file-share";
import { glassPdfWhatsAppUrl } from "../glass-order";
const file = new File(["PDF"], "cam.pdf", {type:"application/pdf"});
describe("prepared PDF native sharing", () => {
  it("calls native share synchronously in the tap, with file attachment", async () => {
    const share=vi.fn().mockResolvedValue(undefined);
    const pending=sharePreparedFile({canShare:()=>true,share},file,"Cam siparişi");
    expect(share).toHaveBeenCalledWith({files:[file]});
    expect(await pending).toBe("shared");
  });
  it("offers a download fallback when file sharing is unavailable",async()=>{
    expect(await sharePreparedFile({},file,"Cam")).toBe("unsupported");
    const share=vi.fn(); expect(await sharePreparedFile({canShare:()=>false,share},file,"Cam")).toBe("unsupported");expect(share).not.toHaveBeenCalled();
  });
  it("separates cancellation from permission error",async()=>{
    expect(await sharePreparedFile({canShare:()=>true,share:()=>Promise.reject({name:"AbortError"})},file,"Cam")).toBe("cancelled");
    expect(await sharePreparedFile({canShare:()=>true,share:()=>Promise.reject({name:"NotAllowedError"})},file,"Cam")).toBe("failed");
  });
});

describe("prepared PDF desktop/native fallback",()=>{
  it("triggers the real download callback synchronously when file-share is absent or false", async()=>{
    for (const target of [{},{share:vi.fn(),canShare:()=>false},{share:vi.fn(),canShare:()=>{throw new Error("policy");}}]) {
      const download=vi.fn();
      expect(canSharePreparedFile(target,file)).toBe(false);
      const pending=deliverPreparedFile(target,file,"Cam siparişi",download);
      expect(download).toHaveBeenCalledWith(file); // no await before fallback
      expect(await pending).toEqual({status:"download-started",native:"unsupported"});
      if ("share" in target) expect(target.share).not.toHaveBeenCalled();
    }
  });
  it("passes the actual prepared file to native share synchronously and never downloads on success",async()=>{
    const share=vi.fn().mockResolvedValue(undefined),download=vi.fn();
    const pending=deliverPreparedFile({canShare:()=>true,share},file,"Cam siparişi",download);
    expect(share).toHaveBeenCalledWith({files:[file]});
    expect(await pending).toEqual({status:"shared",native:"shared"});
    expect(download).not.toHaveBeenCalled();
  });
  it("falls back on share rejection and remembers native failure; explicit direct retry bypasses native",async()=>{
    const share=vi.fn().mockRejectedValue({name:"NotAllowedError"}),download=vi.fn();
    expect(await deliverPreparedFile({canShare:()=>true,share},file,"Cam",download)).toEqual({status:"download-started",native:"failed"});
    expect(download).toHaveBeenCalledWith(file);
    const pending=deliverPreparedFile({canShare:()=>true,share},file,"Cam",download,true);
    expect(download).toHaveBeenCalledTimes(2);
    expect(share).toHaveBeenCalledTimes(1);
    expect(await pending).toEqual({status:"download-started",native:"skipped"});
  });
  it("never downloads or opens a different app when user cancels native sharing",async()=>{
    const download=vi.fn();
    expect(await deliverPreparedFile({canShare:()=>true,share:()=>Promise.reject({name:"AbortError"})},file,"Cam",download)).toEqual({status:"cancelled",native:"cancelled"});
    expect(download).not.toHaveBeenCalled();
  });
  it("reports retry rather than claiming a failed download completed",async()=>{
    expect(await deliverPreparedFile({},file,"Cam",()=>{throw new Error("offline");})).toEqual({status:"download-required",native:"unsupported"});
  });
  it("does not prefill a message or choose a recipient in any PDF navigation URL",()=>{
    for(const phone of ["+90 555 111 22 33",""]){
      const url=new URL(glassPdfWhatsAppUrl(phone));
      expect(url.href).toBe("https://web.whatsapp.com/");
      expect(url.search).toBe("");
    }
  });
});

describe("shared WhatsApp payment and form flow",()=>{
  it("downloads only, synchronously; optional navigation contains no text or recipient",async()=>{
    const download=vi.fn();const pending=deliverPreparedFileToWhatsApp({},file,"Özel belge",download);
    expect(download).toHaveBeenCalledWith(file);
    expect(await pending).toEqual({status:"download-started",native:"unsupported"});
    const address=new URL(WHATSAPP_RECIPIENT_URL);
    expect(address.href).toBe("https://web.whatsapp.com/");
    expect(address.search).toBe("");
  });
  it("supports an iPad in desktop UA mode by testing File capabilities rather than UA",async()=>{
    const share=vi.fn().mockResolvedValue(undefined),download=vi.fn(),canShare=vi.fn(data=>data.files?.[0]===file);
    const ipad={userAgent:"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Safari/605.1.15",maxTouchPoints:5,canShare,share};
    const pending=deliverPreparedFileToWhatsApp(ipad,file,"PDF",download);
    expect(canShare).toHaveBeenCalledWith({files:[file]});
    expect(share).toHaveBeenCalledWith({files:[file]});
    expect((await pending).status).toBe("shared");
    expect(download).not.toHaveBeenCalled();
  });
  it("text-only sharing support is not file support; unavailable or policy blocked tablet downloads",async()=>{
    for(const canShare of [()=>false,undefined,()=>{throw Error("policy");}]){
      const share=vi.fn(),download=vi.fn();
      const tablet={userAgent:"iPad",maxTouchPoints:5,share,canShare};
      const pending=deliverPreparedFileToWhatsApp(tablet,file,"PDF",download);
      expect(download).toHaveBeenCalledWith(file);
      expect(share).not.toHaveBeenCalled();
      expect(await pending).toEqual({status:"download-started",native:"unsupported"});
    }
  });
  it("native share sends only actual file; rejection and cancellation never download or open external URL",async()=>{
    for(const result of ["AbortError","NotAllowedError",null]){
      const download=vi.fn(),share=vi.fn(result?()=>Promise.reject({name:result}):()=>Promise.resolve());
      const target={canShare:()=>true,share};
      const pending=deliverPreparedFileToWhatsApp(target,file,"PDF",download);
      expect(share).toHaveBeenCalledWith({files:[file]});
      expect((await pending).status).toBe(result==="AbortError"?"cancelled":result?"native-failed":"shared");
      expect(download).not.toHaveBeenCalled();
      if(result==="NotAllowedError"){
        const retry=deliverPreparedFileToWhatsApp(target,file,"PDF",download,true);
        expect(download).toHaveBeenCalledWith(file);
        expect(await retry).toEqual({status:"download-started",native:"skipped"});
        expect(share).toHaveBeenCalledOnce();
      }
    }
  });
  it("reports failed download honestly",async()=>{
    expect((await deliverPreparedFileToWhatsApp({},file,"PDF",()=>{throw Error("disk")})).status).toBe("download-required");
  });
});

describe("tablet manual attachment routing",()=>{
  it("does not direct Android tablet desktop-site mode to unsupported WhatsApp Web",()=>{
    for(const device of [
      {userAgent:"Mozilla/5.0 (Linux; Android 13; Tablet) Chrome/133.0.0.0",maxTouchPoints:5},
      {userAgent:"Mozilla/5.0 (X11; Linux x86_64) Chrome/133.0.0.0",maxTouchPoints:5,userAgentData:{platform:"Android",mobile:false}},
      {userAgent:"Mozilla/5.0 (X11; Linux x86_64) Chrome/133.0.0.0",platform:"Linux armv8l",maxTouchPoints:5},
      {userAgent:"Mozilla/5.0 (X11; Linux x86_64) Chrome/133.0.0.0",platform:"Linux armv8l",maxTouchPoints:1},
      {userAgent:"Mozilla/5.0 HarmonyOS HuaweiBrowser/14.0",maxTouchPoints:0}
    ]){
      expect(allowWhatsAppWebFallback(pdfShareDevice(device))).toBe(false);
      expect(manualPdfShareGuide(pdfShareDevice(device))).toContain("İndirilenler");
      expect(manualPdfShareGuide(pdfShareDevice(device))).toContain("Paylaş");
    }
  });
  it("distinguishes iPad desktop UA from Windows and Mac computers",()=>{
    expect(pdfShareDevice({userAgent:"X11 Linux x86_64",maxTouchPoints:0})).toBe("desktop");
    expect(pdfShareDevice({userAgent:"Macintosh",platform:"MacIntel",maxTouchPoints:5})).toBe("ios");
    expect(allowWhatsAppWebFallback(pdfShareDevice({userAgent:"Macintosh",platform:"MacIntel",maxTouchPoints:0}))).toBe(true);
    expect(allowWhatsAppWebFallback(pdfShareDevice({userAgent:"Windows NT",platform:"Win32",maxTouchPoints:10}))).toBe(true);
  });
});

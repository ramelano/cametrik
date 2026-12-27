import { describe, expect, it, vi } from "vitest";
import { sharePreparedFile, canSharePreparedFile, deliverPreparedFile, deliverPreparedFileToWhatsApp, WHATSAPP_RECIPIENT_URL } from "../prepared-file-share";
import { glassPdfWhatsAppUrl } from "../glass-order";
const file = new File(["PDF"], "cam.pdf", {type:"application/pdf"});
describe("prepared PDF native sharing", () => {
  it("calls native share synchronously in the tap, with file attachment", async () => {
    const share=vi.fn().mockResolvedValue(undefined);
    const pending=sharePreparedFile({canShare:()=>true,share},file,"Cam siparişi");
    expect(share).toHaveBeenCalledWith({files:[file],title:"Cam siparişi"});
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
    expect(share).toHaveBeenCalledWith({files:[file],title:"Cam siparişi"});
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
  it("opens only a WhatsApp draft for configured supplier or recipient selection, with no order/customer/price fields",()=>{
    const withSupplier=new URL(glassPdfWhatsAppUrl("+90 555 111 22 33"));
    const withoutSupplier=new URL(glassPdfWhatsAppUrl(""));
    expect(withSupplier.origin).toBe("https://wa.me");
    expect(withSupplier.pathname).toBe("/905551112233");
    expect(withoutSupplier.pathname).toBe("/");
    expect(withSupplier.searchParams.get("text")).toContain("PDF belgesini");
    expect(withSupplier.searchParams.get("text")).toEqual(withoutSupplier.searchParams.get("text"));
    expect(withSupplier.searchParams.get("text")).not.toMatch(/\d|₺|m²|fiyat/i);
    expect([...withSupplier.searchParams.keys()]).toEqual(["text"]);
  });
});


describe("shared WhatsApp payment and form flow",()=>{
  it("desktop downloads and opens recipient choice in the same direct gesture",async()=>{
    const download=vi.fn(), picker=vi.fn(()=>true);const pending=deliverPreparedFileToWhatsApp({},file,"Özel belge",download,picker);
    expect(download).toHaveBeenCalledWith(file);expect(picker).toHaveBeenCalledOnce();expect(await pending).toEqual({status:"whatsapp-opened",native:"unsupported"});
    const address=new URL(WHATSAPP_RECIPIENT_URL);expect(address.origin).toBe("https://wa.me");expect(address.pathname).toBe("/");expect(address.searchParams.get("text")).not.toMatch(/Özel belge|cam.pdf|[0-9₺]/);
  });
  it("native share attaches real file; rejection or cancellation never opens another app",async()=>{
    for(const result of ["AbortError","NotAllowedError",null]){const download=vi.fn(),picker=vi.fn(()=>true),share=vi.fn(result?()=>Promise.reject({name:result}):()=>Promise.resolve());const pending=deliverPreparedFileToWhatsApp({canShare:()=>true,share},file,"PDF",download,picker);expect(share).toHaveBeenCalledWith({files:[file],title:"PDF"});expect((await pending).status).toBe(result==="AbortError"?"cancelled":result?"native-failed":"shared");expect(download).not.toHaveBeenCalled();expect(picker).not.toHaveBeenCalled();}
  });
  it("reports a blocked popup and failed download honestly",async()=>{const picker=vi.fn(()=>false);expect((await deliverPreparedFileToWhatsApp({},file,"PDF",vi.fn(),picker)).status).toBe("whatsapp-popup-blocked");expect((await deliverPreparedFileToWhatsApp({},file,"PDF",()=>{throw Error("disk")},picker)).status).toBe("download-required");expect(picker).toHaveBeenCalledOnce();});
});

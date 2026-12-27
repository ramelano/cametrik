import { describe, expect, it } from "vitest";
import { cleanFlatBackground } from "../logo-background";
const rgba = (w: number,h: number,color: number[]) => new Uint8ClampedArray(Array.from({length:w*h},()=>color).flat());
const put = (image:Uint8ClampedArray,w:number,x:number,y:number,color:number[]) => image.set(color,(y*w+x)*4);
const get = (image:Uint8ClampedArray,w:number,x:number,y:number) => Array.from(image.slice((y*w+x)*4,(y*w+x)*4+4));

describe("flat logo background removal",()=>{
  it("removes a pale background, including enclosed holes, without recoloring gold artwork",()=>{
    const image=rgba(20,20,[244,244,244,255]);
    for(let y=5;y<15;y++)for(let x=5;x<15;x++)if(x===5||x===14||y===5||y===14)put(image,20,x,y,[190,133,25,255]);
    expect(cleanFlatBackground(image,20,20)).toBe("removed");
    expect(get(image,20,0,0)).toEqual([244,244,244,0]);
    expect(get(image,20,9,9)).toEqual([244,244,244,0]);
    expect(get(image,20,5,5)).toEqual([190,133,25,255]);
  });
  it("preserves existing transparent PNG exactly",()=>{
    const image=rgba(20,20,[0,0,0,0]);
    put(image,20,5,5,[190,133,25,255]);
    const original=image.slice();
    expect(cleanFlatBackground(image,20,20)).toBe("transparent");
    expect(image).toEqual(original);
  });
  it("handles a solid dark background and smooth edges",()=>{
    const image=rgba(12,12,[20,22,26,255]);
    for(let y=3;y<9;y++)for(let x=3;x<9;x++)put(image,12,x,y,[245,245,245,255]);
    put(image,12,2,6,[50,52,56,255]);
    expect(cleanFlatBackground(image,12,12)).toBe("removed");
    expect(get(image,12,2,6)[3]).toBeGreaterThan(0);
    expect(get(image,12,2,6)[3]).toBeLessThan(255);
    expect(get(image,12,5,5)).toEqual([245,245,245,255]);
  });
  it("does not erase a blank or multicolor perimeter image",()=>{
    const blank=rgba(20,20,[244,244,244,255]), original=blank.slice();
    expect(cleanFlatBackground(blank,20,20)).toBe("uncertain");
    expect(blank).toEqual(original);
    const complex=rgba(20,20,[240,240,240,255]);
    for(let y=10;y<20;y++)for(let x=0;x<20;x++)put(complex,20,x,y,[10,20,30,255]);
    const before=complex.slice();
    expect(cleanFlatBackground(complex,20,20)).toBe("uncertain");
    expect(complex).toEqual(before);
  });
});

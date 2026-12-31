/** Decode Cametrik's exported searchable text layer (not screenshot/OCR text). */
export function exportedPdfText(bytes: Buffer): string {
  const pdf=bytes.toString("latin1");
  const fonts=new Map<string,Map<string,string>>();
  for(const cmap of pdf.matchAll(/\/CMapName \/CametrikUnicode(\d+) def[\s\S]*?endcmap/g)){
    const dictionary=new Map<string,string>();
    for(const group of cmap[0].matchAll(/\d+ beginbfchar\s+([\s\S]*?)endbfchar/g)){
      for(const pair of group[1].matchAll(/<([0-9A-F]{2})>\s+<([0-9A-F]+)>/gi)){
        dictionary.set(pair[1].toUpperCase(),Buffer.from(pair[2],"hex").swap16().toString("utf16le"));
      }
    }
    fonts.set(cmap[1],dictionary);
  }
  return [...pdf.matchAll(/BT \/T(\d+) [^\r\n]*?<([0-9A-F]+)> Tj ET/gi)].map(run=>{
    const font=fonts.get(run[1]);
    if(!font)throw Error("Missing exported font mapping");
    return (run[2].match(/../g)||[]).map(code=>{
      const char=font.get(code.toUpperCase());
      if(char===undefined)throw Error("Missing exported glyph mapping");
      return char;
    }).join("");
  }).join("\n");
}

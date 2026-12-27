import { useEffect, useId, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { prepareLogoPreview, type LogoChoice, type LogoPreview } from "../lib/logo-background";
import "./firm-logo-upload.css";

export default function FirmLogoUpload({ onChoose, label = "Logo Yükle / Değiştir", disabled = false }: {
  onChoose: (choice: LogoChoice) => void; label?: string; disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef(0);
  const id = useId();
  const [preview, setPreview] = useState<LogoPreview | null>(null);
  const [selected, setSelected] = useState<"original" | "cleaned">("original");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => () => { pending.current++; }, []);
  useEffect(() => {
    const el = dialog.current;
    if (!preview || !el) return;
    el.showModal();
    return () => { if (el.open) el.close(); };
  }, [preview]);

  async function prepare(file: File) {
    const request = ++pending.current;
    setBusy(true); setError("");
    try {
      const result = await prepareLogoPreview(file);
      if (request !== pending.current) return;
      setSelected("original");
      setPreview(result);
    } catch (e) {
      if (request === pending.current) setError(e instanceof Error ? e.message : "Logo hazırlanamadı.");
    } finally {
      if (request === pending.current) setBusy(false);
    }
  }
  function close() {
    dialog.current?.close();
    setPreview(null);
    trigger.current?.focus();
  }
  const choice = selected === "cleaned" && preview?.cleaned ? preview.cleaned : preview?.original;
  return <div className="ml-logo-upload">
    <input ref={input} type="file" accept="image/png,image/jpeg,image/svg+xml" hidden aria-label="Firma logosu dosyası" onChange={event => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = "";
      if (file) void prepare(file);
    }} />
    <button ref={trigger} type="button" disabled={disabled || busy} onClick={() => input.current?.click()} className="ml-logo-trigger">
      <Upload size={16} aria-hidden="true" /> {busy ? "Logo hazırlanıyor…" : label}
    </button>
    {busy && <span className="sr-only" role="status">Logo önizlemesi hazırlanıyor.</span>}
    {error && <p role="alert" className="ml-logo-error">{error}</p>}
    {preview && <dialog ref={dialog} className="ml-logo-dialog" aria-labelledby={id + "-title"} aria-describedby={id + "-note"}
      onCancel={event => { event.preventDefault(); close(); }}>
      <h2 id={id + "-title"}>Firma logosunu önizle</h2>
      <p id={id + "-note"}>{preview.note} Seçiminiz yükleme onayına kadar kaydedilmez.</p>
      <fieldset className="ml-logo-options">
        <legend className="sr-only">Yüklenecek logo sürümü</legend>
        <label className="ml-logo-option">
          <span className="ml-logo-preview"><img src={preview.original.dataUrl} alt="Orijinal logo önizlemesi" /></span>
          <span><input type="radio" name={id} checked={selected === "original"} onChange={() => setSelected("original")} /> Orijinali kullan</span>
        </label>
        {preview.cleaned && <label className="ml-logo-option">
          <span className="ml-logo-preview"><img src={preview.cleaned.dataUrl} alt="Arka planı temizlenmiş logo önizlemesi" /></span>
          <span><input type="radio" name={id} checked={selected === "cleaned"} onChange={() => setSelected("cleaned")} /> Arka planı temizle</span>
        </label>}
      </fieldset>
      <div className="ml-logo-actions">
        <button type="button" className="ml-logo-secondary" onClick={close}>Vazgeç</button>
        <button type="button" className="ml-logo-primary" disabled={!choice || disabled} onClick={() => { if (choice) { onChoose(choice); close(); } }}>Seç ve yükle</button>
      </div>
    </dialog>}
  </div>;
}

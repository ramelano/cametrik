import { useEffect, useRef } from "react";
import { ShieldCheck } from "lucide-react";

export default function IdleSessionWarning({ seconds, member, onResume, onSignOut }: {
  seconds: number; member: boolean; onResume: () => void; onSignOut: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    buttonRef.current?.focus();
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  return <dialog ref={ref} className="ml-idle-warning" role="alertdialog" aria-labelledby="idle-title" aria-describedby="idle-copy" onKeyDown={event => event.stopPropagation()} onCancel={event => event.preventDefault()}>
    <ShieldCheck aria-hidden="true" size={28} />
    <h2 id="idle-title">Oturumunuz kapanmak üzere</h2>
    <p id="idle-copy">Güvenliğiniz için hareketsiz oturum kapatılacak. {member ? "Teklif taslağınız cihazda korunur. Diğer kaydedilmemiş formları kontrol etmek için oturumu sürdürün." : "Açık işlemlerinizi tamamlamak için oturumu sürdürün."}</p>
    <div className="ml-idle-count" aria-live="off">{seconds} saniye kaldı</div>
    <div className="ml-idle-actions">
      <button type="button" className="ml-idle-secondary" onClick={onSignOut}>Çıkış yap</button>
      <button ref={buttonRef} type="button" className="ml-idle-primary" onClick={onResume}>Oturumu sürdür</button>
    </div>
  </dialog>;
}

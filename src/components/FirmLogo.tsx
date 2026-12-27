import { useState } from "react";
import { firmInitials } from "../lib/brand";
import "./firm-logo.css";

import { documentLogoSource } from "../lib/document-style";
export const firmLogoSource = documentLogoSource;

type Props = {
  src?: string | null;
  companyName: string;
  variant: "header" | "sidebar" | "settings" | "preview" | "document";
  className?: string;
  decorative?: boolean;
};

function LogoContent({ src, companyName, variant, className, decorative }: Props) {
  const [failed, setFailed] = useState(false);
  const artwork = Boolean(src && !failed);
  const initials = firmInitials(companyName);
  return (
    <div
      className={["firm-logo-mark", `firm-logo-${variant}`, className].filter(Boolean).join(" ")}
      data-firm-logo-fallback={initials}
      data-artwork={artwork ? "true" : "false"}
      aria-hidden={decorative ? true : undefined}
    >
      {artwork
        ? <img src={src!} alt={decorative ? "" : `${companyName} logosu`} onError={() => setFailed(true)} />
        : <span className="firm-logo-initials">{initials}</span>}
    </div>
  );
}

/** Key the artwork by URL so a replacement can recover from a previous load error. */
export default function FirmLogo(props: Props) {
  const src = firmLogoSource(props.src);
  return <LogoContent key={src} {...props} src={src} />;
}

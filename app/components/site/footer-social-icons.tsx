import { Linkedin } from "lucide-react";

import { SOCIAL_LINKS } from "@/lib/site/social-links";

type FooterSocialIconsProps = {
  labels: {
    group: string;
    linkedin: string;
    x: string;
  };
};

function XIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export function FooterSocialIcons({ labels }: FooterSocialIconsProps) {
  return (
    <nav className="footer-social" aria-label={labels.group}>
      {SOCIAL_LINKS.map((link) => {
        const label = labels[link.labelKey];
        return (
          <a
            key={link.id}
            href={link.href}
            className="footer-social-link"
            target="_blank"
            rel="noopener noreferrer"
            aria-label={label}
          >
            {link.id === "linkedin" ? (
              <Linkedin className="footer-social-icon" strokeWidth={2} aria-hidden="true" />
            ) : (
              <XIcon className="footer-social-icon" />
            )}
          </a>
        );
      })}
    </nav>
  );
}

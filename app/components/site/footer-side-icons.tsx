import {
  BookOpen,
  Code2,
  FileText,
  Mail,
  Shield,
  Sparkles,
  Workflow,
  type LucideIcon,
} from "lucide-react";

import type { FooterIconId } from "@/lib/site/footer-links";

export const FOOTER_LINK_ICONS: Record<FooterIconId, LucideIcon> = {
  book: BookOpen,
  code: Code2,
  shield: Shield,
  file: FileText,
  mail: Mail,
  sparkles: Sparkles,
  workflow: Workflow,
};

export type { FooterIconId };

type SideIcon = {
  id: string;
  Icon: LucideIcon;
  side: "left" | "right";
  top: string;
  inset: string;
  size: "sm" | "md" | "lg";
  delay: number;
};

const FOOTER_SIDE_ICONS: SideIcon[] = [
  { id: "guide", Icon: BookOpen, side: "left", top: "16%", inset: "5%", size: "lg", delay: 0.06 },
  { id: "spark", Icon: Sparkles, side: "left", top: "52%", inset: "10%", size: "sm", delay: 0.14 },
  { id: "api", Icon: Code2, side: "left", top: "78%", inset: "6%", size: "md", delay: 0.22 },
  { id: "shield", Icon: Shield, side: "right", top: "14%", inset: "6%", size: "md", delay: 0.08 },
  { id: "legal", Icon: FileText, side: "right", top: "48%", inset: "4%", size: "lg", delay: 0.16 },
  { id: "mail", Icon: Mail, side: "right", top: "76%", inset: "9%", size: "sm", delay: 0.24 },
];

export function FooterSideIcons() {
  return (
    <div className="footer-side-icons" aria-hidden="true">
      {FOOTER_SIDE_ICONS.map(({ id, Icon, side, top, inset, size, delay }) => (
        <div
          key={id}
          className={`footer-side-icon footer-side-icon--${size} footer-side-icon--${side}`}
          style={{
            top,
            [side]: inset,
            transitionDelay: `${delay}s`,
          }}
        >
          <span className="footer-side-icon-badge">
            <Icon strokeWidth={2} />
          </span>
        </div>
      ))}
    </div>
  );
}

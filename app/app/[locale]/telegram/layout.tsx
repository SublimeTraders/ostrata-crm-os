import type { Metadata } from "next";

import "@/app/admin-platform.css";
import "@/app/operations.css";
import "./telegram-mini-app.css";

export const metadata: Metadata = {
  title: "OSTRATA — Telegram",
};

export default function TelegramLayout({ children }: { children: React.ReactNode }) {
  return children;
}

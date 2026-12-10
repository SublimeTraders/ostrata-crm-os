import { TelegramRecordView } from "@/components/telegram/telegram-record-view";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function TelegramRecordPage({ params }: PageProps) {
  const { id } = await params;
  return <TelegramRecordView recordId={id} />;
}

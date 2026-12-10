import Script from "next/script";

type Props = {
  params: Promise<{ formId: string }>;
};

export const metadata = {
  title: "Form",
};

export default async function HostedFormPage({ params }: Props) {
  const { formId } = await params;

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f7f9] p-6">
      <div className="w-full max-w-xl">
        <div className="ostrata-form-frame" data-form-id={formId} />
      </div>
      <Script src="/forms/embed.js" strategy="afterInteractive" />
    </main>
  );
}

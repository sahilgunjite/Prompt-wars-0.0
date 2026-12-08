export default function HomePage() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="stripe-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E3E8EE] pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#635BFF]">
              MSME Tax-Shield Copilot
            </p>
            <h1 className="mt-1 text-xl font-semibold text-[#0A2540]">
              Sahyadri Auto Components Pvt. Ltd. • FY 2026–27
            </h1>
          </div>
          <span className="inline-flex items-center rounded-full border border-[#E3E8EE] bg-[#F6F9FC] px-3 py-1 text-xs font-medium text-[#425466]">
            Initializing Compliance Engine
          </span>
        </div>
        <p className="mt-4 text-sm text-[#425466]">
          Stripe design tokens and Next.js App Router shell configured. Database schema, API routes, and optimizer UI will load here.
        </p>
      </div>
    </main>
  );
}
